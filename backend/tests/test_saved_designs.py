from app.settings import get_settings
from tests.conftest import ASHA


def save(client, id="d", updated_at=1, name="Library", replaces=None):
    body = {"content": {"model": {"name": name}}, "updatedAt": updated_at, "replaces": replaces}
    return client.put(f"/api/designs/{id}", json=body)


def test_keeps_a_design(client):
    assert save(client).status_code == 204
    assert client.get("/api/designs").json() == [{"id": "d", "updatedAt": 1}]
    saved = client.get("/api/designs/d").json()
    assert saved == {"content": {"model": {"name": "Library"}}, "updatedAt": 1}


def test_only_the_version_a_browser_knows_is_replaced(client):
    save(client, updated_at=1)
    assert save(client, updated_at=2, name="Phone", replaces=1).status_code == 204
    assert save(client, updated_at=3, name="Laptop", replaces=1).status_code == 412
    # The same save again, because its answer got lost on the way.
    assert save(client, updated_at=2, name="Phone", replaces=1).status_code == 204
    assert client.get("/api/designs/d").json()["content"]["model"]["name"] == "Phone"


def test_nobody_reaches_the_designs_of_others(client, new_client):
    save(client)
    other = new_client()
    assert other.get("/api/designs").status_code == 401
    other.post("/api/register", json={**ASHA, "email": "other@example.com"})
    assert other.get("/api/designs").json() == []
    assert other.get("/api/designs/d").status_code == 404
    other.delete("/api/designs/d")
    save(other, name="Theirs", updated_at=9)
    assert client.get("/api/designs/d").json()["content"]["model"]["name"] == "Library"


def test_deletes(client):
    save(client)
    client.delete("/api/designs/d")
    assert client.get("/api/designs").json() == []


def test_limits_how_much_one_user_keeps(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_designs", 2)
    assert [save(client, id).status_code for id in "abc"] == [204, 204, 409]
    assert save(client, "a", updated_at=2, replaces=1).status_code == 204
    assert save(client, "a", updated_at=3, replaces=2, name="x" * 200_000).status_code == 422
