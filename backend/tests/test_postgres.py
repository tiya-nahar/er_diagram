import json
from pathlib import Path

import pytest

from app.design import Design, Entity, Key
from app.postgres import export_sql
from app.tables import build_tables
from tests.builders import COURSE, STUDENT, attribute, design, entity, relationship


def sql_of(*parts) -> str:
    return export_sql(design(*parts))[0]


def test_agrees_with_the_diagram_about_foreign_keys():
    # src/model/references.test.ts checks the diagram with the same file.
    shared = json.loads((Path(__file__).parent / "shared_design.json").read_text())
    model = Design.model_validate(shared["design"])
    tables = {table.name: table for table in build_tables(model)[0]}
    found = {
        e.id: [fk.columns for fk in tables[e.name.lower()].foreign_keys] for e in model.entities
    }
    assert found == shared["references"]


def test_one_to_many_puts_the_key_on_the_many_side():
    sql = sql_of(COURSE, STUDENT, relationship("Takes", ("s", "1"), ("c", "N", "total")))
    assert sql == (
        "-- Test\n-- PostgreSQL\n\n"
        "CREATE TABLE student (\n    student_id INT,\n    PRIMARY KEY (student_id)\n);\n\n"
        "CREATE TABLE course (\n    course_id INT,\n    student_id INT NOT NULL,\n"
        "    PRIMARY KEY (course_id),\n"
        "    FOREIGN KEY (student_id) REFERENCES student (student_id)\n);\n"
    )


def test_one_to_one_allows_each_reference_once():
    sql = sql_of(STUDENT, COURSE, relationship("Leads", ("s", "1"), ("c", "1")))
    assert "UNIQUE (student_id)" in sql


def test_many_to_many_becomes_its_own_table():
    sql = sql_of(STUDENT, COURSE, relationship("Enrolls", ("s", "N"), ("c", "N")))
    assert "CREATE TABLE enrolls (" in sql
    assert "PRIMARY KEY (student_id, course_id)" in sql
    assert sql.count("ON DELETE CASCADE") == 2


def test_many_to_many_with_itself_uses_the_roles():
    knows = relationship("Knows", ("s", "N", "partial", "from"), ("s", "N", "partial", "to"))
    assert "PRIMARY KEY (from_student_id, to_student_id)" in sql_of(STUDENT, knows)


def test_weak_entity_includes_the_key_of_its_owner():
    room = entity(
        "r", "Room", attribute("no", "Room No"), key="no", kind="weak", owning_relationship_id="has"
    )
    sql = sql_of(STUDENT, room, relationship("has", ("s", "1"), ("r", "N", "total")))
    assert "PRIMARY KEY (student_id, room_no)" in sql
    assert "REFERENCES student (student_id) ON DELETE CASCADE" in sql


def test_attribute_kinds():
    person = entity(
        "p",
        "Person",
        attribute("id", "ID", "SERIAL"),
        attribute("name", "Name", "", kind="composite"),
        attribute("first", "First name", "VARCHAR(50)", parent_id="name", nullable=False),
        attribute("phone", "Phone", "VARCHAR(15)", kind="multivalued"),
        attribute("age", "Age", kind="derived"),
        key="id",
    )
    sql, notes = export_sql(design(person))
    assert "first_name VARCHAR(50) NOT NULL" in sql
    # The copied key must not count up by itself.
    assert "CREATE TABLE person_phone (\n    person_id INTEGER,\n    phone VARCHAR(15)" in sql
    assert "age" not in sql
    assert notes == ['"Age" in "Person" is calculated, so it is not stored.']


def test_a_key_can_hold_a_composite_attribute_and_its_part():
    person = Entity(
        id="p",
        name="Person",
        attributes=[
            attribute("name", "Name", kind="composite"),
            attribute("first", "First", parent_id="name"),
            attribute("last", "Last", parent_id="name"),
        ],
        keys=[Key(id="k", role="primary", attribute_ids=["first", "name"])],
    )
    assert "PRIMARY KEY (first, last)" in sql_of(person)


def test_tables_that_point_at_each_other_are_linked_at_the_end():
    sql = sql_of(
        STUDENT,
        COURSE,
        relationship("a", ("s", "1"), ("c", "N")),
        relationship("b", ("c", "1"), ("s", "N")),
    )
    assert sql.endswith(
        "ALTER TABLE student\n    ADD FOREIGN KEY (course_id) REFERENCES course (course_id);\n"
    )


def test_names_are_made_safe():
    parts = [
        entity("a", "Order", attribute("x", 'say "hi"; --'), attribute("y", "2nd"), key="x"),
        entity("b", "order", attribute("z", "User")),
        entity("c", "x" * 80),
        entity("d", "x" * 90),
    ]
    sql = export_sql(design(*parts, name="A\nDROP TABLE a;"))[0]
    assert sql.startswith("-- A DROP TABLE a;\n")
    assert 'CREATE TABLE "order" (\n    say_hi INT,\n    "2nd" INT,' in sql
    assert 'CREATE TABLE order_2 (\n    "user" INT' in sql
    assert "x" * 61 + "_2" in sql


def test_explains_what_it_could_not_do():
    keyless = entity("k", "Notes", attribute("t", "Text", ""))
    sql, notes = export_sql(
        design(STUDENT, keyless, relationship("Writes", ("s", "N", "total"), ("k", "N")))
    )
    assert "writes" not in sql
    assert notes == [
        '"Writes" was left out, because "notes" has no primary key.',
        '"Every Student must have a Notes" cannot be a rule in these tables, '
        "so your app has to check it.",
        '"notes" has no primary key. Check design shows how to fix it.',
        "No data type was given for notes.text, so TEXT is used.",
    ]


@pytest.mark.parametrize("typed", ["INT); DROP TABLE student; --", "VARCHAR(0)", "colour"])
def test_unknown_types_never_reach_the_sql(typed):
    sql, notes = export_sql(design(entity("a", "A", attribute("x", "X", typed))))
    assert "    x TEXT\n" in sql
    assert any("is not a PostgreSQL type" in note for note in notes)
