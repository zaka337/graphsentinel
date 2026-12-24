"""Does the engine find what was planted, and nothing that is not in the data?"""

from collections import defaultdict
from datetime import datetime, timedelta

import generate
import pytest

from app.engines.risk.rules import RULES_BY_ID
from app.schemas.users import Role


@pytest.fixture(scope="module")
def alerts(seeded, admin_db):
    """rule -> list of {customers, accounts, transactions} that the alert's edges point back to.
    Without the alerts that test_cases.py makes up."""
    rows = admin_db.command(
        """SELECT details.rule AS rule, in('GENERATED_ALERT').customerId AS customers,
            in('GENERATED_ALERT').accountId AS accounts, in('GENERATED_ALERT').transactionId AS transactions
        FROM Alert WHERE alertType <> 'Test'"""
    )
    result = defaultdict(list)
    for row in rows:
        result[row["rule"]].append(
            {name: {v for v in row[name] if v} for name in ("customers", "accounts", "transactions")}
        )
    return result


def subjects(alerts, rule):
    kind = "customers" if rule in ("R01", "R02") else "accounts"
    return sorted(sorted(alert[kind]) for alert in alerts[rule])


def planted(dataset, rule):
    return sorted(case["subjects"] for case in dataset.planted if case["rule"] == rule)


@pytest.fixture(scope="module")
def transfers(dataset):
    """All completed transfers of at least 1,000, read from the generator instead of the database."""
    sender = {end: start for name, start, end, _ in dataset.edges if name == "INITIATED"}
    receiver = {start: end for name, start, end, _ in dataset.edges if name == "RECEIVED_BY"}
    return [
        (
            row["transactionId"],
            sender[row["transactionId"]],
            receiver[row["transactionId"]],
            row["amount"],
            datetime.fromisoformat(row["timestamp"]),
        )
        for row in dataset.vertices["Transaction"]
        if row["transactionType"] == "TRANSFER" and row["transactionStatus"] == "COMPLETED" and row["amount"] >= 1000
    ]


def paths(transfers, steps, closed):
    """Every path that meets the documented criteria, by plain nested search."""

    def extend(path):
        if len(path) == steps:
            yield path
            return
        _, _, at, amount, when = path[-1]
        for step in transfers:
            gap = step[4] - when
            if step[1] != at or not timedelta(0) <= gap <= timedelta(hours=24):
                continue
            if not amount * 0.8 <= step[3] <= amount or step in path:
                continue
            visited = [item[1] for item in path] + [at]
            returns = step[2] == path[0][1]
            if closed and len(path) == steps - 1:
                if returns:
                    yield from extend([*path, step])
            elif step[2] not in visited:
                yield from extend([*path, step])

    for first in transfers:
        yield from extend([first])


def test_the_generator_is_deterministic(dataset):
    assert generate.generate().fingerprint() == dataset.fingerprint()
    assert generate.generate(seed=1).fingerprint() != dataset.fingerprint()


@pytest.mark.parametrize("rule", ["R01", "R02", "R03", "R05", "R07"])
def test_exactly_the_planted_cases_are_found(alerts, dataset, rule):
    """Includes the harmless look-alikes: couples sharing a device, offices sharing an address."""
    assert subjects(alerts, rule) == planted(dataset, rule)


@pytest.mark.parametrize("rule", ["R04", "R06", "R08", "R10"])
def test_every_planted_case_is_found(alerts, dataset, rule):
    found = [set(case) for case in subjects(alerts, rule)]
    missing = [case for case in planted(dataset, rule) if not any(set(case) <= item for item in found)]
    assert missing == []


def test_rings_match_an_independent_search(alerts, transfers):
    expected = {frozenset(step[0] for step in path) for n in (3, 4) for path in paths(transfers, n, closed=True)}
    assert {frozenset(alert["transactions"]) for alert in alerts["R10"]} == expected
    assert len(expected) == len(alerts["R10"]) > 0


def test_chains_match_an_independent_search(alerts, transfers):
    pieces = [{step[0] for step in path} for path in paths(transfers, 3, closed=False)]
    expected = set().union(*pieces)
    assert set().union(*(alert["transactions"] for alert in alerts["R06"])) == expected
    assert all(any(piece <= alert["transactions"] for alert in alerts["R06"]) for piece in pieces)


def test_large_amounts_match_the_data(alerts, dataset):
    expected = {
        row["transactionId"]
        for row in dataset.vertices["Transaction"]
        if row["amount"] >= 10_000 and row["transactionStatus"] == "COMPLETED" and row["transactionType"] != "DEPOSIT"
    }
    assert set().union(*(alert["transactions"] for alert in alerts["R04"])) == expected


def test_every_score_is_the_sum_of_its_explained_points(seeded, admin_db):
    rows = admin_db.command("SELECT score, category, indicators, subject.riskScore AS shown FROM RiskAssessment")
    assert len(rows) == sum(seeded["assessed"].values()) > 500
    for row in rows:
        assert row["score"] == row["shown"] == min(100, sum(item["points"] for item in row["indicators"]))
        assert all(item["explanations"] for item in row["indicators"])
        limits = {"LOW": (0, 24), "MEDIUM": (25, 49), "HIGH": (50, 74), "CRITICAL": (75, 100)}
        low, high = limits[row["category"]]
        assert low <= row["score"] <= high


def test_a_second_run_changes_nothing_and_keeps_alert_status(seeded, admin_db, sign_in):
    alert = admin_db.command("SELECT alertId FROM Alert ORDER BY alertId LIMIT 1")[0]["alertId"]
    admin_db.command("UPDATE Alert SET status = 'REVIEWED' WHERE alertId = :id", {"id": alert})
    state = "SELECT customerId, riskScore, riskLevel FROM Customer ORDER BY customerId"
    before = admin_db.command(state)
    admin, me = sign_in(Role.ADMINISTRATOR)
    result = admin.post("/api/v1/risk/runs")
    assert result.status_code == 200 and result.json()["newAlerts"] == 0
    assert result.json()["findingsPerRule"] == seeded["findingsPerRule"]
    assert admin_db.command(state) == before
    status = admin_db.command("SELECT status FROM Alert WHERE alertId = :id", {"id": alert})
    assert status == [{"status": "REVIEWED"}]


def test_rules_can_be_tuned_by_an_administrator_only(seeded, sign_in, events):
    admin, me = sign_in(Role.ADMINISTRATOR)
    investigator, _ = sign_in(Role.INVESTIGATOR)
    url = "/api/v1/risk/rules"
    assert {rule["ruleId"] for rule in investigator.get(url).json()} == set(RULES_BY_ID)
    assert investigator.patch(f"{url}/R04", json={"points": 1}).status_code == 403
    assert investigator.post("/api/v1/risk/runs").status_code == 403

    before = seeded["findingsPerRule"]["R04"]
    try:
        changed = admin.patch(f"{url}/R04", json={"parameters": {"minAmount": 50_000}})
        assert changed.json()["parameters"] == {"minAmount": 50_000}
        assert admin.post("/api/v1/risk/runs").json()["findingsPerRule"]["R04"] < before
        admin.patch(f"{url}/R04", json={"enabled": False})
        assert "R04" not in admin.post("/api/v1/risk/runs").json()["findingsPerRule"]
    finally:
        admin.patch(f"{url}/R04", json={"enabled": True, "parameters": {"minAmount": 10_000}})
        assert admin.post("/api/v1/risk/runs").json()["findingsPerRule"]["R04"] == before
    assert len(events("RISK_RULE_CHANGED", me["email"])) == 3


@pytest.mark.parametrize(
    ("rule", "body", "status"),
    [
        ("R99", {"points": 5}, 404),
        ("R04", {"points": 101}, 422),
        ("R04", {"parameters": {"unknown": 5}}, 422),
        ("R04", {"parameters": {"minAmount": 0}}, 422),
        ("R10", {"parameters": {"maxAccounts": 50}}, 422),
    ],
)
def test_invalid_rule_changes_are_refused(seeded, sign_in, rule, body, status):
    admin, _ = sign_in(Role.ADMINISTRATOR)
    assert admin.patch(f"/api/v1/risk/rules/{rule}", json=body).status_code == status
