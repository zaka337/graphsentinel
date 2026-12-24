from datetime import UTC, datetime, timedelta

import jwt
import pytest
from conftest import PASSWORD

from app.api.deps import SESSION_COOKIE
from app.schemas.users import Role

LOGIN, ME = "/api/v1/auth/login", "/api/v1/auth/me"


def test_login_sets_a_protected_cookie_and_is_audited(anonymous, make_user, events):
    user = make_user()
    response = anonymous.post(LOGIN, json={"email": user["email"].upper(), "password": PASSWORD})
    assert response.status_code == 200
    assert response.json()["email"] == user["email"]
    assert "passwordHash" not in response.text
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    me = anonymous.get(ME)
    assert me.status_code == 200 and me.json()["lastLogin"].endswith("Z")
    assert len(events("LOGIN_SUCCEEDED", user["email"])) == 1


def test_wrong_password_and_unknown_email_look_the_same(anonymous, make_user, events):
    user = make_user()
    wrong = anonymous.post(LOGIN, json={"email": user["email"], "password": "not-the-password"})
    unknown = anonymous.post(LOGIN, json={"email": "nobody@example.com", "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    assert len(events("LOGIN_FAILED", user["email"])) == 1


def test_inactive_user_cannot_sign_in(anonymous, make_user):
    user = make_user(active=False)
    assert anonymous.post(LOGIN, json={"email": user["email"], "password": PASSWORD}).status_code == 401


def test_login_is_rate_limited(anonymous, make_user, events):
    user = make_user()
    codes = [anonymous.post(LOGIN, json={"email": user["email"], "password": "wrong"}).status_code for _ in range(5)]
    blocked = anonymous.post(LOGIN, json={"email": user["email"], "password": PASSWORD})
    assert codes == [401] * 5
    assert blocked.status_code == 429 and int(blocked.headers["retry-after"]) > 0
    assert len(events("LOGIN_BLOCKED", user["email"])) == 1
    # Another account from the same address is unaffected.
    other = make_user()
    assert anonymous.post(LOGIN, json={"email": other["email"], "password": PASSWORD}).status_code == 200


def test_logout_revokes_the_token_itself(sign_in, new_client):
    client, _ = sign_in(Role.AUDITOR)
    token = client.cookies[SESSION_COOKIE]
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get(ME).status_code == 401
    replay = new_client(token)
    assert replay.get(ME).status_code == 401


def test_expired_session_is_refused(sign_in, admin_db):
    client, user = sign_in(Role.AUDITOR)
    admin_db.command(
        "UPDATE UserSession SET expiresAt = '2020-01-01 00:00:00' WHERE user.userId = :id",
        {"id": user["userId"]},
    )
    assert client.get(ME).status_code == 401


@pytest.mark.parametrize("problem", ["other key", "expired", "no signature", "garbage"])
def test_bad_tokens_are_refused(running_app, new_client, sign_in, problem):
    client, _ = sign_in(Role.ADMINISTRATOR)
    key = running_app.state.settings.jwt_secret.get_secret_value()
    sid = jwt.decode(client.cookies[SESSION_COOKIE], key, ["HS256"])["sid"]
    later = datetime.now(UTC) + timedelta(hours=1)
    token = {
        "other key": jwt.encode({"sid": sid, "exp": later}, "x" * 48, "HS256"),
        "expired": jwt.encode({"sid": sid, "exp": later - timedelta(hours=2)}, key, "HS256"),
        "no signature": jwt.encode({"sid": sid, "exp": later}, None, "none"),
        "garbage": "abc",
    }[problem]
    forged = new_client(token)
    assert forged.get(ME).status_code == 401


def test_password_change_ends_all_sessions(sign_in, new_client, anonymous):
    client, user = sign_in(Role.INVESTIGATOR)
    second = new_client()
    second.post(LOGIN, json={"email": user["email"], "password": PASSWORD})
    new = "another-long-password"
    url = "/api/v1/auth/password"
    assert client.post(url, json={"currentPassword": "wrong", "newPassword": new}).status_code == 422
    assert client.post(url, json={"currentPassword": PASSWORD, "newPassword": new}).status_code == 204
    assert second.get(ME).status_code == 401
    assert anonymous.post(LOGIN, json={"email": user["email"], "password": PASSWORD}).status_code == 401
    assert anonymous.post(LOGIN, json={"email": user["email"], "password": new}).status_code == 200


def test_rejected_input_is_not_echoed(anonymous):
    response = anonymous.post(LOGIN, json={"email": "not-an-email", "password": "my-secret-value"})
    assert response.status_code == 422
    assert response.json()["error"]["fields"][0]["field"] == "email"
    assert "my-secret-value" not in response.text and "not-an-email" not in response.text


def test_a_sign_in_removes_expired_sessions(sign_in, admin_db):
    _, user = sign_in(Role.AUDITOR)
    count = "SELECT count(*) AS n FROM UserSession WHERE user.userId = :id"
    admin_db.command(
        "UPDATE UserSession SET expiresAt = '2020-01-01 00:00:00' WHERE user.userId = :id", {"id": user["userId"]}
    )
    sign_in(Role.AUDITOR)
    assert admin_db.command(count, {"id": user["userId"]})[0]["n"] == 0
