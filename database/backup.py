"""Back up, restore and compare OrientDB databases.

    python database/backup.py create                     full backup to database/backups/  (server stopped)
    python database/backup.py restore FILE NEW_NAME      restore into a new database       (server stopped)
    python database/backup.py compare NAME OTHER         are two databases identical?      (server running)
    python database/backup.py export                     JSON export to database/backups/  (server running)

'create' and 'restore' use BACKUP DATABASE and RESTORE DATABASE of the OrientDB console. In the free
edition these need direct access to the files, so the server must not be running. A backup holds everything:
records with their ids, indexes, accounts and rights. 'restore' never overwrites an existing database.
Backups contain password hashes. They stay out of version control; keep them private.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime
from pathlib import Path

from run_script import ROOT, OrientClient, OrientError, load_env

HOME = ROOT / "runtime" / "orientdb-community-3.2.58"
BACKUPS = ROOT / "backups"
# Paths relative to bin: the console cannot handle spaces, and reads a backslash as an escape.
DATABASES_FROM_BIN, BACKUPS_FROM_BIN = "../databases", "../../../backups"


def server_runs(url: str) -> bool:
    try:
        urllib.request.urlopen(url, timeout=3)
    except urllib.error.HTTPError:
        return True
    except OSError:
        return False
    return True


def console(env: dict[str, str], *commands: str) -> None:
    """Commands go through standard input, so that no password appears in the process list."""
    done = subprocess.run(
        ["java", "-Xmx1G", "-Djna.nosys=true", "-Dstorage.diskCache.bufferSize=512", "-Dfile.encoding=UTF8",
         "-DORIENTDB_HOME=..", "-cp", "../lib/*;../plugins/*" if sys.platform == "win32" else "../lib/*:../plugins/*",
         "com.orientechnologies.orient.console.OConsoleDatabaseApp"],
        input="\n".join([*commands, "exit", ""]), capture_output=True, text=True, encoding="utf-8",
        errors="replace", cwd=HOME / "bin", timeout=900)
    # The console ends with code 0 and may even say "restored" when a command has failed.
    problems = [line for line in done.stdout.splitlines() if line.startswith(("!", "->"))]
    if problems or done.returncode:
        text = "\n".join(problems) or done.stderr[-800:]
        for name, value in env.items():
            if "PASSWORD" in name:
                text = text.replace(value, "***")
        raise SystemExit(f"The console reported a problem:\n{text}")


def create(env: dict[str, str]) -> None:
    name = env["ORIENTDB_DATABASE"]
    target = BACKUPS / f"{name}-{datetime.now():%Y%m%d-%H%M%S}.zip"
    BACKUPS.mkdir(exist_ok=True)
    started = time.perf_counter()
    console(env, f"connect plocal:{DATABASES_FROM_BIN}/{name} admin {env['ORIENTDB_ADMIN_PASSWORD']}",
            f"backup database {BACKUPS_FROM_BIN}/{target.name}")
    with zipfile.ZipFile(target) as archive:
        if damaged := archive.testzip():
            raise SystemExit(f"The backup is damaged: {damaged}")
        files = len(archive.namelist())
    print(f"{target.relative_to(ROOT.parent)}: {files} files, {target.stat().st_size / 1e6:.1f} MB, "
          f"{time.perf_counter() - started:.1f} s")


def restore(env: dict[str, str], file: Path, name: str) -> None:
    if not re.fullmatch(r"[A-Za-z]\w{0,60}", name):
        raise SystemExit("Use letters, digits and underscores for the name of the new database.")
    if (HOME / "databases" / name).exists():
        raise SystemExit(f"{name} already exists. Restore under another name; nothing was changed.")
    if not zipfile.is_zipfile(file):
        raise SystemExit(f"{file} is not a backup made by 'create'.")
    started = time.perf_counter()
    copy = None
    if file.resolve().parent != BACKUPS or " " in file.name:
        copy = BACKUPS / f"restore-{datetime.now():%Y%m%d%H%M%S}.zip"
        shutil.copyfile(file, copy)
    try:
        console(env, f"create database plocal:{DATABASES_FROM_BIN}/{name} admin {env['ORIENTDB_ADMIN_PASSWORD']} plocal graph",
                f"restore database {BACKUPS_FROM_BIN}/{(copy or file).name}")
    finally:
        if copy:
            copy.unlink()
    print(f"Restored as {name} in {time.perf_counter() - started:.1f} s. Start the server, then compare.")


def content(client: OrientClient) -> dict[str, tuple[int, str]]:
    """What a database holds: number and SHA-256 of all records per class, schema, indexes and rights."""
    def digest(rows: list[dict]) -> tuple[int, str]:
        lines = sorted(json.dumps(row, sort_keys=True, ensure_ascii=False) for row in rows)
        return len(lines), hashlib.sha256("\n".join(lines).encode()).hexdigest()

    classes = client.command("SELECT expand(classes) FROM metadata:schema")
    found = {}
    for item in classes:
        name = item["name"]
        if not item["abstract"]:
            # Record ids and versions are part of each row, so the comparison covers them too.
            found[name] = digest([row for row in client.command(f"SELECT FROM `{name}`") if row["@class"] == name])
    found["(properties)"] = digest([{"class": item["name"], **field} for item in classes for field in item["properties"]])
    indexes = client.command("SELECT expand(indexes) FROM metadata:indexmanager")
    found["(indexes)"] = digest([{"name": row["name"], "type": row["type"], "definition": row["indexDefinition"]}
                                 for row in indexes])
    return found


def compare(env: dict[str, str], first: str, second: str) -> int:
    one, two = (content(OrientClient(env["ORIENTDB_URL"], name, "root", env["ORIENTDB_ROOT_PASSWORD"]))
                for name in (first, second))
    different = 0
    for name in sorted(one.keys() | two.keys()):
        same = one.get(name) == two.get(name)
        different += not same
        count = one.get(name, (0, ""))[0]
        if count or not same:
            print(f"{'same     ' if same else 'DIFFERENT'} {name:<20} {count:>7} {'' if same else two.get(name, (0, ''))[0]}")
    print(f"\n{first} and {second}: " + ("identical" if not different else f"{different} difference(s)"))
    return different


def export(env: dict[str, str]) -> None:
    name = env["ORIENTDB_DATABASE"]
    client = OrientClient(env["ORIENTDB_URL"], name, "root", env["ORIENTDB_ROOT_PASSWORD"])
    target = BACKUPS / f"{name}-{datetime.now():%Y%m%d-%H%M%S}.json.gz"
    BACKUPS.mkdir(exist_ok=True)
    started = time.perf_counter()
    with urllib.request.urlopen(urllib.request.Request(f"{client.url}/export/{name}", headers=client.headers),
                                timeout=300) as answer, target.open("wb") as file:
        shutil.copyfileobj(answer, file)
    # OrientDB 3.2.58 separates the records with two commas, which is not valid JSON.
    with gzip.open(target, "rt", encoding="utf-8") as file:
        text = re.sub(r'\},,+\{"@type"', '},{"@type"', file.read())
    records = len(json.loads(text)["records"])
    with gzip.open(target, "wt", encoding="utf-8") as file:
        file.write(text)
    print(f"{target.relative_to(ROOT.parent)}: {records} records, {target.stat().st_size / 1e6:.1f} MB, "
          f"{time.perf_counter() - started:.1f} s")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    actions = parser.add_subparsers(dest="action", required=True)
    actions.add_parser("create")
    actions.add_parser("export")
    into = actions.add_parser("restore")
    into.add_argument("file", type=Path)
    into.add_argument("name")
    both = actions.add_parser("compare")
    both.add_argument("first")
    both.add_argument("second")
    args = parser.parse_args()
    env = load_env()
    running = server_runs(env["ORIENTDB_URL"])
    if args.action in ("create", "restore") and running:
        raise SystemExit("Stop the OrientDB server first (Ctrl+C in its window). Nothing was changed.")
    if args.action in ("export", "compare") and not running:
        raise SystemExit("Start the OrientDB server first.")
    try:
        if args.action == "create":
            create(env)
        elif args.action == "restore":
            restore(env, args.file, args.name)
        elif args.action == "export":
            export(env)
        else:
            sys.exit(1 if compare(env, args.first, args.second) else 0)
    except OrientError as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    main()
