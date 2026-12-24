import asyncio
from collections import defaultdict
from datetime import datetime, timedelta

from app.database.client import OrientDB, Row
from app.repositories.cases import CaseRepository
from app.repositories.listing import Filter

CATEGORIES = ("LOW", "MEDIUM", "HIGH", "CRITICAL")
STATUSES = ("OPEN", "UNDER_REVIEW", "ESCALATED", "RESOLVED", "CLOSED")
ACTIVE = ("OPEN", "UNDER_REVIEW", "ESCALATED")


class DashboardRepository:
    """Every figure is counted in OrientDB when the page is opened; nothing is stored or cached."""

    def __init__(self, db: OrientDB):
        self.db, self.cases = db, CaseRepository(db)

    async def overview(self, days: int) -> Row:
        # The period ends with the newest transaction, because the dataset does not end today.
        # Sorted by the index on timestamp, this reads one record; max() would read them all.
        latest = await self.db.query("SELECT timestamp AS at FROM Transaction ORDER BY timestamp DESC LIMIT 1")
        end = datetime.fromisoformat(latest[0]["at"]) if latest and latest[0]["at"] else datetime(2026, 1, 1)
        since = (end - timedelta(days=days - 1)).strftime("%Y-%m-%d 00:00:00")
        in_period = "transactionStatus = 'COMPLETED' AND timestamp >= :since"
        day = "timestamp.format('yyyy-MM-dd')"
        queries = {
            "customers": "SELECT riskLevel AS category, count(*) AS n FROM Customer GROUP BY riskLevel",
            "accounts": "SELECT riskCategory AS category, count(*) AS n FROM Account GROUP BY riskCategory",
            "transactions": "SELECT count(*) AS n FROM Transaction",
            "volume": "SELECT sum(amount) AS total FROM Transaction WHERE transactionStatus = 'COMPLETED'",
            "cases": "SELECT status, count(*) AS n FROM Investigation GROUP BY status",
            "alerts": """SELECT alertType, severity, status, count(*) AS n
                FROM Alert GROUP BY alertType, severity, status""",
            "activity": f"""SELECT day, count(*) AS transactions, sum(amount) AS volume, sum(flag) AS flagged
                FROM (SELECT {day} AS day, amount, if(eval('riskScore > 0'), 1, 0) AS flag
                FROM Transaction WHERE {in_period}) GROUP BY day""",
        }
        params = {"since": since}
        results, (recent_cases, _), (recent_alerts, _) = await asyncio.gather(
            asyncio.gather(*[self.db.query(sql, params if ":since" in sql else {}) for sql in queries.values()]),
            self.cases.cases(Filter(), "newest", 1, 6),
            self.cases.alerts(Filter(), "newest", 1, 6),
        )
        data = dict(zip(queries, results, strict=True))

        customers = {row["category"]: row["n"] for row in data["customers"]}
        accounts = defaultdict(int)
        for row in data["accounts"]:
            accounts[row["category"] or "LOW"] += row["n"]
        cases = {row["status"]: row["n"] for row in data["cases"]}
        rules: dict[str, Row] = {}
        for row in data["alerts"]:
            rule = rules.setdefault(row["alertType"], {"alertType": row["alertType"], "open": 0, "resolved": 0})
            rule["resolved" if row["status"] == "RESOLVED" else "open"] += row["n"]

        activity = {row["day"]: row for row in data["activity"]}
        period = [(end - timedelta(days=back)).strftime("%Y-%m-%d") for back in reversed(range(days))]
        return {
            "totals": {
                "customers": sum(customers.values()),
                "accounts": sum(accounts.values()),
                "transactions": data["transactions"][0]["n"],
                "volume": (data["volume"][0]["total"] if data["volume"] else 0) or 0,
                "activeInvestigations": sum(cases.get(status, 0) for status in ACTIVE),
                "highRiskAlerts": sum(
                    row["n"]
                    for row in data["alerts"]
                    if row["severity"] in ("HIGH", "CRITICAL") and row["status"] != "RESOLVED"
                ),
                "suspiciousAccounts": accounts["HIGH"] + accounts["CRITICAL"],
            },
            "riskDistribution": [
                {"category": name, "customers": customers.get(name, 0), "accounts": accounts[name]}
                for name in CATEGORIES
            ],
            "activity": [
                {
                    "day": name,
                    "transactions": activity.get(name, {}).get("transactions", 0),
                    "volume": activity.get(name, {}).get("volume", 0),
                    "flagged": activity.get(name, {}).get("flagged", 0),
                }
                for name in period
            ],
            "alertsByType": sorted(rules.values(), key=lambda row: (-row["open"], row["alertType"])),
            "casesByStatus": [{"status": name, "cases": cases.get(name, 0)} for name in STATUSES],
            "recentInvestigations": recent_cases,
            "recentAlerts": recent_alerts,
        }

    async def search(self, text: str) -> list[Row]:
        """At most five records of each kind whose id or name contains the text."""
        sources = {
            "customer": ("Customer", "customerId", "fullName", "email", ("customerId", "fullName", "email")),
            "account": ("Account", "accountId", "accountNumber", "accountType", ("accountId", "accountNumber")),
            "transaction": ("Transaction", "transactionId", "transactionType", "timestamp", ("transactionId",)),
            "alert": ("Alert", "alertId", "alertType", "severity", ("alertId", "alertType")),
            "case": ("Investigation", "caseId", "title", "status", ("caseId", "title")),
        }
        chosen = {kind: Filter().search(text, *source[4]) for kind, source in sources.items()}
        results = await asyncio.gather(
            *[
                self.db.query(
                    f"""SELECT {key} AS id, {title} AS title, {detail} AS detail
                    FROM {name}{chosen[kind].where} ORDER BY {key} LIMIT 5""",
                    chosen[kind].params,
                )
                for kind, (name, key, title, detail, _) in sources.items()
            ]
        )
        return [{"kind": kind, **row} for kind, rows in zip(sources, results, strict=True) for row in rows]
