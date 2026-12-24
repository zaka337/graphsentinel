import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import Conflict, DatabaseError, DatabaseUnavailable, InvalidData
from app.database.client import OrientDB
from app.main import create_app

INSERT = """INSERT INTO AuditEvent SET eventId = :id, eventType = 'TEST', actor = 'test',
    occurredAt = sysdate()"""


def run(settings, action, transport=None):
    async def main():
        db = OrientDB(settings, transport)
        try:
            return await action(db)
        finally:
            await db.close()

    return asyncio.run(main())


@pytest.fixture
def settings(app, admin_db):
    return Settings(orientdb_database=admin_db.database)


def test_more_than_twenty_rows_come_back(settings):
    rows = run(settings, lambda db: db.query("SELECT expand(classes) FROM metadata:schema"))
    assert len(rows) > 20


def test_a_failing_statement_rolls_back_the_earlier_ones(settings, admin_db):
    with pytest.raises(Conflict):
        run(settings, lambda db: db.transaction([INSERT, INSERT], {"id": "rolled-back"}))
    assert admin_db.command("SELECT FROM AuditEvent WHERE eventId = 'rolled-back'") == []


def test_constraint_violations_become_invalid_data(settings):
    with pytest.raises(InvalidData) as error:
        run(settings, lambda db: db.query("INSERT INTO AuditEvent SET eventId = 'incomplete'"))
    assert "Exception" not in error.value.message


def test_sql_errors_hide_their_detail(settings):
    with pytest.raises(DatabaseError) as error:
        run(settings, lambda db: db.query("SELEKT secret_column"))
    assert "secret_column" not in error.value.message


def test_the_application_account_cannot_change_the_schema(settings):
    with pytest.raises(DatabaseError):
        run(settings, lambda db: db.query("DROP CLASS AuditEvent UNSAFE"))


def test_more_parallel_queries_than_connections(settings):
    async def many(db):
        return await asyncio.gather(*[db.query("SELECT :n AS n", {"n": n}) for n in range(40)])

    assert [rows[0]["n"] for rows in run(settings, many)] == list(range(40))


def test_connection_failure(settings):
    def refuse(request):
        raise httpx.ConnectError("refused")

    async def fail_repeatedly(db):
        # More failures than connections: each one must be returned to the pool.
        for _ in range(settings.orientdb_connections + 1):
            with pytest.raises(DatabaseUnavailable):
                await db.query("SELECT 1")

    run(settings, fail_repeatedly, httpx.MockTransport(refuse))


def test_health_reports_a_missing_database(anonymous):
    assert anonymous.get("/api/v1/health").json() == {"status": "ok"}
    # Port 9 is reserved and nothing listens there.
    broken = create_app(Settings(orientdb_url="http://127.0.0.1:9", orientdb_timeout_seconds=1))
    with TestClient(broken) as client:
        response = client.get("/api/v1/health")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "database_unavailable"


def test_cors_allows_only_the_configured_origin(anonymous):
    def allowed(origin):
        headers = {"Origin": origin, "Access-Control-Request-Method": "POST"}
        return anonymous.options("/api/v1/auth/login", headers=headers).headers.get("access-control-allow-origin")

    assert allowed("http://localhost:3000") == "http://localhost:3000"
    assert allowed("https://evil.example") is None
