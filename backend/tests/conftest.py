"""Tests run against a real OrientDB: a temporary in-memory database built from the same schema
scripts as the real one. The server must be running; the real database is never opened."""

import os
import secrets
import uuid

import pytest
from database import create_database, generate, load
from fastapi.testclient import TestClient

from app.api.deps import SESSION_COOKIE
from app.core.config import Settings
from app.main import create_app
from app.schemas.users import Role

# Set TEST_DATABASE to run two parts of the suite at the same time.
TEST_DATABASE = os.environ.get("TEST_DATABASE", "graphsentinel_test")
PASSWORD = secrets.token_hex(12)  # New at every run: no password stands in the code.


@pytest.fixture(scope="session")
def admin_db():
    """Direct root access, for arranging data and checking what was really stored."""
    client = create_database(TEST_DATABASE)
    yield client
    client.server(f"DROP DATABASE {TEST_DATABASE}")


@pytest.fixture(scope="session")
def app(admin_db):
    return create_app(Settings(orientdb_database=TEST_DATABASE))


@pytest.fixture(scope="session")
def running_app(app):
    with TestClient(app) as client:
        app.state.test_portal = client.portal
        yield app


@pytest.fixture(scope="session")
def new_client(running_app):
    """More browsers on the same event loop; the database connections belong to that loop."""

    def create(token: str | None = None) -> TestClient:
        client = TestClient(running_app, cookies={SESSION_COOKIE: token} if token else None)
        client.portal = running_app.state.test_portal
        return client

    return create


@pytest.fixture
def anonymous(running_app, new_client):
    running_app.state.auth.per_account._hits.clear()
    running_app.state.auth.per_address._hits.clear()
    return new_client()


@pytest.fixture(scope="session")
def password_hash():
    from app.core.security import hash_password

    return hash_password(PASSWORD)


@pytest.fixture
def make_user(admin_db, password_hash):
    def make(role: Role = Role.INVESTIGATOR, active: bool = True) -> dict:
        user = {"userId": str(uuid.uuid4()), "email": f"{uuid.uuid4().hex[:12]}@example.com", "role": role}
        admin_db.command(
            """INSERT INTO ApplicationUser SET userId = :userId, email = :email, role = :role,
                fullName = 'Test Person', passwordHash = :hash, isActive = :active, createdAt = sysdate()""",
            {**user, "hash": password_hash, "active": active},
        )
        return user

    return make


@pytest.fixture
def sign_in(anonymous, new_client, make_user):
    """Returns a client signed in as a new user of the given role, and that user."""

    def sign_in_as(role: Role) -> tuple[TestClient, dict]:
        user, client = make_user(role), new_client()
        response = client.post("/api/v1/auth/login", json={"email": user["email"], "password": PASSWORD})
        assert response.status_code == 200, response.text
        return client, user

    return sign_in_as


@pytest.fixture
def events(admin_db):
    def find(event_type: str, actor: str) -> list[dict]:
        return admin_db.command(
            "SELECT details FROM AuditEvent WHERE eventType = :type AND actor = :actor",
            {"type": event_type, "actor": actor},
        )

    return find


@pytest.fixture(scope="session")
def dataset():
    return generate.generate()


@pytest.fixture(scope="session")
def seeded(admin_db, dataset, running_app):
    """The full synthetic dataset, analysed once by the risk engine. Returns the run's summary."""
    load.load(admin_db, dataset)
    return running_app.state.test_portal.call(running_app.state.risk.engine.run, "test")
