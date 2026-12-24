"""Run the SQL files in database/scripts against OrientDB over its REST API.

    python database/run_script.py 01 02 03          run scripts by number
    python database/run_script.py --all             run every script in order
    python database/run_script.py --reset --all     drop the database first, then rebuild it
    python database/run_script.py 11 --save         also write the output to database/evidence/

Standard library only. The .sql files are plain OrientDB SQL; comments starting with
"-- @" tell this runner how to treat the next statement:

    -- @title <text>      heading shown in the output
    -- @server            run as a server command (CREATE DATABASE), not inside the database
    -- @as <account>      run as gs_app, gs_reader or gs_demo instead of root (permission checks)
    -- @expect-error      the statement must be rejected (constraint demonstrations)
    -- @expect-rows <n>   the statement must return exactly n rows
    -- @batch / -- @end   send everything in between as one script (BEGIN ... COMMIT)

${NAME} in a statement is replaced by NAME from .env, so passwords never live in the files.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPTS = ROOT / "scripts"
PASSWORDS = {"gs_app": "ORIENTDB_APP_PASSWORD", "gs_reader": "ORIENTDB_READER_PASSWORD",
             "gs_demo": "ORIENTDB_READER_PASSWORD"}  # gs_demo exists only while script 13 runs
EVIDENCE = ROOT / "evidence"


def load_env() -> dict[str, str]:
    path = ROOT.parent / ".env"
    if not path.exists():
        sys.exit(".env not found. Run database/install-orientdb.ps1 first.")
    env = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip()
    # Real environment variables win, e.g. ORIENTDB_DATABASE for a second database.
    return {key: os.environ.get(key, value) for key, value in env.items()}


class OrientError(Exception):
    pass


class OrientClient:
    def __init__(self, url: str, database: str, user: str, password: str):
        self.url, self.database = url.rstrip("/"), database
        token = base64.b64encode(f"{user}:{password}".encode()).decode()
        self.headers = {"Authorization": f"Basic {token}", "Content-Type": "application/json"}

    def _send(self, method: str, path: str, body: dict | None = None) -> dict:
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.url + path, data, self.headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                raw = response.read()
        except urllib.error.HTTPError as error:
            text = error.read().decode("utf-8", "replace")
            try:
                text = json.loads(text)["errors"][0]["content"]
            except (ValueError, KeyError, IndexError):
                pass
            raise OrientError(f"HTTP {error.code}: {text}") from None
        return json.loads(raw) if raw.strip() else {}

    def databases(self) -> list[str]:
        return self._send("GET", "/listDatabases")["databases"]

    def server(self, sql: str) -> list[dict]:
        return self._send("POST", "/servercommand", {"command": sql}).get("result", [])

    def command(self, sql: str, params: dict | None = None) -> list[dict]:
        # The REST API truncates to 20 rows by default; -1 removes that limit.
        path = f"/command/{urllib.parse.quote(self.database)}/sql/-/-1"
        return self._send("POST", path, {"command": sql, "parameters": params or {}}).get("result", [])

    def script(self, sql: str) -> list[dict]:
        operation = {"type": "script", "language": "sql", "script": sql}
        body = {"transaction": False, "operations": [operation]}
        return self._send("POST", f"/batch/{urllib.parse.quote(self.database)}", body).get("result", [])


@dataclass
class Statement:
    sql: str
    title: str = ""
    kind: str = "command"  # command | server | batch
    expect_error: bool = False
    expect_rows: int | None = None
    account: str | None = None


def split_statements(text: str) -> list[str]:
    """Split on semicolons that are outside quotes."""
    parts, current, quote, previous = [], [], None, ""
    for char in text:
        if quote:
            if char == quote and previous != "\\":
                quote = None
        elif char in "'\"`":
            quote = char
        elif char == ";":
            parts.append("".join(current).strip())
            current, previous = [], ""
            continue
        current.append(char)
        previous = char
    parts.append("".join(current).strip())
    return [part for part in parts if part]


def parse(text: str) -> list[Statement]:
    statements: list[Statement] = []
    options: dict = {}
    buffer: list[str] = []
    in_batch = False

    for line in text.splitlines():
        stripped = line.strip()
        if not stripped.startswith("--"):
            buffer.append(line)
            if not in_batch and stripped.endswith(";"):
                for sql in split_statements("\n".join(buffer)):
                    statements.append(Statement(sql, **options))
                    options = {}
                buffer = []
            continue
        match = re.match(r"--\s*@([\w-]+)\s*(.*)", stripped)
        if not match:
            continue
        name, value = match.groups()
        if name == "title":
            options["title"] = value
        elif name == "server":
            options["kind"] = "server"
        elif name == "as":
            options["account"] = value
        elif name == "expect-error":
            options["expect_error"] = True
        elif name == "expect-rows":
            options["expect_rows"] = int(value)
        elif name == "batch":
            in_batch = True
        elif name == "end":
            statements.append(Statement("\n".join(buffer).strip(), kind="batch", **options))
            buffer, options, in_batch = [], {}, False
        else:
            raise ValueError(f"Unknown directive: {stripped}")
    if "".join(buffer).strip():
        raise ValueError("Script ends with an unterminated statement")
    return statements


def format_rows(rows: list, limit: int = 12) -> list[str]:
    lines = []
    for row in rows[:limit]:
        if isinstance(row, dict):
            row = {k: v for k, v in row.items() if k not in ("@type", "@version", "@fieldTypes", "password")
                   and not k.startswith(("out_", "in_"))}
            if "executionPlanAsString" in row:
                lines += ["     " + part for part in row["executionPlanAsString"].splitlines()]
                continue
        lines.append("     " + json.dumps(row, ensure_ascii=False)[:400])
    if len(rows) > limit:
        lines.append(f"     ... {len(rows) - limit} more")
    return lines


def run_file(client: OrientClient, path: Path, env: dict[str, str], save: bool) -> int:
    failures, output = 0, []

    def emit(line: str = "") -> None:
        print(line)
        output.append(line)

    emit(f"===== {path.name}")
    for number, item in enumerate(parse(path.read_text(encoding="utf-8")), 1):
        sql = re.sub(r"\$\{(\w+)\}", lambda m: env[m.group(1)], item.sql)
        sender = client if item.account is None else OrientClient(
            client.url, client.database, item.account, env[PASSWORDS[item.account]])
        run = {"command": sender.command, "server": sender.server, "batch": sender.script}[item.kind]
        started, rows, error = time.perf_counter(), [], None
        try:
            rows = run(sql)
        except OrientError as exc:
            error = str(exc)
        elapsed = (time.perf_counter() - started) * 1000

        problem = None
        if item.expect_error and error is None:
            problem = "expected the database to reject this, but it was accepted"
        elif error and not item.expect_error:
            problem = error
        elif item.expect_rows is not None and len(rows) != item.expect_rows:
            problem = f"expected {item.expect_rows} rows, got {len(rows)}"
        failures += problem is not None

        emit()
        if item.title:
            emit(f"## {item.title}")
        emit(f"[{number}] {f'(as {item.account}) ' if item.account else ''}{item.sql}")
        if problem:
            emit(f"  -> FAILED: {problem}")
        elif error:
            emit(f"  -> OK, rejected as expected: {error.splitlines()[0][:300]}")
        else:
            emit(f"  -> OK, {len(rows)} row(s), {elapsed:.1f} ms")
        if not error:
            for line in format_rows(rows):
                emit(line)

    emit()
    emit(f"===== {path.name}: {'PASSED' if not failures else f'{failures} FAILED'}")
    if save:
        EVIDENCE.mkdir(exist_ok=True)
        (EVIDENCE / f"{path.stem}.txt").write_text("\n".join(output) + "\n", encoding="utf-8")
    return failures


def main() -> None:
    parser = argparse.ArgumentParser(description="Run GraphSentinel OrientDB scripts")
    parser.add_argument("numbers", nargs="*", help="script numbers, e.g. 01 02 11")
    parser.add_argument("--all", action="store_true", help="run every script in order")
    parser.add_argument("--reset", action="store_true", help="DROP the database before running")
    parser.add_argument("--save", action="store_true", help="write output to database/evidence")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    env = load_env()
    client = OrientClient(env["ORIENTDB_URL"], env["ORIENTDB_DATABASE"], "root", env["ORIENTDB_ROOT_PASSWORD"])
    files = sorted(SCRIPTS.glob("*.sql"))
    if not args.all:
        files = [f for f in files if f.name[:2] in {n.zfill(2) for n in args.numbers}]
    if not files:
        parser.error("nothing to run: give script numbers or --all")

    if args.reset and client.database in client.databases():
        client.server(f"DROP DATABASE {client.database}")
        print(f"Dropped database {client.database}")
    failures = sum(run_file(client, path, env, args.save) for path in files)
    print(f"\n{len(files)} script(s), {failures} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
