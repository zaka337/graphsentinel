"""The settings of start-public.ps1: strangers share one login, and a proxy stands in front."""

import uuid

import pytest

from app.schemas.users import Role

LOGIN = "/api/v1/auth/login"
PASSWORD = "correct-horse-battery"


@pytest.fixture
def visitor(running_app, make_user, monkeypatch):
    user = make_user(Role.AUDITOR)
    for settings in (running_app.state.settings, running_app.state.auth.settings):
        monkeypatch.setattr(settings, "visitor_email", user["email"])
        monkeypatch.setattr(settings, "client_address_header", "CF-Connecting-IP")
    return user


def sign_in(client, email, password, address):
    return client.post(LOGIN, json={"email": email, "password": password}, headers={"CF-Connecting-IP": address})


def test_one_visitor_cannot_block_another(anonymous, visitor):
    guesses = [sign_in(anonymous, f"{i}@example.com", "wrong-password", "203.0.113.7").status_code for i in range(31)]
    assert guesses == [401] * 30 + [429]
    assert sign_in(anonymous, visitor["email"], PASSWORD, "198.51.100.9").status_code == 200


def test_the_log_keeps_no_personal_address(anonymous, visitor, admin_db):
    stranger = f"{uuid.uuid4().hex}@example.com"
    sign_in(anonymous, stranger, "wrong-password", "203.0.113.8")
    assert admin_db.command("SELECT FROM AuditEvent WHERE actor = :email", {"email": stranger}) == []
    sign_in(anonymous, visitor["email"], PASSWORD, "2001:db8:1:2::9")
    [entry] = admin_db.command("SELECT FROM AuditEvent WHERE actor = :email", {"email": visitor["email"]})
    assert entry["details"]["address"] == "2001:db8::/32"


def test_a_visitor_cannot_change_the_shared_password(anonymous, visitor):
    sign_in(anonymous, visitor["email"], PASSWORD, "203.0.113.9")
    change = {"currentPassword": PASSWORD, "newPassword": "something-else-entirely"}
    assert anonymous.post("/api/v1/auth/password", json=change).status_code == 403
    assert sign_in(anonymous, visitor["email"], PASSWORD, "203.0.113.9").status_code == 200


def test_visitors_do_not_see_addresses_recorded_earlier(anonymous, visitor, admin_db):
    stranger = f"{uuid.uuid4().hex}@example.org"
    admin_db.command(
        """INSERT INTO AuditEvent SET eventId = :id, eventType = 'LOGIN_FAILED', actor = :actor,
            occurredAt = sysdate(), details = {}""",
        {"id": str(uuid.uuid4()), "actor": stranger},
    )
    sign_in(anonymous, visitor["email"], PASSWORD, "203.0.113.10")
    listed = anonymous.get("/api/v1/audit-events", params={"size": 100})
    report = anonymous.get("/api/v1/audit-events/report")
    for answer in (listed, report):
        assert answer.status_code == 200
        assert stranger not in answer.text and "unknown account" in answer.text
        assert visitor["email"] in answer.text
    assert anonymous.get("/api/v1/audit-events", params={"actor": stranger}).json()["total"] == 0
