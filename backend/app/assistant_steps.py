"""What the AI may propose, and how that becomes changes to a design.

The AI works with names, as people do. This turns each step into operations with
ids, the same ones the form and canvas use, and refuses steps that do not fit.
"""

from typing import Any, Literal
from uuid import uuid4

from pydantic import BaseModel, Field

from app.design import Design

Operation = dict[str, Any]
Kind = Literal["simple", "composite", "multivalued", "derived"]


class AttributeStep(BaseModel):
    name: str
    kind: Kind = "simple"
    data_type: str = Field(
        default="", description="A PostgreSQL type such as INT or VARCHAR(100). Empty if composite."
    )
    required: bool = False
    part_of: str | None = Field(
        default=None, description="The composite attribute this is a part of. List that one first."
    )


class Step(BaseModel):
    """One change. Only the fields its action needs are filled in."""

    action: Literal[
        "add_entity",
        "rename_entity",
        "delete_entity",
        "add_attributes",
        "change_attribute",
        "delete_attribute",
        "set_key",
        "add_relationship",
        "change_relationship",
        "delete_relationship",
    ]
    entity: str | None = Field(default=None, description="The entity to add or change.")
    new_name: str | None = Field(default=None, description="For renaming.")
    weak: bool = Field(
        default=False, description="add_entity: it cannot be identified without an owner."
    )
    attributes: list[AttributeStep] = Field(
        default_factory=list,
        description="add_entity, add_attributes; change_attribute: one, its new description.",
    )
    attribute: str | None = Field(
        default=None, description="change_attribute, delete_attribute: its current name."
    )
    key: list[str] = Field(
        default_factory=list,
        description="add_entity, set_key: attributes that identify one. Partial key if weak.",
    )
    relationship: str | None = Field(default=None, description="The relationship's name.")
    first_entity: str | None = None
    second_entity: str | None = None
    first_role: str = Field(default="", description="Only when an entity relates to itself.")
    second_role: str = ""
    first_count: Literal["1", "N"] | None = Field(
        default=None, description="How many of the first entity one second entity can have."
    )
    second_count: Literal["1", "N"] | None = Field(
        default=None, description="How many of the second entity one first entity can have."
    )
    first_required: bool | None = Field(
        default=None, description="Every one of the first entity takes part."
    )
    second_required: bool | None = Field(
        default=None, description="Every one of the second entity takes part."
    )
    identifies: str | None = Field(
        default=None,
        description="add_relationship: the weak entity this ties to its owner.",
    )


class StepError(ValueError):
    """Why a step does not fit, written so the AI can correct it."""


class _Entity:
    def __init__(self, id: str, name: str, weak: bool) -> None:
        self.id = id
        self.name = name
        self.weak = weak
        self.attributes: dict[str, tuple[str, str, Kind]] = {}
        self.key_id: str | None = None


class _Relationship:
    def __init__(self, id: str, name: str, entities: tuple[str, str]) -> None:
        self.id = id
        self.name = name
        self.entities = entities


class StepReader:
    """Follows the design as it would look after each step."""

    def __init__(self, design: Design) -> None:
        self.operations: list[Operation] = []
        self.changes: list[str] = []
        self.entities: dict[str, _Entity] = {}
        self.relationships: list[_Relationship] = []
        self.deleted: set[str] = set()  # Names of relationships that went with an entity.
        for source in design.entities:
            entity = _Entity(source.id, source.name, source.kind == "weak")
            for a in source.attributes:
                entity.attributes[a.name.lower()] = (a.id, a.name, a.kind)
            role = "partial" if entity.weak else "primary"
            entity.key_id = next((k.id for k in source.keys if k.role == role), None)
            self.entities[source.name.lower()] = entity
        for r in design.relationships:
            first, second = (p.entity_id for p in r.participants)
            self.relationships.append(_Relationship(r.id, r.name, (first, second)))

    def read(self, step: Step) -> None:
        getattr(self, f"_{step.action}")(step)

    def name_design(self, title: str) -> None:
        name = _named(title, "title")
        self._add("renameModel", name=name)
        self.changes.append(f"Name the design {name}")

    def _add(self, type: str, **fields: Any) -> None:
        self.operations.append({"type": type, **fields})

    # --- Finding things by name ---

    def _entity(self, name: str | None) -> _Entity:
        found = self.entities.get((name or "").strip().lower())
        if found is None:
            raise StepError(f'There is no entity named "{name}".')
        return found

    def _attribute(self, entity: _Entity, name: str | None) -> tuple[str, str, Kind]:
        found = entity.attributes.get((name or "").strip().lower())
        if found is None:
            raise StepError(f'"{entity.name}" has no attribute named "{name}".')
        return found

    def _relationship(self, step: Step) -> _Relationship:
        name = _named(step.relationship, "relationship")
        found = [r for r in self.relationships if r.name.lower() == name.lower()]
        if len(found) > 1 and step.first_entity and step.second_entity:
            sides = {self._entity(step.first_entity).id, self._entity(step.second_entity).id}
            found = [r for r in found if set(r.entities) == sides]
        if len(found) != 1:
            problem = "is no" if not found else "is more than one"
            raise StepError(f'There {problem} relationship named "{name}".')
        return found[0]

    # --- The steps ---

    def _add_entity(self, step: Step) -> None:
        name = _named(step.entity, "entity")
        if name.lower() in self.entities:
            raise StepError(f'There is already an entity named "{name}".')
        entity = _Entity(str(uuid4()), name, step.weak)
        self.entities[name.lower()] = entity
        self._add("createEntity", id=entity.id, name=name, weak=step.weak)
        listed = {a.name.strip().lower() for a in step.attributes}
        # The AI sometimes names a key without also listing it as an attribute.
        forgotten = [k for k in step.key if k.strip().lower() not in listed]
        attributes = [AttributeStep(name=k, required=True) for k in forgotten] + step.attributes
        self._create_attributes(entity, attributes)
        if step.key:
            self._define_key(entity, step.key)
        details = [
            f"{a.name} (key)" if a.name.lower() in {k.lower() for k in step.key} else a.name
            for a in attributes
        ]
        kind = "weak entity" if step.weak else "entity"
        self.changes.append(f"Add {kind} {name}" + (f": {', '.join(details)}" if details else ""))

    def _rename_entity(self, step: Step) -> None:
        entity = self._entity(step.entity)
        name = _named(step.new_name, "new_name")
        if self.entities.get(name.lower(), entity) is not entity:
            raise StepError(f'There is already an entity named "{name}".')
        self._add("updateEntity", entityId=entity.id, name=name)
        self.changes.append(f"Rename {entity.name} to {name}")
        del self.entities[entity.name.lower()]
        entity.name = name
        self.entities[name.lower()] = entity

    def _delete_entity(self, step: Step) -> None:
        entity = self._entity(step.entity)
        self._add("deleteEntity", entityId=entity.id, cascade=True)
        self.changes.append(f"Delete {entity.name} and its relationships")
        del self.entities[entity.name.lower()]
        self.deleted |= {r.name.lower() for r in self.relationships if entity.id in r.entities}
        self.relationships = [r for r in self.relationships if entity.id not in r.entities]

    def _add_attributes(self, step: Step) -> None:
        entity = self._entity(step.entity)
        if not step.attributes:
            raise StepError("add_attributes needs attributes.")
        self._create_attributes(entity, step.attributes)
        self.changes.append(f"Add to {entity.name}: {', '.join(a.name for a in step.attributes)}")

    def _create_attributes(self, entity: _Entity, attributes: list[AttributeStep]) -> None:
        for attribute in attributes:
            name = _named(attribute.name, "attribute name")
            if name.lower() in entity.attributes:
                raise StepError(f'"{entity.name}" already has an attribute named "{name}".')
            parent = {}
            if attribute.part_of:
                parent_id, _, parent_kind = self._attribute(entity, attribute.part_of)
                if parent_kind != "composite":
                    raise StepError(f'"{attribute.part_of}" must be composite to have parts.')
                parent = {"parentId": parent_id}
            id = str(uuid4())
            entity.attributes[name.lower()] = (id, name, attribute.kind)
            self._add(
                "addAttribute",
                id=id,
                entityId=entity.id,
                name=name,
                kind=attribute.kind,
                dataType=attribute.data_type,
                nullable=not attribute.required,
                **parent,
            )

    def _change_attribute(self, step: Step) -> None:
        entity = self._entity(step.entity)
        id, old_name, _ = self._attribute(entity, step.attribute)
        if len(step.attributes) != 1:
            raise StepError("change_attribute needs exactly one item in attributes.")
        new = step.attributes[0]
        name = _named(new.name, "attribute name")
        if name.lower() != old_name.lower() and name.lower() in entity.attributes:
            raise StepError(f'"{entity.name}" already has an attribute named "{name}".')
        self._add(
            "updateAttribute",
            entityId=entity.id,
            attributeId=id,
            name=name,
            kind=new.kind,
            dataType=new.data_type,
            nullable=not new.required,
        )
        del entity.attributes[old_name.lower()]
        entity.attributes[name.lower()] = (id, name, new.kind)
        details = [new.kind, new.data_type, "required" if new.required else "optional"]
        self.changes.append(
            f"Change {entity.name}'s {old_name} to {name} ({', '.join(filter(None, details))})"
        )

    def _delete_attribute(self, step: Step) -> None:
        entity = self._entity(step.entity)
        id, name, _ = self._attribute(entity, step.attribute)
        self._add("removeAttribute", entityId=entity.id, attributeId=id, cascade=True)
        del entity.attributes[name.lower()]
        self.changes.append(f"Delete {name} from {entity.name}")

    def _set_key(self, step: Step) -> None:
        entity = self._entity(step.entity)
        self._define_key(entity, step.key)
        self.changes.append(f"Make {', '.join(step.key)} the key of {entity.name}")

    def _define_key(self, entity: _Entity, names: list[str]) -> None:
        if not names:
            raise StepError(f'The key of "{entity.name}" needs at least one attribute.')
        members = [self._attribute(entity, name) for name in names]
        for _, name, kind in members:
            if kind not in ("simple", "composite"):
                raise StepError(f'"{name}" is {kind}, so it cannot be part of a key.')
        ids = [id for id, _, _ in members]
        if entity.key_id:
            self._add(
                "setKeyAttributes", entityId=entity.id, keyId=entity.key_id, attributeIds=ids
            )
            return
        entity.key_id = str(uuid4())
        role = "partial" if entity.weak else "primary"
        self._add(
            "defineKey", id=entity.key_id, entityId=entity.id, attributeIds=ids, role=role
        )

    def _add_relationship(self, step: Step) -> None:
        name = _named(step.relationship, "relationship")
        first, second = self._entity(step.first_entity), self._entity(step.second_entity)
        if step.first_count is None or step.second_count is None:
            raise StepError(f'"{name}" needs first_count and second_count.')
        if first is second and (
            not step.first_role or step.first_role.lower() == step.second_role.lower()
        ):
            raise StepError(f'"{name}" relates {first.name} to itself, so it needs two roles.')

        required = [bool(step.first_required), bool(step.second_required)]
        weak = self._entity(step.identifies) if step.identifies else None
        if weak and (weak not in (first, second) or first is second or not weak.weak):
            # Said of an entity with a key of its own, which needs no owner.
            weak = None
        if weak:
            if (step.second_count if weak is first else step.first_count) != "1":
                raise StepError(f'The owner side of "{name}" must have count 1.')
            # A weak entity cannot exist without its owner.
            required[0 if weak is first else 1] = True

        relationship = _Relationship(str(uuid4()), name, (first.id, second.id))
        self.relationships.append(relationship)
        sides = zip(
            (first, second),
            (step.first_count, step.second_count),
            (step.first_role, step.second_role),
            required,
            strict=True,
        )
        self._add(
            "createRelationship",
            id=relationship.id,
            name=name,
            participants=[
                {
                    "entityId": entity.id,
                    "multiplicity": count,
                    "role": role,
                    "participation": "total" if must else "partial",
                }
                for entity, count, role, must in sides
            ],
        )
        if weak:
            self._add("assignOwner", entityId=weak.id, relationshipId=relationship.id)
        self.changes.append(
            f"Connect {first.name} and {second.name}: {name} "
            f"({step.first_count} : {step.second_count})"
        )

    def _change_relationship(self, step: Step) -> None:
        relationship = self._relationship(step)
        if step.new_name:
            self._add("updateRelationship", relationshipId=relationship.id, name=step.new_name)
        # The AI may name the two entities the other way round.
        turned = bool(
            step.first_entity
            and self._entity(step.first_entity).id == relationship.entities[1]
            and relationship.entities[0] != relationship.entities[1]
        )
        sides = [
            (step.first_count, step.first_required),
            (step.second_count, step.second_required),
        ]
        for side, (count, required) in enumerate(reversed(sides) if turned else sides):
            fields: dict[str, Any] = {}
            if count is not None:
                fields["multiplicity"] = count
            if required is not None:
                fields["participation"] = "total" if required else "partial"
            if fields:
                self._add("setConstraint", relationshipId=relationship.id, side=side, **fields)
        parts = [f"now called {step.new_name}"] if step.new_name else []
        if step.first_count or step.second_count:
            parts.append(f"{step.first_count or '?'} : {step.second_count or '?'}")
        if step.first_required is not None or step.second_required is not None:
            parts.append("who must take part")
        if not parts:
            raise StepError("change_relationship needs something to change.")
        self.changes.append(f"Change {relationship.name}: {', '.join(parts)}")
        relationship.name = step.new_name or relationship.name

    def _delete_relationship(self, step: Step) -> None:
        name = _named(step.relationship, "relationship").lower()
        if name in self.deleted and all(r.name.lower() != name for r in self.relationships):
            return
        relationship = self._relationship(step)
        self._add("deleteRelationship", relationshipId=relationship.id, cascade=True)
        self.relationships.remove(relationship)
        self.changes.append(f"Delete the relationship {relationship.name}")


def _named(value: str | None, field: str) -> str:
    if not value or not value.strip():
        raise StepError(f"A step is missing its {field}.")
    return value.strip()
