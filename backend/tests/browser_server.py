"""The backend for the browser tests: the full dataset in a temporary in-memory database.
Playwright starts it (see frontend/playwright.config.ts) and calls it with --drop at the end."""

import asyncio
import json
import os
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parents[1])]

import uvicorn  # noqa: E402
from database import cases, connect, create_database, drop_database, generate, load, run_script  # noqa: E402

NAME = "graphsentinel_browser_test"
PORT = 8010
# Invented by playwright.config.ts for each run. Opens nothing but the temporary database.
PASSWORD = os.environ.get("E2E_LOGIN", "")


async def prepare(settings) -> None:
    from pydantic import SecretStr

    from app.database.client import OrientDB
    from app.engines.risk.engine import RiskEngine
    from app.schemas.users import UserCreate
    from app.seed_users import DEMO_USERS
    from app.services.users import UserService

    db = OrientDB(settings)
    await RiskEngine(db).run("system")
    for name, email, role in DEMO_USERS:
        await UserService(db).create(
            UserCreate(fullName=name, email=email, role=role, password=SecretStr(PASSWORD)), actor="system"
        )
    await db.close()


def main() -> None:
    if "--drop" in sys.argv:
        drop_database(connect(NAME), NAME)
        return
    from app.core.config import Settings
    from app.main import create_app

    client = create_database(NAME)
    load.load(client, generate.generate())
    settings = Settings(orientdb_database=NAME)
    asyncio.run(prepare(settings))
    env = {**run_script.load_env(), "ORIENTDB_DATABASE": NAME}
    run_script.load_env = lambda: env
    cases.main()
    import benchmark

    benchmark.store(env, json.loads(benchmark.OUTPUT.read_text(encoding="utf-8")))
    uvicorn.run(create_app(settings), port=PORT, log_level="warning", timeout_keep_alive=75)


if __name__ == "__main__":
    main()
