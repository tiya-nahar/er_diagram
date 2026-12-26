"""The Design Model as the frontend sends it. Mirrors src/model/types.ts."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel


class DesignPart(BaseModel):
    """JSON uses camelCase and Python uses snake_case; this accepts both."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)


class Attribute(DesignPart):
    id: str
    name: str
    kind: Literal["simple", "composite", "multivalued", "derived"] = "simple"
    data_type: str = ""
    nullable: bool = True
    parent_id: str | None = None


class Key(DesignPart):
    id: str
    role: Literal["primary", "candidate", "partial"]
    attribute_ids: list[str]


class ForeignKey(DesignPart):
    id: str
    attribute_ids: list[str]
    target_entity_id: str
    target_key_id: str


class Entity(DesignPart):
    id: str
    name: str
    kind: Literal["strong", "weak", "associative"] = "strong"
    attributes: list[Attribute] = Field(default_factory=list)
    keys: list[Key] = Field(default_factory=list)
    foreign_keys: list[ForeignKey] = Field(default_factory=list)
    owning_relationship_id: str | None = None


class Participant(DesignPart):
    entity_id: str
    role: str = ""
    multiplicity: Literal["1", "N"]
    participation: Literal["partial", "total"] = "partial"


class Relationship(DesignPart):
    id: str
    name: str
    participants: tuple[Participant, Participant]


class Design(DesignPart):
    name: str
    entities: list[Entity] = Field(default_factory=list)
    relationships: list[Relationship] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_references(self) -> Self:
        """Rejects ids that lead nowhere or in a circle, so later code can trust them."""
        entities = {entity.id: entity for entity in self.entities}
        relationships = {r.id: r for r in self.relationships}

        for relationship in self.relationships:
            for participant in relationship.participants:
                _require(participant.entity_id in entities, relationship.name)

        for entity in self.entities:
            parents = {a.id: a.parent_id for a in entity.attributes}
            _require(all(p is None or p in parents for p in parents.values()), entity.name)
            for attribute_id in parents:
                _require(_ends(attribute_id, parents), entity.name)
            for key in [*entity.keys, *entity.foreign_keys]:
                _require(all(id in parents for id in key.attribute_ids), entity.name)
            for foreign_key in entity.foreign_keys:
                target = entities.get(foreign_key.target_entity_id)
                _require(
                    target is not None
                    and any(key.id == foreign_key.target_key_id for key in target.keys),
                    entity.name,
                )

        owners: dict[str, str | None] = dict.fromkeys(entities)
        for entity in self.entities:
            if entity.owning_relationship_id is None:
                continue
            owning = relationships.get(entity.owning_relationship_id)
            sides = [p.entity_id for p in owning.participants] if owning else []
            _require(entity.id in sides and len(set(sides)) == 2, entity.name)
            owners[entity.id] = next(id for id in sides if id != entity.id)
        for entity in self.entities:
            _require(_ends(entity.id, owners), entity.name)
        return self


def _require(condition: bool, name: str) -> None:
    if not condition:
        raise ValueError(f'"{name}" refers to something that is missing or circular.')


def _ends(start: str, next_of: dict[str, str | None]) -> bool:
    """Whether following the links from `start` comes to an end."""
    seen: set[str] = set()
    current: str | None = start
    while current is not None:
        if current in seen:
            return False
        seen.add(current)
        current = next_of[current]
    return True
