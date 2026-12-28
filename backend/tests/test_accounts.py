from tests.conftest import ASHA


def test_registering_logs_in(client):
    assert client.get("/api/me").json()["user"]["name"] == "Asha"


def test_a_visitor_has_no_user(new_client):
    assert new_client().get("/api/me").json() == {"user": None}


def test_logs_in_again_from_another_browser_whatever_the_case_of_the_email(client, new_client):
    other = new_client()
    form = {"email": "ASHA@example.com", "password": ASHA["password"]}
    assert other.post("/api/login", json=form).status_code == 200
    assert other.get("/api/me").json()["user"]["email"] == "asha@example.com"


def test_wrong_password_and_unknown_email_look_the_same(client, new_client):
    other = new_client()
    wrong = other.post("/api/login", json={**ASHA, "password": "guess"})
    unknown = other.post("/api/login", json={**ASHA, "email": "nobody@example.com"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_stops_guessing_after_ten_tries(client, new_client):
    other = new_client()
    for _ in range(10):
        other.post("/api/login", json={**ASHA, "password": "guess"})
    assert other.post("/api/login", json=ASHA).status_code == 429


def test_one_account_per_email(client, new_client):
    assert new_client().post("/api/register", json=ASHA).status_code == 409


def test_refuses_short_passwords_and_bad_emails(new_client):
    for change in ({"password": "short"}, {"email": "asha"}, {"name": "  "}):
        assert new_client().post("/api/register", json={**ASHA, **change}).status_code == 422


def test_logging_out_ends_the_session_even_for_a_copied_cookie(client, new_client):
    thief = new_client()
    thief.cookies = client.cookies
    client.post("/api/logout")
    assert client.get("/api/me").json() == {"user": None}
    assert thief.get("/api/me").json() == {"user": None}


def test_the_cookie_is_protected(new_client):
    cookie = new_client().post("/api/register", json=ASHA).headers["set-cookie"].lower()
    assert all(word in cookie for word in ("httponly", "secure", "samesite=lax"))


def test_deleting_the_account_deletes_everything(client, new_client):
    client.put("/api/designs/d", json={"content": {}, "updatedAt": 1})
    assert client.delete("/api/me").status_code == 204
    again = new_client()
    assert again.post("/api/login", json=ASHA).status_code == 401
    assert again.post("/api/register", json=ASHA).status_code == 201
    assert again.get("/api/designs").json() == []
