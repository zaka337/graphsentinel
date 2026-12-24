"""Creates one demo login per role. Safe to run again: existing users are left alone.

python -m app.seed_users      (inside backend/, with DEMO_USER_PASSWORD set in .env)
"""

import asyncio

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import ENV_FILE, get_settings
from app.core.errors import Conflict
from app.database.client import OrientDB
from app.schemas.users import Role, UserCreate
from app.services.users import UserService


class SeedSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")
    demo_user_password: SecretStr


DEMO_USERS = [
    ("Amina Admin", "admin@example.com", Role.ADMINISTRATOR),
    ("Ivo Investigator", "investigator@example.com", Role.INVESTIGATOR),
    ("Aya Auditor", "auditor@example.com", Role.AUDITOR),
]


async def main() -> None:
    password = SeedSettings().demo_user_password
    db = OrientDB(get_settings())
    try:
        for name, email, role in DEMO_USERS:
            try:
                await UserService(db).create(
                    UserCreate(fullName=name, email=email, role=role, password=password), actor="system"
                )
                print(f"created  {email}  {role}")
            except Conflict:
                print(f"exists   {email}")
    finally:
        await db.close()


if __name__ == "__main__":
    asyncio.run(main())
