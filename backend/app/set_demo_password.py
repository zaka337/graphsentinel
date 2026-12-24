"""Asks for a new password for the demo logins, without showing it, and stores it in .env.

python -m app.set_demo_password      (inside backend/, with OrientDB running)
"""

import asyncio
import io
import re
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


def problem(password: str) -> str | None:
    """Why this password cannot be used, or None."""
    try:
        UserUpdate(password=password)
    except ValidationError:
        return f"Use 12 to 128 characters. This one has {len(password)}."
    if dotenv_values(stream=io.StringIO(f"{NAME}={password}\n")).get(NAME) != password:
        return "The .env file cannot hold this password. Avoid spaces, quotes and ${ }."
    return None


def store(password: str, file: Path) -> None:
    text = file.read_text(encoding="utf-8")
    line = f"{NAME}={password}"
    text, found = re.subn(rf"^{NAME}=.*$", lambda _: line, text, flags=re.MULTILINE)
    file.write_text(text if found else f"{text.rstrip()}\n{line}\n", encoding="utf-8")


async def change(db: OrientDB, password: str) -> list[str]:
    """Resets the demo logins that exist. Everyone signed in with one of them has to sign in again."""
    service = UserService(db)
    changed = []
    for _, email, _ in DEMO_USERS:
        for user in (await service.search(email, None, 1, 10))[0]:
            if user.email == email:
                system = User(**{**user.model_dump(), "userId": "system", "email": "system"})
                await service.update(user.userId, UserUpdate(password=password), system)
                changed.append(email)
    return changed


async def run(password: str) -> list[str]:
    db = OrientDB(get_settings())
    try:
        return await change(db, password)
    finally:
        await db.close()


def main() -> None:
    print("New password for the demo logins (12 characters or more). Nothing appears while you type.")
    while True:
        password = getpass("New password: ")
        if reason := problem(password):
            print(reason)
        elif getpass("Repeat it:    ") != password:
            print("The two entries differ. Try again.")
        else:
            break
    for email in asyncio.run(run(password)):
        print(f"changed  {email}")
    store(password, ENV_FILE)
    print("Done. Sign in at http://localhost:3000 with the new password.")


if __name__ == "__main__":
    main()
