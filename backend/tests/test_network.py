"""Customer, account and transaction routes, compared with the generated data itself."""

import pytest

from app.schemas.users import Role

API = "/api/v1"


@pytest.fixture
def client(seeded, sign_in):
    return sign_in(Role.AUDITOR)[0]


@pytest.fixture(scope="module")
def facts(dataset):
    """Plain look-ups built from the generator's edges."""

    class Facts:
        rows = {
            key: {row[key]: row for row in dataset.vertices[name]}
            for name, key in (("Account", "accountId"), ("Transaction", "transactionId"), ("Customer", "customerId"))
        }
        owner = {end: start for name, start, end, _ in dataset.edges if name == "OWNS"}
        sender = {end: start for name, start, end, _ in dataset.edges if name == "INITIATED"}
        receiver = {start: end for name, start, end, _ in dataset.edges if name == "RECEIVED_BY"}

        def movements(self, accounts):
            return {t for t in self.rows["transactionId"] if {self.sender.get(t), self.receiver.get(t)} & set(accounts)}

    return Facts()


@pytest.mark.parametrize("path", ["customers", "customers/x", "accounts", "transactions", "risk/rules"])
def test_a_login_is_required(anonymous, path):
    assert anonymous.get(f"{API}/{path}").status_code == 401


@pytest.mark.parametrize("path", ["customers/x", "accounts/x", "transactions/x"])
def test_unknown_records(client, path):
    assert client.get(f"{API}/{path}").status_code == 404


def test_customer_list(client, dataset):
    page = client.get(f"{API}/customers", params={"pageSize": 100}).json()
    assert page["total"] == len(dataset.vertices["Customer"])
    scores = [row["riskScore"] for row in page["items"]]
    assert scores == sorted(scores, reverse=True) and scores[0] >= 75
    critical = client.get(f"{API}/customers", params={"riskLevel": "CRITICAL"}).json()
    assert 0 < critical["total"] < 100
    name = dataset.vertices["Customer"][0]["fullName"]
    expected = sum(name.lower() in row["fullName"].lower() for row in dataset.vertices["Customer"])
    assert client.get(f"{API}/customers", params={"search": name.upper()}).json()["total"] == expected


def test_customer_detail(client, dataset, facts):
    members = next(case["subjects"] for case in dataset.planted if case["rule"] == "R01")
    customer = client.get(f"{API}/customers/{members[0]}").json()
    owned = sorted(account for account, owner in facts.owner.items() if owner == members[0])
    assert [account["accountId"] for account in customer["accounts"]] == owned
    assert {row["customerId"] for row in customer["deviceSharers"]} >= set(members[1:])
    assert any(device["customerCount"] == len(members) for device in customer["devices"])
    assert "Shared device" in [alert["alertType"] for alert in customer["alerts"]]
    indicators = customer["assessment"]["indicators"]
    assert customer["riskScore"] == min(100, sum(item["points"] for item in indicators))
    assert members[1] in next(item for item in indicators if item["rule"] == "R01")["explanations"][0]


def test_customer_transactions_list_each_one_once(client, facts):
    # A customer who moved money between two accounts of their own is the interesting case.
    own = [t for t, s in facts.sender.items() if facts.receiver.get(t) in facts.owner]
    internal = [t for t in own if facts.owner[facts.sender[t]] == facts.owner[facts.receiver[t]]]
    customer = facts.owner[facts.sender[internal[0]]] if internal else facts.owner["A-00001"]
    accounts = [account for account, owner in facts.owner.items() if owner == customer]
    page = client.get(f"{API}/customers/{customer}/transactions", params={"pageSize": 100}).json()
    keys = [row["transactionId"] for row in page["items"]]
    assert len(keys) == len(set(keys)) == page["total"]
    assert set(keys) == facts.movements(accounts)


def test_account_detail_and_history(client, dataset, facts):
    key = next(case["subjects"][0] for case in dataset.planted if case["rule"] == "R07")
    account = client.get(f"{API}/accounts/{key}").json()
    assert account["customerId"] == facts.owner[key]
    opening, sent, received = account["openingBalance"], account["sent"]["total"], account["received"]["total"]
    assert opening - sent + received == pytest.approx(account["currentBalance"], abs=0.005)
    assert {"in", "out"} == {row["direction"] for row in account["connectedAccounts"]}

    url = f"{API}/accounts/{key}/transactions"
    outgoing = client.get(url, params={"direction": "out", "pageSize": 100}).json()
    incoming = client.get(url, params={"direction": "in", "pageSize": 100}).json()
    assert {row["transactionId"] for row in outgoing["items"]} == {t for t, s in facts.sender.items() if s == key}
    assert {row["transactionId"] for row in incoming["items"]} == {t for t, r in facts.receiver.items() if r == key}
    days = client.get(f"{API}/accounts/{key}/activity").json()
    assert sum(day["sent"] for day in days) == pytest.approx(sent, abs=0.005)
    assert [day["day"] for day in days] == sorted(day["day"] for day in days)


def test_account_search_by_owner_name(client, facts):
    owner = facts.rows["customerId"][facts.owner["A-00007"]]["fullName"]
    page = client.get(f"{API}/accounts", params={"search": owner, "pageSize": 100}).json()
    assert "A-00007" in [row["accountId"] for row in page["items"]]
    assert {row["customerName"] for row in page["items"]} == {owner}


def test_transaction_filters(client, dataset):
    query = {
        "minAmount": 100,
        "maxAmount": 500,
        "since": "2026-07-01T00:00:00Z",
        "until": "2026-08-01T00:00:00Z",
        "status": "COMPLETED",
        "transactionType": "PAYMENT",
        "sort": "amount",
        "pageSize": 100,
    }
    page = client.get(f"{API}/transactions", params=query).json()
    expected = [
        row["amount"]
        for row in dataset.vertices["Transaction"]
        if 100 <= row["amount"] <= 500
        and "2026-07-01 00:00:00" <= row["timestamp"] <= "2026-08-01 00:00:00"
        and (row["transactionStatus"], row["transactionType"]) == ("COMPLETED", "PAYMENT")
    ]
    assert page["total"] == len(expected) > 0
    assert [row["amount"] for row in page["items"]] == sorted(expected, reverse=True)[:100]


@pytest.mark.parametrize(
    "query",
    [
        {"minAmount": 5, "maxAmount": 1},
        {"since": "2026-08-01T00:00:00Z", "until": "2026-07-01T00:00:00Z"},
        {"since": "2026-08-01"},
        {"sort": "amount; DROP CLASS Customer"},
        {"minAmount": "abc"},
    ],
)
def test_invalid_filters_are_refused(client, query):
    assert client.get(f"{API}/transactions", params=query).status_code == 422


def test_transaction_detail(client, dataset, facts):
    payment = next(row for row in dataset.vertices["Transaction"] if row["transactionType"] == "PAYMENT")
    detail = client.get(f"{API}/transactions/{payment['transactionId']}").json()
    assert detail["sender"]["accountId"] == facts.sender[payment["transactionId"]]
    assert detail["receiver"] is None and detail["merchantId"].startswith("M-")
    assert detail["metadata"] == payment["metadata"]

    ring = client.get(f"{API}/transactions", params={"sort": "risk", "pageSize": 1}).json()["items"][0]
    flagged = client.get(f"{API}/transactions/{ring['transactionId']}").json()
    assert flagged["alerts"] and flagged["assessment"]["score"] == flagged["riskScore"] >= 40


def test_deposit_has_no_sender(client, dataset):
    deposit = next(row for row in dataset.vertices["Transaction"] if row["transactionType"] == "DEPOSIT")
    detail = client.get(f"{API}/transactions/{deposit['transactionId']}").json()
    assert detail["sender"] is None and detail["receiver"] is not None
