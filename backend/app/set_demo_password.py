"""Asks for a new password for the demo logins, without showing it, and stores it in .env.

python -m app.set_demo_password             (inside backend/, with OrientDB running)
python -m app.set_demo_password --public    for a public demonstration: visitors get a password of their own
python -m app.set_demo_password --visitor   invents a password for the visitors only and writes it to .env
"""

import asyncio
import io
import re
import secrets
import sys
from getpass import getpass
from pathlib import Path

from dotenv import dotenv_values
from pydantic import ValidationError

from app.core.config import ENV_FILE, get_settings
from app.database.client import OrientDB
from app.schemas.users import User, UserUpdate
from app.seed_users import DEMO_USERS
from app.services.users import UserService

NAME = "DEMO_USER_PASSWORD"
VISITOR = "auditor@example.com"
VISITOR_NAME = "VISITOR_PASSWORD"


def problem(password: str) -> str | None:
    """Why this password cannot be used, or None."""
    try:
        UserUpdate(password=password)
    except ValidationError:
        return f"Use 12 to 128 characters. This one has {len(password)}."
    if dotenv_values(stream=io.StringIO(f"{NAME}={password}\n")).get(NAME) != password:
        return "The .env file cannot hold this password. Avoid spaces, quotes and ${ }."
    return None


def store(password: str, file: Path, name: str = NAME) -> None:
    text = file.read_text(encoding="utf-8")
    line = f"{name}={password}"
    text, found = re.subn(rf"^{name}=.*$", lambda _: line, text, flags=re.MULTILINE)
    file.write_text(text if found else f"{text.rstrip()}\n{line}\n", encoding="utf-8")


async def change(db: OrientDB, passwords: dict[str, str]) -> list[str]:
    """Resets the demo logins that exist. Everyone signed in with one of them has to sign in again."""
    service = UserService(db)
    changed = []
    for email, password in passwords.items():
        for user in (await service.search(email, None, 1, 10))[0]:
            if user.email == email:
                system = User(**{**user.model_dump(), "userId": "system", "email": "system"})
                await service.update(user.userId, UserUpdate(password=password), system)
                changed.append(email)
    return changed


async def run(passwords: dict[str, str]) -> list[str]:
    db = OrientDB(get_settings())
    try:
        return await change(db, passwords)
    finally:
        await db.close()


def invented() -> str:
    """Five groups that are easy to read out and type, such as 'tami-roku-...': 66 bits of chance."""

    def syllable() -> str:
        return secrets.choice("bcdfghjkmnpqrstvwxyz") + secrets.choice("aeiou")

    return "-".join(syllable() + syllable() for _ in range(5))


def ask(title: str, not_this: str = "") -> str:
    print(f"\n{title}")
    while True:
        password = getpass("New password: ")
        if reason := problem(password):
            print(reason)
        elif password == not_this:
            print("Visitors must not get your own password. Choose another one.")
        elif getpass("Repeat it:    ") != password:
            print("The two entries differ. Try again.")
        else:
            return password


def main() -> None:
    if "--visitor" in sys.argv[1:]:
        password = invented()
        if asyncio.run(run({VISITOR: password})) != [VISITOR]:
            sys.exit(f"The login {VISITOR} does not exist.")
        store(password, ENV_FILE, VISITOR_NAME)
        print(f"changed  {VISITOR}. The password is in .env, line {VISITOR_NAME}.")
        return
    print("12 characters or more. Nothing appears while you type.")
    emails = [email for _, email, _ in DEMO_USERS]
    if "--public" in sys.argv[1:]:
        own = ask("1 of 2: YOUR password, for admin@example.com and investigator@example.com. Tell nobody.")
        visitor = ask(f"2 of 2: the VISITORS' password, for {VISITOR}. This one you share.", not_this=own)
    else:
        own = visitor = ask("New password for the demo logins")
    for email in asyncio.run(run({email: visitor if email == VISITOR else own for email in emails})):
        print(f"changed  {email}")
    store(own, ENV_FILE)
    print("Done. The new passwords work now.")


if __name__ == "__main__":
    main()
