"""
Turns tables back into a design: the export (tables.py) in reverse.

The result is a list of the same operations the form and the canvas use, so the
frontend checks an import with the same rules as any other change. It stays a
proposal until the user accepts it.
"""

import re
from typing import Any

from app.sql_reader import read_tables
from app.tables import Column, Table, TableForeignKey

Operation = dict[str, Any]


def import_sql(sql: str) -> tuple[list[Operation], list[str]]:
    tables, notes = read_tables(sql)
    importer = _Importer(tables)
    importer.run()
    return importer.operations, importer.notes + notes


def readable(name: str) -> str:
    """ "student_id" becomes "Student ID"."""
    text = re.sub(r"[_\s]+", " ", name.lower() if name.isupper() else name).strip()
    words = ["ID" if word.lower() == "id" else word for word in text.split()]
    joined = " ".join(words) or name
    return joined[0].upper() + joined[1:]


class _Importer:
    def __init__(self, tables: list[Table]) -> None:
        self.tables = tables
        self.by_name = {table.name: table for table in tables}
        self.referenced = {fk.target for table in tables for fk in table.foreign_keys}
        self.operations: list[Operation] = []
        self.notes: list[str] = []
        self.entity_ids: dict[str, str] = {}
        self.entity_names: dict[str, str] = {}
        self.used_names: dict[str, set[str]] = {}
        self.count = 0

    def run(self) -> None:
        # Decided first: a table can only be a link or a list of values if no
        # other table points at it.
        links = [table for table in self.tables if self.is_link(table)]
        values = [table for table in self.tables if self.is_value_list(table)]
        entities = [t for t in self.tables if t not in links and t not in values]

        relationships: list[tuple[Table, TableForeignKey, bool]] = []
        for table in entities:
            relationships += self.add_entity(table)
        for table in values:
            self.add_values(table)
        for table, foreign_key, is_owner in relationships:
            self.add_relationship(table, foreign_key, is_owner)
        for table in links:
            self.add_link(table)

    # --- What a table stands for ----------------------------------------------

    def is_link(self, table: Table) -> bool:
        """Two foreign keys and nothing else: a many-to-many relationship."""
        columns = [name for fk in table.foreign_keys for name in fk.columns]
        everything = {column.name for column in table.columns}
        return (
            len(table.foreign_keys) == 2
            and len(columns) == len(set(columns))
            and set(columns) == everything
            and set(table.primary_key) in (set(), everything)
            and table.name not in self.referenced
        )

    def is_value_list(self, table: Table) -> bool:
        """
        "student_phone" with only a key and a phone: a multivalued attribute. A weak
        entity can look the same, so the name decides.
        """
        if len(table.foreign_keys) != 1 or table.name in self.referenced:
            return False
        [foreign_key] = table.foreign_keys
        return (
            len(table.columns) == len(foreign_key.columns) + 1
            and len(table.primary_key) == len(table.columns)
            and table.name.lower().startswith(f"{foreign_key.target.lower()}_")
        )

    @staticmethod
    def find_owner(table: Table) -> TableForeignKey | None:
        """A weak entity's key holds the key of its owner and something of its own."""
        key = set(table.primary_key)
        borrowed = {name for fk in table.foreign_keys for name in fk.columns}
        if not key - borrowed:
            return None
        return next(
            (fk for fk in table.foreign_keys if set(fk.columns) < key and fk.target != table.name),
            None,
        )

    @staticmethod
    def is_associative(table: Table) -> bool:
        """Its key is made only of the keys of the entities it connects."""
        parts = [fk for fk in table.foreign_keys if set(fk.columns) <= set(table.primary_key)]
        return len(parts) > 1 and {c for fk in parts for c in fk.columns} == set(table.primary_key)

    # --- Entities -------------------------------------------------------------

    def new_id(self, kind: str) -> str:
        self.count += 1
        return f"{kind}-{self.count}"

    def unused(self, scope: str, name: str) -> str:
        """Names must differ by more than upper and lower case."""
        used = self.used_names.setdefault(scope, set())
        result, number = name, 2
        while result.lower() in used:
            result, number = f"{name} {number}", number + 1
        used.add(result.lower())
        return result

    def add_entity(self, table: Table) -> list[tuple[Table, TableForeignKey, bool]]:
        """Adds the entity and returns the relationships to add once all entities exist."""
        entity_id = self.entity_ids[table.name] = self.new_id("entity")
        name = self.entity_names[table.name] = self.unused("", readable(table.name))
        owner = self.find_owner(table)
        associative = owner is None and self.is_associative(table)
        self.operations.append(
            {
                "type": "createEntity",
                "id": entity_id,
                "name": name,
                "weak": owner is not None,
                "associative": associative,
            }
        )

        borrowed = {c for fk in table.foreign_keys for c in fk.columns}
        own_key = [c for c in table.primary_key if c not in borrowed]
        if owner:
            self.notes.append(
                f'"{name}" is a weak entity, because its key includes the key of '
                f'"{readable(owner.target)}".'
            )
            extra = [c for c in table.primary_key if c in borrowed and c not in owner.columns]
            if extra:
                self.notes.append(f'"{name}" will have a shorter key, without {", ".join(extra)}.')
        elif not associative and len(own_key) < len(table.primary_key):
            # A key that is also a foreign key, such as employee.person_id. The
            # design needs it as an attribute, or the entity would have no key.
            own_key = table.primary_key
            self.notes.append(
                f'The key of "{name}" also points at another table. In the design it is '
                "an attribute, and the link is a separate relationship."
            )

        attributes = {
            column.name: self.add_attribute(entity_id, column)
            for column in table.columns
            if column.name not in borrowed or column.name in own_key
        }
        if own_key:
            role = "partial" if owner else "primary"
            self.add_key(entity_id, [attributes[c] for c in own_key], role)
        seen = {frozenset(own_key)}
        for unique in table.unique:
            if all(c in attributes for c in unique) and frozenset(unique) not in seen:
                self.add_key(entity_id, [attributes[c] for c in unique], "candidate")
            seen.add(frozenset(unique))
        return [(table, fk, fk is owner) for fk in table.foreign_keys]

    def add_attribute(self, entity_id: str, column: Column, kind: str = "simple") -> str:
        attribute_id = self.new_id("attribute")
        self.operations.append(
            {
                "type": "addAttribute",
                "id": attribute_id,
                "entityId": entity_id,
                "name": self.unused(entity_id, readable(column.name)),
                "kind": kind,
                "dataType": column.type,
                "nullable": not column.required,
            }
        )
        return attribute_id

    def add_key(self, entity_id: str, attribute_ids: list[str], role: str) -> None:
        self.operations.append(
            {
                "type": "defineKey",
                "entityId": entity_id,
                "attributeIds": attribute_ids,
                "role": role,
            }
        )

    def add_values(self, table: Table) -> None:
        [foreign_key] = table.foreign_keys
        value = next(c for c in table.columns if c.name not in foreign_key.columns)
        # Having no values at all is always allowed, so it is not required.
        column = Column(value.name, value.type)
        self.add_attribute(self.entity_ids[foreign_key.target], column, "multivalued")
        self.notes.append(
            f'"{table.name}" became the multivalued attribute "{readable(value.name)}" '
            f'of "{self.entity_names[foreign_key.target]}".'
        )

    # --- Relationships --------------------------------------------------------

    def add_relationship(self, table: Table, foreign_key: TableForeignKey, is_owner: bool) -> None:
        columns = set(foreign_key.columns)
        in_key = columns <= set(table.primary_key)
        required = in_key or all(c.required for c in table.columns if c.name in columns)
        if self.is_associative(table) and required and not in_key:
            # Every required link of such an entity counts as part of its key.
            required = False
            self.notes.append(
                f'The link from "{self.entity_names[table.name]}" to '
                f'"{self.entity_names[foreign_key.target]}" became optional.'
            )
        is_single = columns == set(table.primary_key) or columns in map(set, table.unique)
        role, own_role = self.roles(table, foreign_key)

        relationship_id = self.new_id("relationship")
        self.operations.append(
            self.relationship(
                relationship_id,
                "has",
                (foreign_key.target, role, "1", "partial"),
                (
                    table.name,
                    own_role,
                    "1" if is_single else "N",
                    "total" if required else "partial",
                ),
            )
        )
        if is_owner:
            self.operations.append(
                {
                    "type": "assignOwner",
                    "entityId": self.entity_ids[table.name],
                    "relationshipId": relationship_id,
                }
            )

    def add_link(self, table: Table) -> None:
        first, second = table.foreign_keys
        roles = ["", ""]
        if first.target == second.target:
            roles = [self.role_of(first), self.role_of(second)]
            if roles[0] == roles[1]:
                roles[1] += " 2"
        self.operations.append(
            self.relationship(
                self.new_id("relationship"),
                readable(table.name),
                (first.target, roles[0], "N", "partial"),
                (second.target, roles[1], "N", "partial"),
            )
        )
        self.notes.append(f'"{table.name}" became a many-to-many relationship.')

    def relationship(self, id: str, name: str, *sides: tuple[str, str, str, str]) -> Operation:
        return {
            "type": "createRelationship",
            "id": id,
            "name": name,
            "participants": [
                {
                    "entityId": self.entity_ids[table_name],
                    "role": role,
                    "multiplicity": multiplicity,
                    "participation": participation,
                }
                for table_name, role, multiplicity, participation in sides
            ],
        }

    def roles(self, table: Table, foreign_key: TableForeignKey) -> tuple[str, str]:
        """Roles are needed only when two links would otherwise look the same."""
        same_target = [fk for fk in table.foreign_keys if fk.target == foreign_key.target]
        if foreign_key.target == table.name:
            role, own_role = self.role_of(foreign_key), self.entity_names[table.name].lower()
            return (role if role != own_role else "parent"), own_role
        return (self.role_of(foreign_key) if len(same_target) > 1 else ""), ""

    def role_of(self, foreign_key: TableForeignKey) -> str:
        """ "home_team_id" plays the role "home team"."""
        name = foreign_key.columns[0]
        return (
            re.sub(r"[_\s]+", " ", re.sub(r"_?id$", "", name, flags=re.I)).strip().lower() or name
        )
