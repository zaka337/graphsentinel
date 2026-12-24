import uuid

import pytest
from conftest import PASSWORD

from app.schemas.users import Role

USERS, AUDIT = "/api/v1/users", "/api/v1/audit-events"


def new_user(**changes) -> dict:
    email = f"{uuid.uuid4().hex[:12]}@example.com"
    return {"fullName": "New Person", "email": email, "role": "AUDITOR", "password": PASSWORD, **changes}


@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", USERS), ("POST", USERS), ("GET", f"{USERS}/x"), ("PATCH", f"{USERS}/x"), ("GET", AUDIT)],
)
def test_every_protected_route_needs_a_login(anonymous, method, path):
    assert anonymous.request(method, path, json=new_user()).status_code == 401


@pytest.mark.parametrize(
    ("role", "users_status", "audit_status"),
    [(Role.ADMINISTRATOR, 200, 200), (Role.INVESTIGATOR, 403, 403), (Role.AUDITOR, 403, 200)],
)
def test_role_matrix(sign_in, role, users_status, audit_status):
    client, user = sign_in(role)
    assert client.get(USERS).status_code == users_status
    assert client.get(AUDIT).status_code == audit_status
    if role != Role.ADMINISTRATOR:
        assert client.post(USERS, json=new_user()).status_code == 403
        promote = client.patch(f"{USERS}/{user['userId']}", json={"role": "ADMINISTRATOR"})
        assert promote.status_code == 403


def test_create_user_then_sign_in(sign_in, anonymous, events):
    admin, me = sign_in(Role.ADMINISTRATOR)
    data = new_user()
    created = admin.post(USERS, json=data)
    assert created.status_code == 201 and created.json()["role"] == "AUDITOR"
    login = anonymous.post("/api/v1/auth/login", json={"email": data["email"], "password": PASSWORD})
    assert login.status_code == 200
    details = events("USER_CREATED", me["email"])[0]["details"]
    assert details["email"] == data["email"] and PASSWORD not in str(details)


def test_duplicate_email_changes_nothing(sign_in, events, admin_db):
    admin, me = sign_in(Role.ADMINISTRATOR)
    data = new_user()
    admin.post(USERS, json=data)
    again = admin.post(USERS, json={**data, "email": data["email"].upper()})
    assert again.status_code == 409
    rows = admin_db.command("SELECT FROM ApplicationUser WHERE email = :email", {"email": data["email"]})
    assert len(rows) == 1
    # The audit event of the failed attempt was rolled back with it.
    assert len(events("USER_CREATED", me["email"])) == 1


@pytest.mark.parametrize(
    "bad", [{"password": "short"}, {"role": "ROOT"}, {"email": "x"}, {"fullName": " "}, {"isActive": False}]
)
def test_invalid_users_are_refused(sign_in, bad):
    admin, _ = sign_in(Role.ADMINISTRATOR)
    assert admin.post(USERS, json=new_user(**bad)).status_code == 422


def test_deactivation_ends_the_session_for_good(sign_in, events):
    admin, me = sign_in(Role.ADMINISTRATOR)
    client, user = sign_in(Role.INVESTIGATOR)
    path = f"{USERS}/{user['userId']}"
    assert admin.patch(path, json={"isActive": False}).json()["isActive"] is False
    assert client.get("/api/v1/auth/me").status_code == 401
    admin.patch(path, json={"isActive": True})
    assert client.get("/api/v1/auth/me").status_code == 401
    # Two events of the same second come back in any order.
    changes = [event["details"]["changes"]["isActive"] for event in events("USER_UPDATED", me["email"])]
    assert {"from": True, "to": False} in changes and {"from": False, "to": True} in changes


def test_role_change_applies_to_the_open_session(sign_in):
    admin, _ = sign_in(Role.ADMINISTRATOR)
    client, user = sign_in(Role.INVESTIGATOR)
    assert client.get(AUDIT).status_code == 403
    admin.patch(f"{USERS}/{user['userId']}", json={"role": "AUDITOR"})
    assert client.get(AUDIT).status_code == 200


def test_admin_cannot_lock_themselves_out(sign_in):
    admin, me = sign_in(Role.ADMINISTRATOR)
    path = f"{USERS}/{me['userId']}"
    assert admin.patch(path, json={"isActive": False}).status_code == 409
    assert admin.patch(path, json={"role": "AUDITOR"}).status_code == 409
    assert admin.patch(path, json={"fullName": "Renamed Admin"}).json()["fullName"] == "Renamed Admin"


def test_unknown_user_and_empty_update(sign_in):
    admin, me = sign_in(Role.ADMINISTRATOR)
    assert admin.get(f"{USERS}/missing").status_code == 404
    assert admin.patch(f"{USERS}/missing", json={"isActive": False}).status_code == 404
    assert admin.patch(f"{USERS}/{me['userId']}", json={}).status_code == 422


def test_search_and_paging(sign_in):
    admin, _ = sign_in(Role.ADMINISTRATOR)
    tag = uuid.uuid4().hex[:8]
    for number in range(3):
        admin.post(USERS, json=new_user(fullName=f"Paged {tag} {number}"))
    pages = [admin.get(USERS, params={"search": tag.upper(), "pageSize": 2, "page": page}).json() for page in (1, 2)]
    names = [user["fullName"] for page in pages for user in page["items"]]
    assert names == [f"Paged {tag} {number}" for number in range(3)]
    assert pages[0]["total"] == 3
    assert admin.get(USERS, params={"search": "' OR '1' = '1"}).json()["total"] == 0
    assert admin.get(USERS, params={"pageSize": 1000}).status_code == 422


def test_audit_filters(sign_in):
    auditor, user = sign_in(Role.AUDITOR)
    found = auditor.get(AUDIT, params={"eventType": "LOGIN_SUCCEEDED", "actor": user["email"]}).json()
    assert found["total"] == 1 and found["items"][0]["details"]["address"] == "testclient"
    past = auditor.get(AUDIT, params={"actor": user["email"], "until": "2020-01-01T00:00:00Z"}).json()
    assert past["total"] == 0
