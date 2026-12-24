"""The Database Intelligence Lab: real answers, checked values, and an account that cannot write."""

from collections import Counter, defaultdict

import pytest

from app.core.errors import AppError
from app.repositories.lab import QUERIES
from app.schemas.users import Role

API = "/api/v1/lab/queries"


@pytest.fixture
def client(seeded, sign_in):
    return sign_in(Role.INVESTIGATOR)[0]


def run(client, name, **values):
    response = client.post(f"{API}/{name}/run", json={"parameters": values})
    assert response.status_code == 200, response.text
    return response.json()["results"]


def test_the_catalogue_is_complete(client):
    catalogue = client.get(API).json()
    assert len(catalogue) == 12
    for query in catalogue:
        assert all(query[name] for name in ("name", "purpose", "explanation", "expected", "statements"))
        assert not any(
            "<" + item["name"] + ">" in s["sql"] for item in query["parameters"] for s in query["statements"]
        )


@pytest.mark.parametrize("query", [query.id for query in QUERIES if query.id != "case-entities"])
def test_every_query_answers_with_its_defaults(client, query):
    for result in run(client, query):
        assert result["records"] == len(result["rows"]) > 0
        assert result["executionMs"] > 0 and "FETCH" in result["plan"]
        assert set(result["columns"]) == set(result["rows"][0])


def test_answers_match_the_dataset(client, dataset):
    users = defaultdict(set)
    for name, start, end, _ in dataset.edges:
        if name == "USES_DEVICE":
            users[end].add(start)
    shared = {device: people for device, people in users.items() if len(people) >= 4}
    pairs = {
        (row["customerA"], row["customerB"], row["device"])
        for row in run(client, "shared-devices", minCustomers=4)[0]["rows"]
    }
    assert pairs == {(a, b, device) for device, people in shared.items() for a in people for b in people if a < b}

    days = Counter(
        str(row["timestamp"])[:10] for row in dataset.vertices["Transaction"] if row["transactionStatus"] == "COMPLETED"
    )
    rows = run(client, "transactions-per-day", days=5)[0]["rows"]
    assert [(row["day"], row["transactions"]) for row in rows] == sorted(days.items(), reverse=True)[:5]


def test_planted_rings_are_found(client, dataset):
    rows = run(client, "circular-transfers", minAmount=1)[0]["rows"]
    rings = {frozenset((row["first"], row["second"], row["third"])) for row in rows}
    planted = [set(case["subjects"]) for case in dataset.planted if case["rule"] == "R10"]
    three = [ring for ring in planted if len(ring) == 3]
    assert three and all(ring in rings for ring in three)


def test_depth_is_respected(client):
    rows = run(client, "traverse", customerId="C-00001", depth=1)[0]["rows"]
    assert {row["depth"] for row in rows} == {0, 1}


def test_the_index_is_used_and_faster(client):
    indexed, scan = run(client, "index-comparison", transactionId="T-000001")
    assert indexed["rows"] == scan["rows"]
    assert "FETCH FROM INDEX" in indexed["plan"] and "FETCH FROM INDEX" not in scan["plan"]
    assert indexed["executionMs"] < scan["executionMs"]


@pytest.mark.parametrize(
    ("query", "values"),
    [
        ("traverse", {"depth": 5}),
        ("traverse", {"depth": "2 STRATEGY DEPTH_FIRST"}),
        ("traverse", {"customerId": "x' OR '1'='1"}),
        ("traverse", {"customerId": ""}),
        ("traverse", {"sql": "DELETE VERTEX Customer"}),
        ("shared-devices", {"minCustomers": -1}),
    ],
)
def test_values_are_checked(client, query, values):
    response = client.post(f"{API}/{query}/run", json={"parameters": values})
    assert response.status_code == 422
    assert response.json()["error"]["message"]


def test_sql_is_never_accepted(client):
    assert client.post(f"{API}/drop/run", json={}).status_code == 404
    assert client.post(f"{API}/traverse/run", json={"sql": "SELECT 1"}).status_code == 422


def test_runs_are_logged(seeded, sign_in, events):
    client, user = sign_in(Role.AUDITOR)
    run(client, "busy-devices", count=3)
    assert [row["details"] for row in events("LAB_QUERY_RUN", user["email"])] == [
        {"query": "busy-devices", "parameters": {"count": 3}}
    ]


def test_the_lab_account_cannot_write_or_read_logins(running_app, seeded):
    reader, call = running_app.state.reader, running_app.state.test_portal.call
    before = call(reader.query, "SELECT fullName FROM Customer WHERE customerId = 'C-00001'")
    for sql in (
        "UPDATE Customer SET fullName = 'x' WHERE customerId = 'C-00001'",
        "CREATE VERTEX Merchant SET merchantId = 'x'",
        "DELETE VERTEX Customer WHERE customerId = 'C-00001'",
        "DROP CLASS Customer UNSAFE",
    ):
        with pytest.raises(AppError):
            call(reader.query, sql)
    assert call(reader.query, "SELECT fullName FROM Customer WHERE customerId = 'C-00001'") == before
    assert call(reader.query, "SELECT passwordHash FROM ApplicationUser") == []
    assert call(reader.query, "SELECT FROM UserSession") == []
