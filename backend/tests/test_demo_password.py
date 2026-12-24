import secrets

import pytest
from conftest import PASSWORD
from dotenv import dotenv_values

from app import set_demo_password as command
from app.schemas.users import Role

NEW = f"{secrets.token_hex(8)}#{secrets.token_hex(4)}#"  # The # must survive in the .env file.
VISITORS = secrets.token_hex(12)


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
    monkeypatch.setattr(command, "get_settings", lambda: running_app.state.settings)
    assert command.problem(NEW) is None
    assert command.asyncio.run(command.run({user["email"]: NEW})) == [user["email"]]

    def sign_in(email, password):
        return anonymous.post("/api/v1/auth/login", json={"email": email, "password": password}).status_code

    assert sign_in(user["email"], NEW) == 200
    assert sign_in(user["email"], PASSWORD) == 401
    assert sign_in(other["email"], PASSWORD) == 200
    [entry] = admin_db.command("SELECT FROM AuditEvent WHERE details.userId = :id", {"id": user["userId"]})
    assert NEW not in str(entry)


def test_visitors_get_a_password_of_their_own(monkeypatch, tmp_path):
    typed = iter([NEW, NEW, NEW, VISITORS, VISITORS])
    used = {}

    async def run(passwords):
        used.update(passwords)
        return list(passwords)

    file = tmp_path / ".env"
    file.write_text("DEMO_USER_PASSWORD=old\n", encoding="utf-8")
    monkeypatch.setattr(command, "getpass", lambda _: next(typed))
    monkeypatch.setattr(command, "run", run)
    monkeypatch.setattr(command, "ENV_FILE", file)
    monkeypatch.setattr(command.sys, "argv", ["x", "--public"])
    command.main()
    assert used == {
        "admin@example.com": NEW,
        "investigator@example.com": NEW,
        "auditor@example.com": VISITORS,
    }
    assert dotenv_values(file)["DEMO_USER_PASSWORD"] == NEW


def test_invents_a_password_for_visitors_only(monkeypatch, tmp_path, capsys):
    used = {}

    async def run(passwords):
        used.update(passwords)
        return list(passwords)

    file = tmp_path / ".env"
    file.write_text(f"DEMO_USER_PASSWORD={NEW}\n", encoding="utf-8")
    monkeypatch.setattr(command, "run", run)
    monkeypatch.setattr(command, "ENV_FILE", file)
    monkeypatch.setattr(command.sys, "argv", ["x", "--visitor"])
    command.main()
    [(email, password)] = used.items()
    assert email == "auditor@example.com" and command.problem(password) is None
    assert dotenv_values(file) == {"DEMO_USER_PASSWORD": NEW, "VISITOR_PASSWORD": password}
    assert password not in capsys.readouterr().out
    assert command.invented() != password
