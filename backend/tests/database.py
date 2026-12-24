"""Builds throwaway in-memory databases from the same schema scripts as the real one."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "database"), str(ROOT / "database" / "seed")]

import cases  # noqa: E402, F401  (the tests import these from here)
import generate  # noqa: E402, F401
import load  # noqa: E402, F401
import run_script  # noqa: E402


def connect(name: str) -> run_script.OrientClient:
    env = run_script.load_env()
    if name == env["ORIENTDB_DATABASE"]:
        raise SystemExit(f"{name} is the real database, which the tests would delete.")
    return run_script.OrientClient(env["ORIENTDB_URL"], name, "root", env["ORIENTDB_ROOT_PASSWORD"])


def drop_database(client: run_script.OrientClient, name: str) -> None:
    if name in client.databases():
        client.server(f"DROP DATABASE {name}")


def create_database(name: str) -> run_script.OrientClient:
    env = {**run_script.load_env(), "ORIENTDB_DATABASE": name}
    client = connect(name)
    drop_database(client, name)
    for number in ("01", "02", "03", "04", "13"):
        path = next(run_script.SCRIPTS.glob(f"{number}_*.sql"))
        for item in run_script.parse(path.read_text(encoding="utf-8")):
            if item.account or item.expect_error or item.sql.startswith(("SELECT", "EXPLAIN")):
                continue
            sql = re.sub(r"\$\{(\w+)\}", lambda match: env[match.group(1)], item.sql)
            if item.kind == "server":
                client.server(sql.replace(" plocal ", " memory "))
            else:
                client.command(sql)
    return client
