import pytest
from fastapi.testclient import TestClient

from app.import_design import import_sql, readable
from app.main import app
from app.sql_reader import UnreadableSql

STUDENT = "CREATE TABLE student (student_id INT PRIMARY KEY, email VARCHAR(50) UNIQUE NOT NULL);"


def parts(sql: str, kind: str) -> list[dict]:
    return [op for op in import_sql(sql)[0] if op["type"] == kind]


def sides(sql: str) -> list[list[tuple]]:
    names = {op["id"]: op["name"] for op in parts(sql, "createEntity")}
    return [
        [
            (names[p["entityId"]], p["role"], p["multiplicity"], p["participation"])
            for p in op["participants"]
        ]
        for op in parts(sql, "createRelationship")
    ]


def test_a_table_becomes_an_entity():
    [entity] = parts(STUDENT, "createEntity")
    assert (entity["name"], entity["weak"], entity["associative"]) == ("Student", False, False)
    found = [(a["name"], a["dataType"], a["nullable"]) for a in parts(STUDENT, "addAttribute")]
    assert found == [("Student ID", "INT", True), ("Email", "VARCHAR(50)", False)]
    assert [k["role"] for k in parts(STUDENT, "defineKey")] == ["primary", "candidate"]


def test_a_foreign_key_becomes_a_relationship_and_not_an_attribute():
    sql = (
        STUDENT
        + "CREATE TABLE book (isbn INT PRIMARY KEY, reader INT NOT NULL REFERENCES student);"
    )
    assert sides(sql) == [[("Student", "", "1", "partial"), ("Book", "", "N", "total")]]
    assert "Reader" not in [a["name"] for a in parts(sql, "addAttribute")]


def test_a_unique_foreign_key_is_one_to_one():
    sql = (
        STUDENT
        + "CREATE TABLE card (no INT PRIMARY KEY, s INT UNIQUE REFERENCES student(student_id));"
    )
    assert sides(sql) == [[("Student", "", "1", "partial"), ("Card", "", "1", "partial")]]


def test_a_table_of_two_foreign_keys_is_many_to_many():
    sql = """
        CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (id INT PRIMARY KEY);
        CREATE TABLE a_b (a_id INT, b_id INT, PRIMARY KEY (a_id, b_id));
        ALTER TABLE ONLY public.a_b ADD CONSTRAINT x FOREIGN KEY (a_id) REFERENCES a (id);
        ALTER TABLE a_b ADD FOREIGN KEY (b_id) REFERENCES b (id);
    """
    assert sides(sql) == [[("A", "", "N", "partial"), ("B", "", "N", "partial")]]


def test_a_link_with_its_own_details_is_an_associative_entity():
    sql = """
        CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (id INT PRIMARY KEY);
        CREATE TABLE a_b (a_id INT REFERENCES a, b_id INT REFERENCES b, grade INT,
                          PRIMARY KEY (a_id, b_id));
    """
    assert parts(sql, "createEntity")[2]["associative"]
    assert [s[1][2:] for s in sides(sql)] == [("N", "total")] * 2


def test_weak_entities_and_multivalued_attributes_are_told_apart():
    columns = "student_id INT REFERENCES student, {0} INT, PRIMARY KEY (student_id, {0})"
    sql = (
        STUDENT
        + f"CREATE TABLE dependent ({columns.format('name')});"
        + f"CREATE TABLE student_phone ({columns.format('phone')});"
    )
    assert [e["weak"] for e in parts(sql, "createEntity")] == [False, True]
    assert parts(sql, "addAttribute")[-1]["kind"] == "multivalued"
    assert len(parts(sql, "assignOwner")) == 1


def test_a_table_that_points_at_itself_gets_roles():
    sql = "CREATE TABLE employee (id INT PRIMARY KEY, manager_id INT REFERENCES employee(id));"
    assert [side[1] for side in sides(sql)[0]] == ["manager", "employee"]


def test_reads_mysql():
    sql = """CREATE TABLE `T` (`Id` int(11) unsigned NOT NULL AUTO_INCREMENT,
             `on` tinyint(1) DEFAULT 1,
             PRIMARY KEY (`id`), KEY `x` (`on`)) ENGINE=InnoDB;"""
    assert [a["dataType"] for a in parts(sql, "addAttribute")] == ["BIGSERIAL", "SMALLINT"]
    assert import_sql(sql)[1] == [
        "DEFAULT and CHECK rules are not part of a design, so they were left out."
    ]


def test_skips_what_is_not_a_table():
    sql = STUDENT + "\nINSERT INTO student VALUES (1);\nCOPY student FROM stdin;\n1\tit's\n\\.\n"
    assert import_sql(sql)[1] == ["Only tables are imported, so 1 other command was skipped."]


def test_mentions_links_to_missing_tables():
    sql = "CREATE TABLE a (id INT PRIMARY KEY, b_id INT REFERENCES b);"
    assert [a["name"] for a in parts(sql, "addAttribute")] == ["ID", "B ID"]
    assert "which is not in this SQL" in import_sql(sql)[1][0]


@pytest.mark.parametrize(
    ("sql", "message"),
    [
        ("CREATE TABLE a (\n id int,, b", "near line 2"),
        ("SELECT 1", "No CREATE TABLE"),
        ("select 'abc", "could not be read"),
        ("", "No CREATE TABLE"),
        ("(" * 5000, "could not be read"),
    ],
)
def test_explains_unreadable_sql(sql, message):
    with pytest.raises(UnreadableSql, match=message):
        import_sql(sql)


def test_api_returns_the_message():
    response = TestClient(app).post("/api/sql/import", json={"sql": "SELECT 1"})
    assert response.status_code == 422
    assert response.json() == {"detail": "No CREATE TABLE command was found in this SQL."}


def test_readable_names():
    names = ["student_id", "STUDENT_ID", "OrderItem", "id", "_"]
    assert [readable(name) for name in names] == [
        "Student ID",
        "Student ID",
        "OrderItem",
        "ID",
        "_",
    ]
