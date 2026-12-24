import pytest
from dotenv import dotenv_values

from app import set_demo_password as command
from app.schemas.users import Role

NEW = "Invented#Word-2026#"


@pytest.mark.parametrize(
    "password", ["eleven-char", "x" * 129, " starts-with-a-space", "'quoted-password'", "word #comment-word"]
)
def test_refuses_what_cannot_work(password):
    assert command.problem(password)


def test_keeps_the_other_settings(tmp_path):
    file = tmp_path / ".env"
    file.write_text("A=1\nDEMO_USER_PASSWORD=old\nB=2\n", encoding="utf-8")
    command.store(NEW, file)
    assert dotenv_values(file) == {"A": "1", "DEMO_USER_PASSWORD": NEW, "B": "2"}


def test_changes_the_login(running_app, anonymous, make_user, monkeypatch, admin_db):
    user = make_user(Role.AUDITOR)
    other = make_user(Role.AUDITOR)
    monkeypatch.setattr(command, "DEMO_USERS", [("Test Person", user["email"], Role.AUDITOR)])
    monkeypatch.setattr(command, "get_settings", lambda: running_app.state.settings)
    assert command.problem(NEW) is None
    assert command.asyncio.run(command.run(NEW)) == [user["email"]]

    def sign_in(email, password):
        return anonymous.post("/api/v1/auth/login", json={"email": email, "password": password}).status_code

    assert sign_in(user["email"], NEW) == 200
    assert sign_in(user["email"], "correct-horse-battery") == 401
    assert sign_in(other["email"], "correct-horse-battery") == 200
    [entry] = admin_db.command("SELECT FROM AuditEvent WHERE details.userId = :id", {"id": user["userId"]})
    assert NEW not in str(entry)
