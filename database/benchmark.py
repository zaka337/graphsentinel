"""Measure OrientDB on growing copies of the synthetic dataset.

    python database/benchmark.py                 all four sizes, takes several minutes
    python database/benchmark.py --sizes 600     one size, for a quick look
    python database/benchmark.py --store         also save the result for the Benchmarks page
    python database/benchmark.py --store-only    save the last full result without measuring again

Every size gets its own database on disk (graphsentinel_bench), which is dropped afterwards. The project
database is only touched by --store, which adds one BenchmarkRun document. A run over all sizes writes
every single time to database/evidence/benchmark.json.

Method
- One client, one request at a time, over one open connection. The clock runs from sending the request to
  receiving the last byte, so HTTP and JSON are included. The "empty request" shows how much that is.
- Each query first runs 5 times unmeasured, then 30 times measured. Every execution uses another record,
  drawn with a fixed random seed, so a repeated run asks the same questions.
- "Without index" is the same statement with the same values on the same data, after DROP INDEX.
- On battery a laptop slows its processor down, which would mix two speeds in one result. The script
  therefore stops when the power supply is not connected (checked on Windows).
- A full run starts with an unrecorded pass over the smallest size, because a Java server is slower at first.
"""
from __future__ import annotations

import argparse
import base64
import contextlib
import ctypes
import http.client
import io
import json
import platform
import random
import statistics
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "seed"))

import generate  # noqa: E402
import load  # noqa: E402
import run_script  # noqa: E402

DATABASE = "graphsentinel_bench"
SIZES = [600, 1200, 2400, 4800]
WARM_UP, REPEATS = 5, 30
OUTPUT = run_script.EVIDENCE / "benchmark.json"
NONE_NEEDED = "none needed"


def need_mains_power() -> None:
    if sys.platform != "win32":
        return
    status = (ctypes.c_byte * 12)()  # SYSTEM_POWER_STATUS; the first byte is 0 on battery
    if ctypes.windll.kernel32.GetSystemPowerStatus(status) and status[0] == 0:
        raise SystemExit("The computer runs on battery, which makes the times useless. Connect the power supply.")


class Connection:
    """Keeps one HTTP connection open, as the backend does."""

    def __init__(self, env: dict[str, str]):
        address = urllib.parse.urlsplit(env["ORIENTDB_URL"])
        self.http = http.client.HTTPConnection(address.hostname, address.port, timeout=120)
        token = base64.b64encode(f"root:{env['ORIENTDB_ROOT_PASSWORD']}".encode()).decode()
        self.headers = {"Authorization": f"Basic {token}", "Content-Type": "application/json"}

    def timed(self, language: str, command: str, params: dict) -> tuple[float, list]:
        body = json.dumps({"command": command, "parameters": params})
        started = time.perf_counter()
        self.http.request("POST", f"/command/{DATABASE}/{language}/-/-1", body, self.headers)
        answer = self.http.getresponse()
        raw = answer.read()
        elapsed = (time.perf_counter() - started) * 1000
        if answer.status != 200:
            raise SystemExit(f"HTTP {answer.status}: {raw[:400]!r}\n{command[:200]}")
        return elapsed, json.loads(raw).get("result", [])


class Bench:
    def __init__(self, env: dict[str, str], customers: int):
        self.connection, self.customers = Connection(env), customers
        self.random = random.Random(generate.SEED)
        self.results: list[dict] = []

    def measure(self, group: str, key: str, title: str, query: str, inputs=dict, *, index: str = NONE_NEEDED,
                language: str = "sql", build=None, after=None, count=len) -> None:
        """'inputs' gives the parameters of one execution. 'build' makes the text where it differs each time."""
        times, counts = [], []
        for number in range(-WARM_UP, REPEATS):
            if number == 0:
                self.random.seed(f"{generate.SEED} {query}")
            elapsed, rows = self.connection.timed(language, build() if build else query, inputs())
            if number >= 0:
                times.append(round(elapsed, 3))
                counts.append(count(rows))
            if after:
                after()
        row = {"group": group, "key": key, "title": title, "customers": self.customers, "index": index,
               "query": " ".join(query.split()), "executions": REPEATS, "avgMs": round(statistics.fmean(times), 2),
               "minMs": round(min(times), 2), "medianMs": round(statistics.median(times), 2),
               "maxMs": round(max(times), 2), "resultCount": round(statistics.fmean(counts), 1), "timesMs": times}
        self.results.append(row)
        print(f"  {title:<46} avg {row['avgMs']:>9}  min {row['minMs']:>9}  max {row['maxMs']:>9} ms  "
              f"result {row['resultCount']}", flush=True)


def total(rows: list[dict]) -> int:
    return rows[0]["n"]


def run_queries(bench: Bench, client: run_script.OrientClient, dataset: generate.Dataset) -> None:
    pick = bench.random.choice
    accounts = [row["rid"] for row in client.command(
        "SELECT @rid AS rid, accountId FROM Account WHERE outE('TRANSFERS_TO').size() > 0 ORDER BY accountId")]
    rids = [row["rid"] for row in client.command(
        "SELECT @rid AS rid, transactionId FROM Transaction ORDER BY transactionId")]
    transactions = [row["transactionId"] for row in dataset.vertices["Transaction"]]

    bench.measure("overhead", "empty", "Empty request", "SELECT 1 AS n")

    # Insertion. What was added is removed after each execution, so every one starts from the same state.
    numbers = iter(range(10**9))

    def insert() -> str:
        return "INSERT INTO Merchant CONTENT " + json.dumps({
            "merchantId": f"B-{next(numbers)}", "merchantName": "Benchmark", "category": "GROCERY",
            "country": "US", "riskCategory": "LOW", "status": "ACTIVE"})

    def hundred() -> str:
        return "\n".join(f"{insert()};" for _ in range(100))

    options = {"index": "UNIQUE on Merchant.merchantId",
               "after": lambda: client.command("DELETE VERTEX Merchant WHERE merchantId LIKE 'B-%'")}
    bench.measure("insert", "insert-1", "Insert 1 record", "INSERT INTO Merchant CONTENT {...}", build=insert, **options)
    bench.measure("insert", "insert-100-apart", "Insert 100 records, 100 transactions",
                  "INSERT INTO Merchant CONTENT {...}; 100 times", build=hundred, language="script",
                  count=lambda _: 100, **options)
    bench.measure("insert", "insert-100-together", "Insert 100 records, 1 transaction",
                  "BEGIN; INSERT INTO Merchant CONTENT {...}; 100 times; COMMIT;", language="script",
                  build=lambda: f"BEGIN;\n{hundred()}\nCOMMIT;", count=lambda _: 100, **options)

    bench.measure("document", "by-rid", "Read one document by record id", "SELECT FROM :rid", lambda: {"rid": pick(rids)})

    # From one account. The result count is the number of accounts reached.
    for depth in (1, 2, 3, 4):
        bench.measure(
            "traversal", f"hops-{depth}", f"Accounts within {depth} transfer{'s' if depth > 1 else ''}",
            f"""SELECT count(*) AS n FROM (TRAVERSE both('TRANSFERS_TO') FROM :start MAXDEPTH {depth}
                STRATEGY BREADTH_FIRST)""", lambda: {"start": [pick(accounts)]}, count=total)
    bench.measure("traversal", "shortest-path", "Shortest path between two accounts",
                  "SELECT shortestPath(:a, :b, 'BOTH', 'TRANSFERS_TO').size() AS n",
                  lambda: dict(zip("ab", bench.random.sample(accounts, 2))), count=total)

    bench.measure("pattern", "shared-devices", "Pairs of customers sharing a device",
                  """SELECT count(*) AS n FROM (MATCH {class: Customer, as: a} -USES_DEVICE-> {class: Device, as: d,
                  where: (in('USES_DEVICE').size() > 1)} <-USES_DEVICE- {class: Customer, as: b}
                  RETURN a.customerId AS a, b.customerId AS b) WHERE a < b""", count=total)
    bench.measure("pattern", "rings", "Circular transfers over three accounts",
                  """SELECT count(*) AS n FROM (MATCH {class: Account, as: a} -TRANSFERS_TO-> {as: b}
                  -TRANSFERS_TO-> {as: c} -TRANSFERS_TO-> {as: a} RETURN a, b, c)""", count=total)

    bench.measure("aggregation", "per-day", "Transactions and volume per day",
                  """SELECT day, count(*) AS transactions, sum(amount) AS volume FROM
                  (SELECT timestamp.format('yyyy-MM-dd') AS day, amount FROM Transaction)
                  GROUP BY day ORDER BY day""")
    bench.measure("aggregation", "per-category", "Payments per merchant category, across edges",
                  """SELECT category, sum(totalAmount) AS volume FROM
                  (SELECT inV().category AS category, totalAmount FROM PAYS) GROUP BY category""")

    def day() -> dict:
        start = generate.START + timedelta(days=bench.random.randrange(generate.DAYS))
        return {"start": generate.text(start), "end": generate.text(start + timedelta(days=1))}

    lookups = [
        ("lookup-id", "Find a transaction by its id", "Transaction.transactionId", "UNIQUE",
         "SELECT FROM Transaction WHERE transactionId = :id", lambda: {"id": pick(transactions)}),
        ("lookup-range", "Transactions of one day", "Transaction.timestamp", "NOTUNIQUE",
         "SELECT FROM Transaction WHERE timestamp >= :start AND timestamp < :end", day),
    ]
    for state in ("with", "without"):
        for key, title, name, kind, query, inputs in lookups:
            if state == "without":
                client.command(f"DROP INDEX {name}")
            plan = client.command(f"EXPLAIN {query}", inputs())[0]["executionPlanAsString"]
            if ("FETCH FROM INDEX" in plan) != (state == "with"):
                raise SystemExit(f"Unexpected plan for {key}, {state} index:\n{plan}")
            bench.measure("lookup", f"{key}-{state}", f"{title}, {state} index", query, inputs,
                          index=f"{kind} on {name}" if state == "with" else f"{name} dropped")


def run_size(env: dict[str, str], customers: int) -> tuple[dict, list[dict]]:
    need_mains_power()
    generate.CUSTOMERS, generate.SECOND_ACCOUNTS, generate.MERCHANTS = customers, customers // 2, customers // 10
    dataset = generate.generate()
    counts = dataset.counts()
    client = run_script.OrientClient(env["ORIENTDB_URL"], DATABASE, "root", env["ORIENTDB_ROOT_PASSWORD"])
    if DATABASE in client.databases():
        client.server(f"DROP DATABASE {DATABASE}")
    try:
        for number in ("01", "02", "03", "04"):
            with contextlib.redirect_stdout(io.StringIO()) as output:
                failures = run_script.run_file(client, next(run_script.SCRIPTS.glob(f"{number}_*.sql")), env, save=False)
            if failures:
                raise SystemExit(f"Script {number} failed in the benchmark database:\n{output.getvalue()[-1500:]}")
        started = time.perf_counter()
        load.load(client, dataset)
        seconds = time.perf_counter() - started
        vertices, edges = sum(counts["vertices"].values()), sum(counts["edges"].values())
        print(f"\n{customers} customers: {vertices} vertices, {edges} edges, loaded in {seconds:.1f} s", flush=True)
        bench = Bench(env, customers)
        run_queries(bench, client, dataset)
        need_mains_power()
        return {"customers": customers, "vertices": vertices, "edges": edges,
                "transactions": counts["vertices"]["Transaction"], "loadSeconds": round(seconds, 1),
                "recordsPerSecond": round((vertices + edges) / seconds)}, bench.results
    finally:
        if DATABASE in client.databases():
            client.server(f"DROP DATABASE {DATABASE}")


def store(env: dict[str, str], run: dict) -> None:
    """The single times stay in the file; the document holds what the page shows."""
    client = run_script.OrientClient(env["ORIENTDB_URL"], env["ORIENTDB_DATABASE"], "root", env["ORIENTDB_ROOT_PASSWORD"])
    results = [{name: value for name, value in row.items() if name != "timesMs"} for row in run["results"]]
    client.command("DELETE FROM BenchmarkRun WHERE runId = :runId", {"runId": run["runId"]})
    client.command("""INSERT INTO BenchmarkRun SET runId = :runId, startedAt = :startedAt, environment = :environment,
        sizes = :sizes, results = :results""", {**run, "results": results})
    print(f"Stored as {run['runId']} in {env['ORIENTDB_DATABASE']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sizes", type=int, nargs="+", default=SIZES, help="numbers of customers, at least 600")
    parser.add_argument("--store", action="store_true", help="save the result for the Benchmarks page")
    parser.add_argument("--store-only", action="store_true", help="save the last full result without measuring again")
    args = parser.parse_args()
    env = run_script.load_env()
    if args.store_only:
        return store(env, json.loads(OUTPUT.read_text(encoding="utf-8")))
    if min(args.sizes) < 600:
        parser.error("the planted cases need at least 600 customers")

    begun, sizes, results = datetime.now(timezone.utc), [], []
    if len(args.sizes) > 1:
        print("Rehearsal, not recorded")
        run_size({**env, "ORIENTDB_DATABASE": DATABASE}, args.sizes[0])
    for customers in args.sizes:
        size, rows = run_size({**env, "ORIENTDB_DATABASE": DATABASE}, customers)
        sizes.append(size)
        results += rows
    run = {"runId": f"BENCH-{begun:%Y%m%d-%H%M%S}", "startedAt": f"{begun:%Y-%m-%d %H:%M:%S}",
           "environment": {"database": "OrientDB 3.2.58, one server, database on local disk (plocal)",
                           "memory": "Java heap 2 GB, disk cache 1 GB", "system": platform.platform(),
                           "processor": platform.processor(), "client": f"Python {platform.python_version()}, HTTP on the same machine"},
           "sizes": sizes, "results": results}
    if args.sizes == SIZES:
        OUTPUT.write_text(json.dumps(run, indent=1), encoding="utf-8")
        print(f"\nAll times: {OUTPUT.relative_to(run_script.ROOT.parent)}")
    if args.store:
        store(env, run)


if __name__ == "__main__":
    main()
