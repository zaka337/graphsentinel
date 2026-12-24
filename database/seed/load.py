"""Load the synthetic dataset into OrientDB.

    python database/seed/load.py             into a database that has no seeded data yet
    python database/seed/load.py --replace   DELETES all graph data and risk assessments first

--replace also removes alerts and investigations. Logins, sessions, risk rules and the audit log stay.
The DEMO records of scripts 05 to 07 are created again afterwards.
"""

from __future__ import annotations

import argparse
import contextlib
import io
import json
import sys
import time
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]

import run_script  # noqa: E402
from generate import SEED, Dataset, generate  # noqa: E402

BATCH = 500
KEYS = {"Customer": "customerId", "Account": "accountId", "Transaction": "transactionId",
        "Merchant": "merchantId", "Device": "deviceId", "IPAddress": "ipId"}


def run_batches(client: run_script.OrientClient, statements: list[str]) -> None:
    """Each batch is one transaction. The text holds only generated data, encoded as JSON."""
    path = f"/command/{client.database}/script/-/-1"
    for start in range(0, len(statements), BATCH):
        script = "BEGIN;\n" + "\n".join(statements[start:start + BATCH]) + "\nCOMMIT;"
        client._send("POST", path, {"command": script})


def load(client: run_script.OrientClient, dataset: Dataset) -> None:
    rids: dict[str, str] = {}
    for name, rows in dataset.vertices.items():
        run_batches(client, [f"INSERT INTO {name} CONTENT {json.dumps(row)};" for row in rows])
        key = KEYS[name]
        rids.update({row["key"]: row["rid"] for row in client.command(f"SELECT {key} AS key, @rid AS rid FROM {name}")})
    run_batches(client, [f"CREATE EDGE {name} FROM {rids[start]} TO {rids[end]} CONTENT {json.dumps(properties)};"
                         for name, start, end, properties in dataset.edges])


def clear(client: run_script.OrientClient) -> None:
    for name in ("Relationship", "GraphEntity"):
        client.command(f"TRUNCATE CLASS {name} POLYMORPHIC UNSAFE")
    client.command("TRUNCATE CLASS RiskAssessment UNSAFE")


def restore_demo(client: run_script.OrientClient, env: dict[str, str]) -> None:
    for number in ("05", "06", "07"):
        path = next(run_script.SCRIPTS.glob(f"{number}_*.sql"))
        with contextlib.redirect_stdout(io.StringIO()):
            if run_script.run_file(client, path, env, save=False):
                raise SystemExit(f"{path.name} failed; run it on its own to see why")


def main() -> None:
    parser = argparse.ArgumentParser(description="Load the synthetic dataset")
    parser.add_argument("--replace", action="store_true", help="DELETE all graph data first")
    args = parser.parse_args()
    env = run_script.load_env()
    client = run_script.OrientClient(env["ORIENTDB_URL"], env["ORIENTDB_DATABASE"], "root",
                                     env["ORIENTDB_ROOT_PASSWORD"])
    present = client.command("SELECT count(*) AS n FROM Customer WHERE customerId LIKE 'C-%'")[0]["n"]
    if present and not args.replace:
        raise SystemExit(f"{present} seeded customers already exist. Use --replace to delete and reload.")

    started = time.perf_counter()
    dataset = generate()
    if args.replace:
        clear(client)
        restore_demo(client, env)
    load(client, dataset)
    counts = dataset.counts()
    print(f"seed {SEED}, fingerprint {dataset.fingerprint()[:16]}")
    print(f"loaded {sum(counts['vertices'].values())} vertices and {sum(counts['edges'].values())} edges "
          f"in {time.perf_counter() - started:.1f} s")


if __name__ == "__main__":
    main()
