"""The ten detection rules. Each one reads facts from OrientDB and returns findings that say what
was seen and which records prove it. A finding is a reason to look closer, not proof of a crime.

MATCH describes structure only. Comparisons between steps stand in the outer WHERE, because
$matched inside a MATCH filter can refer to the wrong row in OrientDB 3.2.58."""

import hashlib
from collections import defaultdict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from app.database.client import OrientDB, Row

Parameters = dict[str, Any]
MONEY_OUT = "transactionType = 'TRANSFER' AND transactionStatus = 'COMPLETED' AND amount >= :minAmount"


@dataclass
class Finding:
    rule: str
    key: list[str]  # identifies the case, so a second run recognises it
    explanation: str
    activity_at: str | None = None
    customers: list[str] = field(default_factory=list)
    accounts: list[str] = field(default_factory=list)
    transactions: list[str] = field(default_factory=list)

    @property
    def alert_id(self) -> str:
        digest = hashlib.sha256("|".join([self.rule, *sorted(self.key)]).encode()).hexdigest()
        return f"AL-{self.rule}-{digest[:10]}"


@dataclass(frozen=True)
class Rule:
    id: str
    name: str
    description: str
    severity: str
    points: int
    parameters: Parameters
    detect: Callable[["Facts", Parameters], Awaitable[list[Finding]]]
    raises_alert: bool = True

    def as_record(self) -> Row:
        return {
            "ruleId": self.id,
            "name": self.name,
            "description": self.description,
            "severity": self.severity,
            "points": self.points,
            "enabled": True,
            "parameters": self.parameters,
        }


def money(value: float) -> str:
    return f"{value:,.2f} USD"


def moment(value: str) -> datetime:
    return datetime.strptime(value, "%Y-%m-%d %H:%M:%S")


class Facts:
    """Database access for one run. The transaction history is read once and shared."""

    def __init__(self, db: OrientDB):
        self.db = db
        self._history: list[Row] | None = None

    async def history(self) -> list[Row]:
        if self._history is None:
            self._history = await self.db.query(
                """SELECT transactionId AS id, amount, timestamp, transactionType AS type,
                    in('INITIATED')[0].accountId AS sender, out('RECEIVED_BY')[0].accountId AS receiver
                FROM Transaction WHERE transactionStatus = 'COMPLETED' ORDER BY timestamp, transactionId"""
            )
        return self._history

    async def sent_by_account(self, only_transfers: bool = False) -> dict[str, list[Row]]:
        result = defaultdict(list)
        for row in await self.history():
            if row["sender"] and (row["type"] == "TRANSFER" or not only_transfers):
                result[row["sender"]].append(row)
        return result


def busiest_window(rows: list[Row], length: timedelta) -> list[Row]:
    """The most rows that fall into any window of this length. Rows are sorted by time."""
    times = [moment(row["timestamp"]) for row in rows]
    best, start = (0, 0), 0
    for end in range(len(rows)):
        while times[end] - times[start] > length:
            start += 1
        if end + 1 - start > best[1] - best[0]:
            best = (start, end + 1)
    return rows[best[0] : best[1]]


# ---- identity


async def shared_device(facts: Facts, p: Parameters) -> list[Finding]:
    rows = await facts.db.query(
        """SELECT deviceId, deviceType, lastSeen, in('USES_DEVICE').customerId AS customers
        FROM Device WHERE in('USES_DEVICE').size() >= :minCustomers""",
        p,
    )
    return [
        Finding(
            "R01",
            [row["deviceId"]],
            f"{len(row['customers'])} customers use the same {row['deviceType'].lower()} {row['deviceId']}: "
            f"{', '.join(sorted(row['customers']))}.",
            row["lastSeen"],
            customers=sorted(row["customers"]),
        )
        for row in rows
    ]


async def shared_proxy(facts: Facts, p: Parameters) -> list[Finding]:
    rows = await facts.db.query(
        """SELECT ipId, ipAddress, lastSeen, in('ACCESSED_FROM').customerId AS customers
        FROM IPAddress WHERE isProxy = true AND in('ACCESSED_FROM').size() >= :minCustomers""",
        p,
    )
    return [
        Finding(
            "R02",
            [row["ipId"]],
            f"{len(row['customers'])} customers signed in through the same proxy {row['ipAddress']}: "
            f"{', '.join(sorted(row['customers']))}.",
            row["lastSeen"],
            customers=sorted(row["customers"]),
        )
        for row in rows
    ]


# ---- behaviour of one account over time


async def high_frequency(facts: Facts, p: Parameters) -> list[Finding]:
    findings = []
    for account, rows in (await facts.sent_by_account()).items():
        window = busiest_window(rows, timedelta(hours=p["windowHours"]))
        if len(window) >= p["minTransactions"]:
            findings.append(
                Finding(
                    "R03",
                    [account],
                    f"{account} sent {len(window)} transactions within {p['windowHours']} hours, starting "
                    f"{window[0]['timestamp']}. The limit is {p['minTransactions']}.",
                    window[-1]["timestamp"],
                    accounts=[account],
                    transactions=[row["id"] for row in window],
                )
            )
    return findings


async def large_amount(facts: Facts, p: Parameters) -> list[Finding]:
    return [
        Finding(
            "R04",
            [row["id"]],
            f"{row['sender']} sent {money(row['amount'])} in one {row['type'].lower()} ({row['id']}). "
            f"The limit is {money(p['minAmount'])}.",
            row["timestamp"],
            accounts=[row["sender"]],
            transactions=[row["id"]],
        )
        for row in await facts.history()
        if row["sender"] and row["amount"] >= p["minAmount"]
    ]


async def rapid_sequence(facts: Facts, p: Parameters) -> list[Finding]:
    findings = []
    for account, rows in (await facts.sent_by_account(only_transfers=True)).items():
        window = busiest_window(rows, timedelta(minutes=p["windowMinutes"]))
        if len(window) >= p["minTransfers"]:
            total = sum(row["amount"] for row in window)
            findings.append(
                Finding(
                    "R05",
                    [account],
                    f"{account} made {len(window)} transfers worth {money(total)} within "
                    f"{p['windowMinutes']} minutes, starting {window[0]['timestamp']}.",
                    window[-1]["timestamp"],
                    accounts=[account],
                    transactions=[row["id"] for row in window],
                )
            )
    return findings


async def dormant_account(facts: Facts, p: Parameters) -> list[Finding]:
    active = defaultdict(list)
    for row in await facts.history():
        for account in {row["sender"], row["receiver"]} - {None}:
            active[account].append(row)
    findings = []
    for account, rows in active.items():
        for before, after in zip(rows, rows[1:], strict=False):
            days = (moment(after["timestamp"]) - moment(before["timestamp"])).days
            if days >= p["minDays"] and after["sender"] == account and after["amount"] >= p["minAmount"]:
                findings.append(
                    Finding(
                        "R08",
                        [account, after["id"]],
                        f"{account} was inactive for {days} days and then sent {money(after['amount'])} "
                        f"({after['id']}).",
                        after["timestamp"],
                        accounts=[account],
                        transactions=[after["id"]],
                    )
                )
    return findings


# ---- movement of money through the graph


def _path_query(steps: int, closed: bool) -> str:
    """Account -> transfer -> account, repeated. A closed path ends at the account it started from."""
    pattern = "{class: Account, as: a0}"
    names = ["a0.accountId AS a0"]
    conditions = []
    for step in range(1, steps + 1):
        end = "{as: a0}" if closed and step == steps else f"{{class: Account, as: a{step}}}"
        # Starting at a transfer lets OrientDB begin with the index on Transaction.amount.
        pattern += f" -INITIATED-> {{class: Transaction, as: t{step}, where: ({MONEY_OUT})}} -RECEIVED_BY-> {end}"
        names += [
            f"t{step}.transactionId AS t{step}",
            f"t{step}.amount AS amount{step}",
            f"t{step}.timestamp AS at{step}",
            f"t{step}.timestamp.asLong() AS time{step}",
        ]
        if end != "{as: a0}":
            names.append(f"a{step}.accountId AS a{step}")
        if step > 1:
            conditions += [
                f"time{step} >= time{step - 1}",
                f"time{step} - time{step - 1} <= :maxGap",
                f"amount{step} <= amount{step - 1}",
                f"amount{step} >= amount{step - 1} * :minShare",
            ]
    accounts = range(steps if closed else steps + 1)
    conditions += [f"a{i} <> a{j}" for i in accounts for j in accounts if i < j]
    return f"SELECT FROM (MATCH {pattern} RETURN {', '.join(names)}) WHERE {' AND '.join(conditions)}"  # noqa: S608


def _path_parameters(p: Parameters) -> Row:
    return {
        "minAmount": p["minAmount"],
        "maxGap": p["maxGapHours"] * 3_600_000,
        "minShare": p["minPercentPassedOn"] / 100,
    }


async def transfer_chain(facts: Facts, p: Parameters) -> list[Finding]:
    rows = await facts.db.query(_path_query(3, closed=False), _path_parameters(p))
    # Three-transfer pieces that overlap belong to one longer chain.
    chains: list[dict[str, Row]] = []
    for row in rows:
        piece = {
            row[f"t{i}"]: {
                "time": row[f"time{i}"],
                "at": row[f"at{i}"],
                "amount": row[f"amount{i}"],
                "accounts": (row[f"a{i - 1}"], row[f"a{i}"]),
            }
            for i in (1, 2, 3)
        }
        for chain in [c for c in chains if c.keys() & piece.keys()]:
            piece.update(chain)
            chains.remove(chain)
        chains.append(piece)
    findings = []
    for chain in chains:
        steps = sorted(chain.items(), key=lambda item: item[1]["time"])
        accounts = list(dict.fromkeys(account for _, step in steps for account in step["accounts"]))
        first, last = steps[0][1], steps[-1][1]
        findings.append(
            Finding(
                "R06",
                [key for key, _ in steps],
                f"Money was passed on through {len(accounts)} accounts ({' > '.join(accounts)}): "
                f"{money(first['amount'])} at the start, {money(last['amount'])} at the end, with at most "
                f"{p['maxGapHours']} hours between steps.",
                last["at"],
                accounts=accounts,
                transactions=[key for key, _ in steps],
            )
        )
    return findings


async def back_and_forth(facts: Facts, p: Parameters) -> list[Finding]:
    rows = await facts.db.query(
        """SELECT FROM (
            MATCH {class: Account, as: a}.outE('TRANSFERS_TO')
                    {as: there, where: (transferCount >= :minEachWay)}.inV()
                {class: Account, as: b}.outE('TRANSFERS_TO')
                    {as: back, where: (transferCount >= :minEachWay)}.inV() {as: a}
            RETURN a.accountId AS first, b.accountId AS second, there.transferCount AS sent,
                back.transferCount AS returned, there.lastTransferAt AS lastSent,
                back.lastTransferAt AS lastReturned
        ) WHERE first < second""",
        p,
    )
    return [
        Finding(
            "R07",
            [row["first"], row["second"]],
            f"{row['first']} sent {row['sent']} transfers to {row['second']} and received {row['returned']} back. "
            f"The limit is {p['minEachWay']} in each direction.",
            max(row["lastSent"], row["lastReturned"]),
            accounts=[row["first"], row["second"]],
        )
        for row in rows
    ]


async def circular_transfers(facts: Facts, p: Parameters) -> list[Finding]:
    findings = []
    for length in range(3, p["maxAccounts"] + 1):
        for row in await facts.db.query(_path_query(length, closed=True), _path_parameters(p)):
            accounts = [row[f"a{i}"] for i in range(length)]
            transactions = [row[f"t{i}"] for i in range(1, length + 1)]
            findings.append(
                Finding(
                    "R10",
                    transactions,
                    f"{money(row['amount1'])} left {accounts[0]} and {money(row[f'amount{length}'])} came back "
                    f"through {' > '.join(accounts[1:])} between {row['at1']} and {row[f'at{length}']}.",
                    row[f"at{length}"],
                    accounts=accounts,
                    transactions=transactions,
                )
            )
    return findings


async def linked_to_flagged(facts: Facts, p: Parameters) -> list[Finding]:
    """Runs last. 'scores' holds the points from the other nine rules, so flags cannot spread further."""
    flagged = {account: score for account, score in p["scores"].items() if score >= p["minScore"]}
    if not flagged:
        return []
    rows = await facts.db.query(
        """SELECT accountId, both('TRANSFERS_TO').accountId AS partners FROM Account
        WHERE accountId IN :accounts""",
        {"accounts": sorted(flagged)},
    )
    partners = defaultdict(set)
    for row in rows:
        for partner in row["partners"]:
            if partner != row["accountId"]:
                partners[partner].add(row["accountId"])
    return [
        Finding(
            "R09",
            [account],
            f"{account} exchanged money with "
            + ", ".join(f"{other} (score {flagged[other]})" for other in sorted(others))
            + ".",
            accounts=[account],
        )
        for account, others in sorted(partners.items())
    ]


RULES = [
    Rule(
        "R01",
        "Shared device",
        "Several customers use one device.",
        "HIGH",
        25,
        {"minCustomers": 3},
        shared_device,
    ),
    Rule(
        "R02",
        "Shared proxy address",
        "Several customers sign in through one proxy address.",
        "HIGH",
        20,
        {"minCustomers": 3},
        shared_proxy,
    ),
    Rule(
        "R03",
        "High transaction frequency",
        "An account sends unusually many transactions within a day.",
        "MEDIUM",
        15,
        {"minTransactions": 10, "windowHours": 24},
        high_frequency,
    ),
    Rule(
        "R04",
        "Large transaction",
        "A single transaction reaches the reporting threshold.",
        "MEDIUM",
        15,
        {"minAmount": 10_000},
        large_amount,
    ),
    Rule(
        "R05",
        "Rapid transfer sequence",
        "An account makes many transfers within minutes.",
        "HIGH",
        20,
        {"minTransfers": 5, "windowMinutes": 30},
        rapid_sequence,
    ),
    Rule(
        "R06",
        "Transfer chain",
        "Most of an amount is passed on quickly through at least four accounts.",
        "HIGH",
        30,
        {"minAmount": 1000, "maxGapHours": 24, "minPercentPassedOn": 80},
        transfer_chain,
    ),
    Rule(
        "R07",
        "Back-and-forth transfers",
        "Two accounts repeatedly send money to each other.",
        "MEDIUM",
        15,
        {"minEachWay": 4},
        back_and_forth,
    ),
    Rule(
        "R08",
        "Dormant account reactivated",
        "A long inactive account suddenly sends a large amount.",
        "MEDIUM",
        20,
        {"minDays": 90, "minAmount": 3000},
        dormant_account,
    ),
    Rule(
        "R09",
        "Linked to a flagged account",
        "The account exchanged money with an account that scores high on the other rules.",
        "LOW",
        10,
        {"minScore": 75},
        linked_to_flagged,
        raises_alert=False,
    ),
    Rule(
        "R10",
        "Circular transfers",
        "Money returns to its starting account through others.",
        "CRITICAL",
        40,
        {"minAmount": 1000, "maxGapHours": 24, "minPercentPassedOn": 80, "maxAccounts": 4},
        circular_transfers,
    ),
]
RULES_BY_ID = {rule.id: rule for rule in RULES}
