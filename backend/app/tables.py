"""Turns a design into tables, following the usual ER-to-relational steps."""

from dataclasses import dataclass, field

from app.data_types import for_reference, to_postgres
from app.design import Attribute, Design, Entity, ForeignKey, Key, Participant, Relationship
from app.naming import claim, snake_case


@dataclass
class Column:
    name: str
    type: str
    required: bool = False


@dataclass
class TableForeignKey:
    columns: list[str]
    target: str
    target_columns: list[str]
    # For rows that mean nothing without the row they point at.
    cascade: bool = False


@dataclass
class Table:
    name: str
    columns: list[Column] = field(default_factory=list)
    primary_key: list[str] = field(default_factory=list)
    unique: list[list[str]] = field(default_factory=list)
    foreign_keys: list[TableForeignKey] = field(default_factory=list)

    def key_columns(self) -> list[Column]:
        by_name = {column.name: column for column in self.columns}
        return [by_name[name] for name in self.primary_key]


def build_tables(design: Design) -> tuple[list[Table], list[str]]:
    """Returns the tables and notes about what the user should know."""
    builder = _Builder(design)
    return builder.build(), builder.notes


def find_holder(
    relationship: Relationship, entities: dict[str, Entity]
) -> tuple[Participant, Participant] | None:
    """
    Which side holds the foreign key, and which side it points at. None for
    many-to-many. Must agree with deriveReferences in src/model/references.ts.
    """
    first, second = relationship.participants
    if first.multiplicity == second.multiplicity == "N":
        return None
    if first.multiplicity != second.multiplicity:
        return (first, second) if first.multiplicity == "N" else (second, first)

    # One-to-one: the side that must take part, since its column is never empty.
    def is_owned(side: Participant) -> bool:
        return entities[side.entity_id].owning_relationship_id == relationship.id

    first_must = first.participation == "total" and second.participation == "partial"
    if is_owned(first) or (first_must and not is_owned(second)):
        return first, second
    return second, first


def is_identifying(relationship: Relationship, entity: Entity) -> bool:
    """
    Whether the key of the other side is part of this entity's key: always for the
    owner of a weak entity, and for every required link of an associative entity
    without a primary key of its own. Same rule as src/model/identifier.ts.
    """
    if entity.owning_relationship_id == relationship.id:
        return True
    if entity.kind != "associative" or any(key.role == "primary" for key in entity.keys):
        return False
    first, second = relationship.participants
    return any(
        own.entity_id == entity.id != other.entity_id
        and (own.multiplicity, own.participation, other.multiplicity) == ("N", "total", "1")
        for own, other in ((first, second), (second, first))
    )


class _Builder:
    def __init__(self, design: Design) -> None:
        self.design = design
        self.notes: list[str] = []
        self.entities = {entity.id: entity for entity in design.entities}
        self.table_names: set[str] = set()
        self.tables: dict[str, Table] = {}
        self.column_names: dict[str, set[str]] = {}
        # The columns each attribute became. A composite one becomes several.
        self.columns_of: dict[str, list[str]] = {}
        self.many_valued: list[tuple[Entity, Attribute]] = []
        self.untyped: list[str] = []
        self.referenced: set[str] = set()

    def build(self) -> list[Table]:
        for entity in self.design.entities:
            name = claim([snake_case(entity.name)], self.table_names)
            self.tables[entity.id] = Table(name)
        for entity in self.design.entities:
            self.add_own_columns(entity)
        for entity in self.design.entities:
            self.add_references(entity)
        for entity in self.design.entities:
            self.add_explicit_foreign_keys(entity)

        result = list(self.tables.values())
        result += [t for entity, a in self.many_valued if (t := self.value_table(entity, a))]
        result += [t for r in self.design.relationships if (t := self.link_table(r))]

        for relationship in self.design.relationships:
            self.note_unenforced(relationship)
        for table in self.tables.values():
            if not table.primary_key:
                self.notes.append(
                    f'"{table.name}" has no primary key. Check design shows how to fix it.'
                )
        if self.untyped:
            columns = ", ".join(self.untyped)
            self.notes.append(f"No data type was given for {columns}, so TEXT is used.")
        return result

    # --- Attributes ---------------------------------------------------------

    def add_own_columns(self, entity: Entity) -> None:
        table = self.tables[entity.id]
        taken = self.column_names[entity.id] = set()

        def add(attribute: Attribute) -> list[str]:
            parts = [a for a in entity.attributes if a.parent_id == attribute.id]
            if parts:
                names = [name for part in parts for name in add(part)]
            elif attribute.kind == "derived":
                self.notes.append(
                    f'"{attribute.name}" in "{entity.name}" is calculated, so it is not stored.'
                )
                names = []
            elif attribute.kind == "multivalued":
                self.many_valued.append((entity, attribute))
                names = []
            else:
                name = claim([snake_case(attribute.name)], taken)
                table.columns.append(
                    Column(name, self.type_of(table.name, attribute), not attribute.nullable)
                )
                names = [name]
            self.columns_of[attribute.id] = names
            return names

        for attribute in entity.attributes:
            if attribute.parent_id is None:
                add(attribute)
        # The diagram also avoids the names of attributes that are not columns.
        taken.update(snake_case(a.name) for a in entity.attributes)

        for key in entity.keys:
            columns = self.columns_of_key(key)
            if key.role == "candidate" and columns:
                table.unique.append(columns)
            elif key.role == "primary":
                table.primary_key = columns

    def type_of(self, table_name: str, attribute: Attribute) -> str:
        where = f"{table_name}.{snake_case(attribute.name)}"
        if not attribute.data_type.strip():
            self.untyped.append(where)
            return "TEXT"
        sql_type = to_postgres(attribute.data_type)
        if sql_type is None:
            self.notes.append(
                f'"{attribute.data_type}" is not a PostgreSQL type, so {where} uses TEXT.'
            )
        return sql_type or "TEXT"

    def columns_of_key(self, key: Key | ForeignKey) -> list[str]:
        # A key can name both a composite attribute and one of its parts.
        names = [name for id in key.attribute_ids for name in self.columns_of[id]]
        return list(dict.fromkeys(names))

    def value_table(self, entity: Entity, attribute: Attribute) -> Table | None:
        """A multivalued attribute becomes a table with one row for each value."""
        owner = self.tables[entity.id]
        if not owner.primary_key:
            self.note_left_out(attribute.name, owner)
            return None
        value_name = snake_case(attribute.name)
        table = Table(claim([f"{owner.name}_{value_name}"], self.table_names))
        taken: set[str] = set()
        self.link(table, owner, owner.name, taken)
        value = claim([value_name], taken)
        sql_type = for_reference(self.type_of(table.name, attribute))
        table.columns.append(Column(value, sql_type, True))
        table.primary_key.append(value)
        return table

    # --- Relationships ------------------------------------------------------

    def add_references(self, entity: Entity) -> None:
        """Adds the foreign keys implied by one-to-one and one-to-many relationships."""
        # Marked first: two entities that point at each other must not loop. Only
        # a weak entity waits for its target, and owners cannot form a circle.
        if entity.id in self.referenced:
            return
        self.referenced.add(entity.id)

        table = self.tables[entity.id]
        relationships = sorted(
            self.design.relationships, key=lambda r: r.id != entity.owning_relationship_id
        )
        for relationship in relationships:
            sides = find_holder(relationship, self.entities)
            if not sides or sides[0].entity_id != entity.id:
                continue
            holder, target_side = sides
            target = self.entities[target_side.entity_id]
            if any(fk.target_entity_id == target.id for fk in entity.foreign_keys):
                continue
            if target.kind != "strong":
                self.add_references(target)
            target_table = self.tables[target.id]
            if not target_table.primary_key:
                self.note_left_out(relationship.name, target_table)
                continue

            identifying = is_identifying(relationship, entity)
            columns = []
            for key_column in target_table.key_columns():
                label = snake_case(target_side.role or target.name)
                options = [
                    *([] if target_side.role or key_column.name == "id" else [key_column.name]),
                    f"{label}_{key_column.name}",
                    f"{snake_case(relationship.name)}_{key_column.name}",
                ]
                columns.append(
                    Column(
                        claim(options, self.column_names[entity.id]),
                        for_reference(key_column.type),
                        identifying or holder.participation == "total",
                    )
                )
            names = [column.name for column in columns]
            table.foreign_keys.append(
                TableForeignKey(names, target_table.name, target_table.primary_key, identifying)
            )
            if holder.multiplicity == "1":
                table.unique.append(names)
            if identifying:
                table.columns[:0] = columns
                if entity.kind == "associative":
                    table.primary_key += names
                else:
                    partial = next((k for k in entity.keys if k.role == "partial"), None)
                    own = self.columns_of_key(partial) if partial else []
                    table.primary_key = names + own if own else []
            else:
                table.columns += columns

    def add_explicit_foreign_keys(self, entity: Entity) -> None:
        for foreign_key in entity.foreign_keys:
            target = self.entities[foreign_key.target_entity_id]
            key = next(k for k in target.keys if k.id == foreign_key.target_key_id)
            columns = self.columns_of_key(foreign_key)
            target_columns = self.columns_of_key(key)
            if columns and len(columns) == len(target_columns):
                self.tables[entity.id].foreign_keys.append(
                    TableForeignKey(columns, self.tables[target.id].name, target_columns)
                )

    def link_table(self, relationship: Relationship) -> Table | None:
        """A many-to-many relationship becomes a table with one row for each pair."""
        if any(side.multiplicity == "1" for side in relationship.participants):
            return None
        targets = [self.tables[side.entity_id] for side in relationship.participants]
        for target in targets:
            if not target.primary_key:
                self.note_left_out(relationship.name, target)
                return None

        name = snake_case(relationship.name)
        both = f"{targets[0].name}_{name}_{targets[1].name}"
        table = Table(claim([name, both], self.table_names))
        taken: set[str] = set()
        for side, target in zip(relationship.participants, targets, strict=True):
            self.link(table, target, snake_case(side.role) if side.role else target.name, taken)
        return table

    @staticmethod
    def link(table: Table, target: Table, label: str, taken: set[str]) -> None:
        """Makes the key of `target` part of the key of `table`."""
        names = []
        for column in target.key_columns():
            # "id" alone would not say whose it is; "student_id" already does.
            is_clear = column.name.startswith(f"{label}_")
            name = claim([column.name if is_clear else f"{label}_{column.name}"], taken)
            table.columns.append(Column(name, for_reference(column.type), True))
            names.append(name)
        table.primary_key += names
        table.foreign_keys.append(
            TableForeignKey(names, target.name, target.primary_key, cascade=True)
        )

    def note_left_out(self, name: str, keyless: Table) -> None:
        self.notes.append(f'"{name}" was left out, because "{keyless.name}" has no primary key.')

    def note_unenforced(self, relationship: Relationship) -> None:
        sides = find_holder(relationship, self.entities)
        for side, other in (relationship.participants, relationship.participants[::-1]):
            if side.participation == "total" and not (sides and sides[0] is side):
                every, one = (s.role or self.entities[s.entity_id].name for s in (side, other))
                self.notes.append(
                    f'"Every {every} must have a {one}" cannot be a rule in these tables, '
                    "so your app has to check it."
                )
