"""Short ways to write designs in tests."""

from app.design import Attribute, Design, Entity, Key, Participant, Relationship


def attribute(id: str, name: str, data_type: str = "INT", **more) -> Attribute:
    return Attribute(id=id, name=name, data_type=data_type, **more)


def entity(id: str, name: str, *attributes: Attribute, key: str | None = None, **more) -> Entity:
    """`key` is the id of the attribute that identifies the entity."""
    role = "partial" if more.get("kind") == "weak" else "primary"
    keys = [Key(id=f"{id}-key", role=role, attribute_ids=[key])] if key else []
    return Entity(id=id, name=name, attributes=attributes, keys=keys, **more)


def relationship(name: str, first: tuple, second: tuple) -> Relationship:
    """Each side is (entity id, multiplicity, participation, role); the last two are optional."""
    names = ("entity_id", "multiplicity", "participation", "role")
    sides = [Participant(**dict(zip(names, side, strict=False))) for side in (first, second)]
    return Relationship(id=name, name=name, participants=sides)


def design(*parts: Entity | Relationship, name: str = "Test") -> Design:
    return Design(
        name=name,
        entities=[p for p in parts if isinstance(p, Entity)],
        relationships=[p for p in parts if isinstance(p, Relationship)],
    )


STUDENT = entity("s", "Student", attribute("sid", "Student ID"), key="sid")
COURSE = entity("c", "Course", attribute("cid", "Course ID"), key="cid")
