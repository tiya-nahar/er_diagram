"""Every test runs on its own empty database in memory, never on the real one."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import accounts
from app.database import SCHEMA, Table, open_database
from app.main import app


@pytest.fixture
def new_client():
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    ).execution_options(schema_translate_map={SCHEMA: None})  # SQLite has no schemas.
    event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Table.metadata.create_all(engine)

    def test_database():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[open_database] = test_database
    accounts._failures.clear()
    # The session cookie is only sent over https.
    yield lambda: TestClient(app, base_url="https://test")
    app.dependency_overrides.clear()


ASHA = {"name": "Asha", "email": "asha@example.com", "password": "correct horse"}


@pytest.fixture
def client(new_client):
    """A browser where Asha is logged in."""
    client = new_client()
    assert client.post("/api/register", json=ASHA).status_code == 201
    return client
