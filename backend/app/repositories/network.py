"""Customers, accounts and transactions, and what the graph connects them to."""

import asyncio

from app.database.client import OrientDB, Row
from app.repositories.listing import Filter, fetch_page
from app.repositories.risk import RiskRepository

CUSTOMER = """customerId, fullName, email, riskLevel, riskScore, accountStatus, registrationDate,
    out('OWNS').size() AS accountCount"""
ACCOUNT = """accountId, accountNumber, accountType, currency, currentBalance, accountStatus, openedAt,
    lastActivityAt, riskScore, riskCategory, in('OWNS')[0].customerId AS customerId,
    in('OWNS')[0].fullName AS customerName"""
TRANSACTION = """transactionId, amount, currency, transactionType, transactionStatus, timestamp, channel,
    riskScore, riskCategory, in('INITIATED')[0].accountId AS senderAccount,
    out('RECEIVED_BY')[0].accountId AS receiverAccount, out('RECEIVED_BY')[0].merchantId AS merchantId,
    out('RECEIVED_BY')[0].merchantName AS merchantName"""
ALERT = "alertId, alertType, severity, status, riskScore, description, createdAt"
CASE = "caseId, title, priority, status, riskScore, createdAt"

# Sort names offered by the API, each mapped to SQL written here. The key makes the order stable.
CUSTOMER_ORDER = {
    "risk": "riskScore DESC, customerId",
    "name": "fullName, customerId",
    "newest": "registrationDate DESC, customerId",
}
ACCOUNT_ORDER = {
    "risk": "riskScore DESC, accountId",
    "balance": "currentBalance DESC, accountId",
    "activity": "lastActivityAt DESC, accountId",
}
TRANSACTION_ORDER = {
    "newest": "timestamp DESC, transactionId",
    "oldest": "timestamp, transactionId",
    "amount": "amount DESC, transactionId",
    "risk": "riskScore DESC, transactionId",
}
# Both sides of an account: INITIATED leads out of it, RECEIVED_BY leads into it.
MOVEMENTS = {
    "all": "both('INITIATED', 'RECEIVED_BY')",
    "out": "out('INITIATED')",
    "in": "in('RECEIVED_BY')",
}


class NetworkRepository:
    def __init__(self, db: OrientDB):
        self.db, self.risk = db, RiskRepository(db)

    async def _all(self, key: str, *queries: str) -> list[list[Row]]:
        return await asyncio.gather(*[self.db.query(sql, {"id": key}) for sql in queries])

    # ---- customers

    async def customers(self, chosen: Filter, sort: str, page: int, size: int) -> tuple[list[Row], int]:
        return await fetch_page(self.db, CUSTOMER, "Customer", chosen, CUSTOMER_ORDER[sort], page, size)

    async def customer(self, key: str) -> Row | None:
        me = "FROM Customer WHERE customerId = :id"
        (
            profile,
            accounts,
            devices,
            addresses,
            associates,
            sharing,
            alerts,
            account_alerts,
        ) = await self._all(
            key,
            f"SELECT {CUSTOMER}, phone, nationalIdReference, dateOfBirth {me}",
            f"SELECT {ACCOUNT} FROM (SELECT expand(out('OWNS')) {me}) ORDER BY accountId",
            f"""SELECT deviceId, deviceType, operatingSystem, browser, lastSeen,
                in('USES_DEVICE').size() AS customerCount
                FROM (SELECT expand(out('USES_DEVICE')) {me}) ORDER BY deviceId""",
            f"""SELECT ipId, ipAddress, country, city, isProxy, lastSeen,
                in('ACCESSED_FROM').size() AS customerCount
                FROM (SELECT expand(out('ACCESSED_FROM')) {me}) ORDER BY ipId""",
            f"""SELECT out.customerId AS fromId, out.fullName AS fromName, in.customerId AS toId,
                in.fullName AS toName, relationshipType, confidence
                FROM (SELECT expand(bothE('ASSOCIATED_WITH')) {me})""",
            # Two steps through the graph: to the devices, and back to everyone who uses them.
            f"""SELECT customerId, fullName, count(*) AS sharedDevices
                FROM (SELECT expand(out('USES_DEVICE').in('USES_DEVICE')) {me})
                WHERE customerId <> :id GROUP BY customerId, fullName ORDER BY customerId""",
            f"SELECT {ALERT} FROM (SELECT expand(out('GENERATED_ALERT')) {me})",
            f"SELECT {ALERT} FROM (SELECT expand(out('OWNS').out('GENERATED_ALERT')) {me})",
        )
        if not profile:
            return None
        merged = {alert["alertId"]: alert for alert in alerts + account_alerts}
        return {
            **profile[0],
            "accounts": accounts,
            "devices": devices,
            "addresses": addresses,
            "associates": [
                {
                    "customerId": row["toId"] if row["fromId"] == key else row["fromId"],
                    "fullName": row["toName"] if row["fromId"] == key else row["fromName"],
                    "relationshipType": row["relationshipType"],
                    "confidence": row["confidence"],
                }
                for row in associates
            ],
            "deviceSharers": sharing,
            "alerts": sorted(merged.values(), key=lambda alert: (-alert["riskScore"], alert["alertId"])),
            "investigations": await self.cases_of(list(merged)),
            "assessment": await self.risk.assessment("Customer", key),
        }

    async def cases_of(self, alert_ids: list[str]) -> list[Row]:
        if not alert_ids:
            return []
        rows = await self.db.query(
            f"""SELECT {CASE} FROM (SELECT expand(out('INVESTIGATED_IN')) FROM Alert WHERE alertId IN :ids)
                ORDER BY createdAt DESC, caseId""",
            {"ids": alert_ids},
        )
        return list({row["caseId"]: row for row in rows}.values())

    async def customer_transactions(self, key: str, page: int, size: int) -> tuple[list[Row], int]:
        # asSet: a transfer between two accounts of the same customer must appear once.
        source = f"(SELECT expand(out('OWNS').{MOVEMENTS['all']}.asSet()) FROM Customer WHERE customerId = :id)"
        chosen = Filter(params={"id": key})
        return await fetch_page(self.db, TRANSACTION, source, chosen, TRANSACTION_ORDER["newest"], page, size)

    # ---- accounts

    async def accounts(self, chosen: Filter, sort: str, page: int, size: int) -> tuple[list[Row], int]:
        return await fetch_page(self.db, ACCOUNT, "Account", chosen, ACCOUNT_ORDER[sort], page, size)

    async def account(self, key: str) -> Row | None:
        me = "FROM Account WHERE accountId = :id"
        totals = "count(*) AS transactions, sum(amount) AS total, max(amount) AS largest"
        profile, sent, received, outgoing, incoming, alerts = await self._all(
            key,
            f"SELECT {ACCOUNT}, openingBalance {me}",
            f"""SELECT {totals} FROM (SELECT expand({MOVEMENTS["out"]}) {me})
                WHERE transactionStatus = 'COMPLETED'""",
            f"""SELECT {totals} FROM (SELECT expand({MOVEMENTS["in"]}) {me})
                WHERE transactionStatus = 'COMPLETED'""",
            f"""SELECT in.accountId AS accountId, in.in('OWNS')[0].fullName AS customerName,
                in.riskScore AS riskScore, transferCount, totalAmount, lastTransferAt
                FROM (SELECT expand(outE('TRANSFERS_TO')) {me})""",
            f"""SELECT out.accountId AS accountId, out.in('OWNS')[0].fullName AS customerName,
                out.riskScore AS riskScore, transferCount, totalAmount, lastTransferAt
                FROM (SELECT expand(inE('TRANSFERS_TO')) {me})""",
            f"SELECT {ALERT} FROM (SELECT expand(out('GENERATED_ALERT')) {me}) ORDER BY riskScore DESC, alertId",
        )
        if not profile:
            return None
        connected = [{**row, "direction": "out"} for row in outgoing]
        connected += [{**row, "direction": "in"} for row in incoming]
        return {
            **profile[0],
            "sent": sent[0],
            "received": received[0],
            "connectedAccounts": sorted(connected, key=lambda row: -row["totalAmount"]),
            "alerts": alerts,
            "investigations": await self.cases_of([alert["alertId"] for alert in alerts]),
            "assessment": await self.risk.assessment("Account", key),
        }

    async def account_transactions(self, key: str, direction: str, page: int, size: int) -> tuple[list[Row], int]:
        source = f"(SELECT expand({MOVEMENTS[direction]}.asSet()) FROM Account WHERE accountId = :id)"
        chosen = Filter(params={"id": key})
        return await fetch_page(self.db, TRANSACTION, source, chosen, TRANSACTION_ORDER["newest"], page, size)

    async def account_activity(self, key: str) -> list[Row]:
        """Completed money in and out per day."""
        daily = """SELECT day, count(*) AS transactions, sum(amount) AS total FROM (
                SELECT timestamp.format('yyyy-MM-dd') AS day, amount
                FROM (SELECT expand({movements}) FROM Account WHERE accountId = :id)
                WHERE transactionStatus = 'COMPLETED') GROUP BY day"""
        sent, received = await self._all(
            key, daily.format(movements=MOVEMENTS["out"]), daily.format(movements=MOVEMENTS["in"])
        )
        days: dict[str, Row] = {}
        for name, rows in (("sent", sent), ("received", received)):
            for row in rows:
                day = days.setdefault(row["day"], {"day": row["day"], "sent": 0, "received": 0, "transactions": 0})
                day[name] = row["total"]
                day["transactions"] += row["transactions"]
        return [days[day] for day in sorted(days)]

    # ---- transactions

    async def transactions(self, chosen: Filter, sort: str, page: int, size: int) -> tuple[list[Row], int]:
        order = TRANSACTION_ORDER[sort]
        return await fetch_page(self.db, TRANSACTION, "Transaction", chosen, order, page, size)

    async def transaction(self, key: str) -> Row | None:
        me = "FROM Transaction WHERE transactionId = :id"
        profile, sender, receiver, alerts = await self._all(
            key,
            f"SELECT {TRANSACTION}, description, metadata {me}",
            f"SELECT {ACCOUNT} FROM (SELECT expand(in('INITIATED')) {me})",
            f"SELECT {ACCOUNT} FROM (SELECT expand(out('RECEIVED_BY')) {me}) WHERE accountId IS NOT NULL",
            f"SELECT {ALERT} FROM (SELECT expand(out('GENERATED_ALERT')) {me}) ORDER BY riskScore DESC, alertId",
        )
        if not profile:
            return None
        return {
            **profile[0],
            "sender": sender[0] if sender else None,
            "receiver": receiver[0] if receiver else None,
            "alerts": alerts,
            "investigations": await self.cases_of([alert["alertId"] for alert in alerts]),
            "assessment": await self.risk.assessment("Transaction", key),
        }
