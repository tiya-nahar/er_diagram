import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
SHARED = json.loads((Path(__file__).parent / "shared_design.json").read_text())["design"]


def test_exports_the_design_the_frontend_sends():
    response = client.post("/api/sql/export", json=SHARED)
    assert response.status_code == 200
    assert "CREATE TABLE employee (" in response.json()["sql"]


def test_an_empty_design_is_fine():
    response = client.post("/api/sql/export", json={"name": "Empty"})
    assert response.json() == {"sql": "-- Empty\n-- PostgreSQL\n", "notes": []}


def test_refuses_broken_references():
    missing = {**SHARED, "entities": SHARED["entities"][1:]}
    assert client.post("/api/sql/export", json=missing).status_code == 422


def test_refuses_attributes_nested_in_a_circle():
    parts = [
        {"id": "a", "name": "A", "kind": "composite", "parentId": "b"},
        {"id": "b", "name": "B", "kind": "composite", "parentId": "a"},
    ]
    body = {"name": "X", "entities": [{"id": "e", "name": "E", "attributes": parts}]}
    assert client.post("/api/sql/export", json=body).status_code == 422
