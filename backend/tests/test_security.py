"""Access rules, checked from outside: every route, every role, both database accounts."""

import json
import re
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from conftest import TEST_DATABASE
from database import run_script

from app.schemas.users import Role

API = "/api/v1"
ADMIN, INVESTIGATOR, AUDITOR = Role.ADMINISTRATOR, Role.INVESTIGATOR, Role.AUDITOR
EVERYONE = {ADMIN, INVESTIGATOR, AUDITOR}
WITHOUT_LOGIN = {("GET", "/health"), ("POST", "/auth/login")}
# Everything not listed here is open to every signed-in user and changes nothing but their own account.
LIMITED = {
    ("GET", "/users"): {ADMIN},
    ("POST", "/users"): {ADMIN},
    ("GET", "/users/{user_id}"): {ADMIN},
    ("PATCH", "/users/{user_id}"): {ADMIN},
    ("PATCH", "/risk/rules/{rule_id}"): {ADMIN},
    ("POST", "/risk/runs"): {ADMIN},
    ("GET", "/audit-events"): {ADMIN, AUDITOR},
    ("GET", "/audit-events/types"): {ADMIN, AUDITOR},
    ("GET", "/audit-events/report"): {ADMIN, AUDITOR},
    ("PATCH", "/alerts/{alert_id}"): {ADMIN, INVESTIGATOR},
    ("POST", "/investigations"): {ADMIN, INVESTIGATOR},
    ("PATCH", "/investigations/{case_id}"): {ADMIN, INVESTIGATOR},
    ("POST", "/investigations/{case_id}/notes"): {ADMIN, INVESTIGATOR},
    ("POST", "/investigations/{case_id}/evidence"): {ADMIN, INVESTIGATOR},
    ("POST", "/investigations/{case_id}/alerts"): {ADMIN, INVESTIGATOR},
}
OPEN_WRITES = {
    ("POST", "/auth/logout"),
    ("POST", "/auth/password"),
    ("POST", "/graph/neighbourhood"),
    ("POST", "/lab/queries/{query_id}/run"),
}


@pytest.fixture(scope="module")
def routes(app):
    paths = app.openapi()["paths"]
    return {(method.upper(), path.removeprefix(API)) for path, item in paths.items() for method in item}


def send(client, method, path):
    return client.request(method, API + re.sub(r"\{\w+\}", "nobody", path), json={} if method != "GET" else None)


def test_every_route_needs_a_login(anonymous, routes):
    assert len(routes) > 30
    opened = [route for route in routes - WITHOUT_LOGIN if send(anonymous, *route).status_code != 401]
    assert opened == []


def test_every_changing_route_has_a_rule(routes):
    writes = {route for route in routes - WITHOUT_LOGIN if route[0] != "GET"}
    assert writes == {route for route in LIMITED if route[0] != "GET"} | OPEN_WRITES
    assert LIMITED.keys() <= routes


@pytest.mark.parametrize("role", list(Role))
def test_each_role_gets_only_its_routes(sign_in, role):
    """An empty body never changes anything: allowed roles get as far as 'invalid' or 'not found'."""
    client, _ = sign_in(role)
    for route, allowed in LIMITED.items():
        if route == ("POST", "/risk/runs") and role in allowed:
            continue  # takes no body, so it would really run; test_risk_engine.py covers it
        status = send(client, *route).status_code
        assert (status == 403) == (role not in allowed), (route, status)


ATTACKS = ["' OR '1'='1", "x'; DROP CLASS Customer UNSAFE; --", "%", '"', "\\", "${ORIENTDB_ROOT_PASSWORD}", "#12:0"]


@pytest.mark.parametrize("text", ATTACKS)
def test_hostile_text_is_only_text(seeded, sign_in, admin_db, text):
    client, _ = sign_in(ADMIN)
    before = admin_db.command("SELECT count(*) AS n FROM Customer")
    for path, name in [
        ("/customers", "q"),
        ("/accounts", "q"),
        ("/transactions", "q"),
        ("/users", "q"),
        ("/search", "q"),
        ("/graph/search", "q"),
        ("/audit-events", "actor"),
    ]:
        response = client.get(API + path, params={name: text})
        assert response.status_code in (200, 422), (path, response.text)
        assert "orientechnologies" not in response.text
    assert client.get(f"{API}/customers/{text.replace('#', '%23').replace('/', '')}").status_code == 404
    lab = client.post(f"{API}/lab/queries/traverse/run", json={"parameters": {"customerId": text, "depth": 1}})
    assert lab.status_code == 422
    assert admin_db.command("SELECT count(*) AS n FROM Customer") == before


def test_answers_hold_no_password_hash(seeded, sign_in):
    client, user = sign_in(ADMIN)
    for path in ("/users", f"/users/{user['userId']}", "/auth/me", "/audit-events"):
        text = client.get(API + path).text
        assert "argon2" not in text and "passwordHash" not in text


def test_other_sites_get_no_permission(anonymous):
    allowed = anonymous.get(f"{API}/health", headers={"Origin": "http://localhost:3000"}).headers
    assert allowed["access-control-allow-origin"] == "http://localhost:3000"
    foreign = anonymous.get(f"{API}/health", headers={"Origin": "https://evil.example"}).headers
    assert "access-control-allow-origin" not in foreign
    assert foreign["x-content-type-options"] == "nosniff"


# ---- The database accounts themselves, without the application in between


def account(name: str) -> run_script.OrientClient:
    env = run_script.load_env()
    return run_script.OrientClient(env["ORIENTDB_URL"], TEST_DATABASE, name, env[run_script.PASSWORDS[name]])


@pytest.mark.parametrize(
    ("name", "sql"),
    [
        ("gs_app", "GRANT ALL ON database.systemclusters TO writer"),
        ("gs_app", "CREATE SECURITY POLICY open_door SET READ = (1 = 1)"),
        ("gs_app", "CREATE USER evil IDENTIFIED BY 'not-a-secret' ROLE admin"),
        ("gs_app", "SELECT name, password FROM OUser"),
        ("gs_app", "DROP CLASS Customer UNSAFE"),
        ("gs_app", "CREATE PROPERTY Customer.evil STRING"),
        ("gs_app", "CREATE FUNCTION evil 'return 1' LANGUAGE javascript"),
        ("gs_app", "UPDATE AuditEvent SET details = {'changed': true}"),
        ("gs_app", "DELETE FROM AuditEvent"),
        ("gs_app", "TRUNCATE CLASS AuditEvent UNSAFE"),
        ("gs_app", "UPDATE Transaction SET amount = 1 LIMIT 1"),
        ("gs_app", "UPDATE Transaction SET timestamp = '2020-01-01 00:00:00' LIMIT 1"),
        ("gs_app", "DELETE VERTEX Transaction LIMIT 1"),
        ("gs_app", "TRUNCATE CLASS Transaction UNSAFE"),
        ("gs_app", "UPDATE Account SET openingBalance = 999999 LIMIT 1"),
        ("gs_app", "DELETE VERTEX Customer LIMIT 1"),
        ("gs_app", "DELETE EDGE TRANSFERS_TO"),
        ("gs_app", "TRUNCATE CLASS Alert UNSAFE"),
        ("gs_app", "TRUNCATE CLASS Evidence UNSAFE"),
        ("gs_app", "TRUNCATE CLASS Investigation UNSAFE"),
        ("gs_reader", "GRANT READ ON database.class.ApplicationUser TO reader"),
        ("gs_reader", "INSERT INTO AuditEvent SET eventId = 'x', eventType = 'x', actor = 'x', occurredAt = sysdate()"),
        ("gs_reader", "UPDATE Customer SET riskScore = 0"),
        ("gs_reader", "DELETE VERTEX Customer"),
        ("gs_reader", "SELECT FROM OUser"),
    ],
)
def test_database_refuses(seeded, sign_in, admin_db, name, sql):
    sign_in(AUDITOR)  # leaves an audit event to protect
    before = admin_db.command("SELECT count(*) AS n FROM AuditEvent")
    with pytest.raises(run_script.OrientError):
        account(name).command(sql)
    assert admin_db.command("SELECT count(*) AS n FROM AuditEvent") == before


def test_backend_account_creates_no_class(admin_db):
    """With OrientDB's default rights this answers with an error, but creates the class all the same."""
    with pytest.raises(run_script.OrientError):
        account("gs_app").command("CREATE CLASS Evil")
    names = "SELECT name FROM (SELECT expand(classes) FROM metadata:schema) WHERE name = 'Evil'"
    assert admin_db.command(names) == []


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE Transaction SET amount = 1 LIMIT 1",
        "UPDATE Customer SET email = 'nonsense' LIMIT 1",
        """CREATE VERTEX Transaction SET transactionId = 'ZERO', amount = 0, currency = 'USD', channel = 'WEB',
            transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-01-01 00:00:00'""",
        """CREATE VERTEX Transaction SET transactionId = 'CURRENCY', amount = 5, currency = '???', channel = 'WEB',
            transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-01-01 00:00:00'""",
        """CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction LIMIT 1) TO (SELECT FROM Customer LIMIT 1)""",
        """CREATE EDGE GENERATED_ALERT FROM (SELECT FROM Merchant LIMIT 1) TO (SELECT FROM Transaction LIMIT 1)""",
    ],
)
def test_schema_refuses_even_an_administrator(seeded, admin_db, sql):
    with pytest.raises(run_script.OrientError):
        admin_db.command(sql)


def test_reader_sees_customers_but_no_logins(seeded, sign_in):
    sign_in(AUDITOR)
    reader = account("gs_reader")
    assert reader.command("SELECT count(*) AS n FROM Customer")[0]["n"] > 0
    for name in ("ApplicationUser", "UserSession"):
        assert reader.command(f"SELECT FROM {name}") == []


# ---- Transactions


@pytest.fixture
def pair(admin_db):
    """Two alerts whose 'visits' always add up to 1000. The backend may update alerts, but not merchants."""
    key = uuid.uuid4().hex[:8]
    for number, visits in ((1, 1000), (2, 0)):
        admin_db.command(
            """CREATE VERTEX Alert SET alertId = :id, alertType = 'T', severity = 'LOW', description = 'T',
                status = 'NEW', riskScore = 0, visits = :visits""",
            {"id": f"{key}-{number}", "visits": visits},
        )
    yield key
    admin_db.command("DELETE VERTEX Alert WHERE alertId LIKE :id", {"id": f"{key}-%"})


def visits(admin_db, key):
    rows = admin_db.command(
        "SELECT alertId, visits FROM Alert WHERE alertId LIKE :id ORDER BY alertId", {"id": f"{key}-%"}
    )
    return [row["visits"] for row in rows]


def test_parallel_transfers_lose_nothing(admin_db, pair):
    script = f"""BEGIN;
        UPDATE Alert SET visits = visits - 1 WHERE alertId = '{pair}-1';
        UPDATE Alert SET visits = visits + 1 WHERE alertId = '{pair}-2';
        COMMIT RETRY 100;"""
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda _: account("gs_app").script(script), range(80)))
    assert visits(admin_db, pair) == [920, 80]


def test_a_failing_statement_undoes_the_ones_before(admin_db, pair):
    script = f"""BEGIN;
        UPDATE Alert SET visits = visits - 500 WHERE alertId = '{pair}-1';
        INSERT INTO Alert SET alertId = '{pair}-2';
        COMMIT;"""
    with pytest.raises(run_script.OrientError):
        account("gs_app").script(script)
    assert visits(admin_db, pair) == [1000, 0]


def test_benchmark_results_are_read_from_the_database(sign_in, admin_db):
    client, _ = sign_in(AUDITOR)
    assert client.get(f"{API}/benchmarks/latest").json() is None
    size = {
        "customers": 600,
        "vertices": 1,
        "edges": 1,
        "transactions": 1,
        "loadSeconds": 1.5,
        "recordsPerSecond": 2,
    }
    measurement = {
        "group": "lookup",
        "key": "k",
        "title": "T",
        "customers": 600,
        "index": "none needed",
        "query": "SELECT 1",
        "executions": 30,
        "avgMs": 2.5,
        "minMs": 1.0,
        "medianMs": 2.0,
        "maxMs": 9.0,
        "resultCount": 1.0,
    }
    for run, day in (("OLD", "01"), ("NEW", "02")):
        admin_db.command(
            """INSERT INTO BenchmarkRun SET runId = :id, startedAt = :at, environment = {'client': 'x'},
                sizes = :sizes, results = :results""",
            {"id": run, "at": f"2026-01-{day} 10:00:00", "sizes": [size], "results": [measurement]},
        )
    latest = client.get(f"{API}/benchmarks/latest").json()
    admin_db.command("DELETE FROM BenchmarkRun")
    assert (latest["runId"], latest["startedAt"]) == ("NEW", "2026-01-02T10:00:00Z")
    assert json.loads(json.dumps(latest["results"])) == [measurement]
