"""Alerts, investigations, dashboard, search and the audit report."""

import csv
import io
import uuid

import pytest
from conftest import PASSWORD

from app.schemas.users import Role

API = "/api/v1"
TEXT = "Money came back within a day."


@pytest.fixture
def worker(seeded, sign_in):
    return sign_in(Role.INVESTIGATOR)


@pytest.fixture
def make_alert(seeded, admin_db):
    """A new alert raised by the given account."""

    def make(account: str = "A-00001", score: int = 40) -> str:
        key = f"T-{uuid.uuid4().hex[:10]}"
        admin_db.command(
            """INSERT INTO Alert SET alertId = :id, alertType = 'Test', severity = 'HIGH', description = 'Test alert',
                status = 'NEW', riskScore = :score, createdAt = sysdate(), details = {'rule': 'R10'}""",
            {"id": key, "score": score},
        )
        admin_db.command(
            """CREATE EDGE GENERATED_ALERT FROM (SELECT FROM Account WHERE accountId = :account)
                TO (SELECT FROM Alert WHERE alertId = :id)""",
            {"account": account, "id": key},
        )
        return key

    return make


@pytest.fixture
def investigator(admin_db):
    key = f"I-{uuid.uuid4().hex[:8]}"
    admin_db.command(
        "CREATE VERTEX Investigator SET investigatorId = :id, name = :id, email = :mail, status = 'ACTIVE'",
        {"id": key, "mail": f"{key}@example.com"},
    )
    return key


@pytest.fixture
def make_case(worker, make_alert):
    def make(**changes) -> dict:
        body = {"title": "Test case", "description": TEXT, "priority": "HIGH", "alertIds": [make_alert()], **changes}
        response = worker[0].post(f"{API}/investigations", json=body)
        assert response.status_code == 201, response.text
        return response.json()

    return make


def move(client, case, status, **more):
    return client.patch(f"{API}/investigations/{case['caseId']}", json={"status": status, **more})


def alert_status(client, key):
    return client.get(f"{API}/alerts/{key}").json()["status"]


@pytest.mark.parametrize("path", ["alerts", "investigations", "investigators", "dashboard", "search?q=ali"])
def test_a_login_is_required(anonymous, path):
    assert anonymous.get(f"{API}/{path}").status_code == 401


def test_an_auditor_reads_but_changes_nothing(sign_in, make_case):
    case, (auditor, _) = make_case(), sign_in(Role.AUDITOR)
    alert, url = case["alerts"][0]["alertId"], f"{API}/investigations/{case['caseId']}"
    assert auditor.get(url).status_code == auditor.get(f"{API}/alerts/{alert}").status_code == 200
    refused = [
        auditor.post(f"{API}/investigations", json={}),
        auditor.patch(url, json={"priority": "LOW"}),
        auditor.post(f"{url}/notes", json={"text": TEXT}),
        auditor.post(f"{url}/evidence", json={}),
        auditor.post(f"{url}/alerts", json={"alertIds": ["x"]}),
        auditor.patch(f"{API}/alerts/{alert}", json={"status": "REVIEWED"}),
    ]
    assert [response.status_code for response in refused] == [403] * 6


def test_a_new_case_links_its_alerts_and_people(worker, make_case, make_alert, investigator, dataset, events):
    client, me = worker
    keys = [make_alert("A-00001", 30), make_alert("A-00002", 60)]
    case = make_case(alertIds=keys, investigatorId=investigator)
    assert (case["status"], case["riskScore"], case["investigatorId"]) == ("OPEN", 60, investigator)
    assert {alert["alertId"] for alert in case["alerts"]} == set(keys)
    assert {account["accountId"] for account in case["accounts"]} == {"A-00001", "A-00002"}
    assert [alert_status(client, key) for key in keys] == ["LINKED", "LINKED"]
    assert [event["details"]["caseId"] for event in events("CASE_CREATED", me["email"])] == [case["caseId"]]
    second = make_case()
    assert int(second["caseId"][5:]) == int(case["caseId"][5:]) + 1


def test_an_alert_belongs_to_one_case_only(worker, make_case, make_alert):
    client, _ = worker
    case = make_case()
    taken = case["alerts"][0]["alertId"]
    body = {"title": "Second", "description": TEXT, "priority": "LOW", "alertIds": [taken]}
    assert client.post(f"{API}/investigations", json=body).status_code == 409
    body["alertIds"] = ["missing"]
    assert client.post(f"{API}/investigations", json=body).status_code == 404
    body |= {"alertIds": [make_alert()], "investigatorId": "nobody"}
    assert client.post(f"{API}/investigations", json=body).status_code == 422
    assert client.patch(f"{API}/alerts/{taken}", json={"status": "REVIEWED"}).status_code == 409


def test_the_life_of_a_case(worker, make_case, events):
    client, me = worker
    case = make_case()
    alert = case["alerts"][0]["alertId"]
    assert case["nextStatuses"] == ["UNDER_REVIEW"]
    assert move(client, case, "CLOSED").status_code == 409
    assert move(client, case, "UNDER_REVIEW").status_code == 200
    assert move(client, case, "ESCALATED").status_code == 200
    assert move(client, case, "RESOLVED").status_code == 422, "a resolution is required"
    done = move(client, case, "RESOLVED", resolution="Explained by documents").json()
    assert (done["resolution"], alert_status(client, alert)) == ("Explained by documents", "RESOLVED")
    url = f"{API}/investigations/{case['caseId']}"
    assert client.post(f"{url}/notes", json={"text": TEXT}).status_code == 409
    assert client.patch(url, json={"priority": "LOW"}).status_code == 409

    again = move(client, case, "UNDER_REVIEW").json()
    assert (again["resolution"], alert_status(client, alert)) == (None, "LINKED")
    assert any("Explained by documents" in entry["text"] for entry in again["timeline"])
    move(client, case, "RESOLVED", resolution="Confirmed again")
    closed = move(client, case, "CLOSED").json()
    assert closed["nextStatuses"] == [] and alert_status(client, alert) == "RESOLVED"
    assert move(client, case, "UNDER_REVIEW").status_code == 409
    steps = [entry["text"] for entry in reversed(closed["timeline"]) if entry["kind"] == "STATUS"]
    assert sorted(steps) == sorted(
        f"Status: {name}"
        for name in ("Open", "Under review", "Escalated", "Resolved", "Under review", "Resolved", "Closed")
    )
    assert len(events("CASE_UPDATED", me["email"])) == 6


def test_assignment_priority_notes_evidence_and_more_alerts(worker, make_case, make_alert, investigator, admin_db):
    client, me = worker
    case = make_case(investigatorId=investigator)
    url = f"{API}/investigations/{case['caseId']}"
    other = f"{investigator}-b"
    admin_db.command(
        "CREATE VERTEX Investigator SET investigatorId = :id, name = 'Other', email = :id, status = 'ACTIVE'",
        {"id": other},
    )
    changed = client.patch(url, json={"investigatorId": other, "priority": "CRITICAL"}).json()
    assert (changed["investigatorName"], changed["priority"]) == ("Other", "CRITICAL")
    edges = admin_db.command(
        "SELECT in.investigatorId AS i FROM ASSIGNED_TO WHERE out.caseId = :c", {"c": case["caseId"]}
    )
    assert edges == [{"i": other}], "the earlier assignment is gone"

    client.post(f"{url}/notes", json={"text": "Called the bank."})
    item = {"evidenceType": "DOCUMENT", "description": "Signed statement", "source": "Branch 4"}
    assert client.post(f"{url}/evidence", json=item).status_code == 201
    extra = make_alert("A-00003", 90)
    final = client.post(f"{url}/alerts", json={"alertIds": [extra]}).json()
    assert (final["riskScore"], final["alertCount"]) == (90, 2)
    assert [item["source"] for item in final["evidence"]] == ["Branch 4"]
    notes = [entry for entry in final["timeline"] if entry["kind"] == "NOTE"]
    assert [(note["text"], note["by"]) for note in notes] == [("Called the bank.", me["email"])]
    times = [entry["at"] for entry in final["timeline"]]
    assert times == sorted(times, reverse=True)


def test_an_alert_can_be_reviewed_and_resolved_on_its_own(worker, make_alert, events):
    client, me = worker
    url = f"{API}/alerts/{make_alert()}"
    assert client.patch(url, json={"status": "REVIEWED"}).json()["status"] == "REVIEWED"
    assert client.patch(url, json={"status": "RESOLVED"}).status_code == 422
    done = client.patch(url, json={"status": "RESOLVED", "resolution": "Known salary payment"}).json()
    assert (done["status"], done["details"]["resolution"]) == ("RESOLVED", "Known salary payment")
    assert done["details"]["rule"] == "R10", "the rule's own details stay"
    reopened = client.patch(url, json={"status": "NEW"}).json()
    assert "resolution" not in reopened["details"]
    assert len(events("ALERT_STATUS_CHANGED", me["email"])) == 3


def test_alert_lists(worker):
    client, _ = worker
    rank = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    page = client.get(f"{API}/alerts", params={"pageSize": 100}).json()
    ranks = [rank.index(row["severity"]) for row in page["items"]]
    assert ranks == sorted(ranks, reverse=True) and len(set(ranks)) > 1
    free = client.get(f"{API}/alerts", params={"unassigned": True, "rule": "R04", "pageSize": 100}).json()
    assert free["total"] > 0
    assert all(row["rule"] == "R04" and row["caseId"] is None for row in free["items"])
    assert client.get(f"{API}/alerts", params={"rule": "x' OR 1=1"}).status_code == 422


def test_case_lists(worker, make_case, investigator):
    client, _ = worker
    case = make_case(investigatorId=investigator, title="Unusual lighthouse")
    for query in ({"investigatorId": investigator}, {"search": "LIGHTHOUSE"}, {"search": investigator}):
        page = client.get(f"{API}/investigations", params=query).json()
        assert [row["caseId"] for row in page["items"]] == [case["caseId"]], query
    mine = next(i for i in client.get(f"{API}/investigators").json() if i["investigatorId"] == investigator)
    assert mine["openCases"] == 1


def test_dashboard_figures_match_the_data(worker, dataset, admin_db):
    client, _ = worker
    data = client.get(f"{API}/dashboard", params={"days": 30}).json()
    rows = dataset.vertices["Transaction"]
    done = [row for row in rows if row["transactionStatus"] == "COMPLETED"]
    totals = data["totals"]
    assert totals["customers"] == len(dataset.vertices["Customer"])
    assert totals["accounts"] == len(dataset.vertices["Account"])
    assert totals["transactions"] == len(rows)
    assert totals["volume"] == pytest.approx(sum(row["amount"] for row in done), abs=0.01)
    assert sum(row["customers"] for row in data["riskDistribution"]) == totals["customers"]
    assert sum(row["accounts"] for row in data["riskDistribution"]) == totals["accounts"]
    assert len(data["activity"]) == 30
    last = data["activity"][-1]
    of_day = [row for row in done if row["timestamp"].startswith(last["day"])]
    assert last["day"] == max(row["timestamp"] for row in rows)[:10]
    assert (last["transactions"], last["volume"]) == (
        len(of_day),
        pytest.approx(sum(row["amount"] for row in of_day), abs=0.01),
    )
    active = admin_db.command("SELECT count(*) AS n FROM Investigation WHERE status NOT IN ['RESOLVED', 'CLOSED']")
    assert totals["activeInvestigations"] == active[0]["n"]
    assert client.get(f"{API}/dashboard", params={"days": 5000}).status_code == 422


def test_global_search(worker, dataset):
    client, _ = worker
    hits = client.get(f"{API}/search", params={"q": "00007"}).json()
    assert {"customer", "account", "transaction"} <= {hit["kind"] for hit in hits}
    assert "C-00007" in [hit["id"] for hit in hits]
    assert client.get(f"{API}/search", params={"q": "a"}).status_code == 422
    assert client.get(f"{API}/search", params={"q": "' OR 1=1 --"}).json() == []


def test_audit_report(sign_in, admin_db, events):
    auditor, me = sign_in(Role.AUDITOR)
    admin_db.command(
        "INSERT INTO AuditEvent SET eventId = :id, eventType = 'TEST_REPORT', actor = '=1+1', occurredAt = sysdate()",
        {"id": uuid.uuid4().hex},
    )
    report = auditor.get(f"{API}/audit-events/report", params={"eventType": "TEST_REPORT"})
    rows = list(csv.reader(io.StringIO(report.text.lstrip("\ufeff"))))
    assert [row[1:3] for row in rows] == [["Event", "Actor"], ["TEST_REPORT", "'=1+1"]]
    assert events("AUDIT_REPORT_CREATED", me["email"]) == [{"details": {"events": 1, "matching": 1}}]
    assert "TEST_REPORT" in auditor.get(f"{API}/audit-events/types").json()
    assert sign_in(Role.INVESTIGATOR)[0].get(f"{API}/audit-events/report").status_code == 403


def test_investigator_logins_can_be_assigned_cases(sign_in):
    admin, _ = sign_in(Role.ADMINISTRATOR)
    email = f"{uuid.uuid4().hex[:10]}@example.com"

    def listed():
        return [row["name"] for row in admin.get(f"{API}/investigators").json() if row["email"] == email]

    body = {"fullName": "New Person", "email": email, "role": "AUDITOR", "password": PASSWORD}
    url = f"{API}/users/{admin.post(f'{API}/users', json=body).json()['userId']}"
    assert listed() == []
    admin.patch(url, json={"role": "INVESTIGATOR"})
    assert listed() == ["New Person"]
    admin.patch(url, json={"fullName": "Renamed Person"})
    assert listed() == ["Renamed Person"]
    admin.patch(url, json={"isActive": False})
    assert listed() == []
    admin.patch(url, json={"isActive": True})
    assert listed() == ["Renamed Person"]
