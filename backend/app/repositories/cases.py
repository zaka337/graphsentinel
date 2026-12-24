"""Alerts and investigations, and the records they lead to."""

import asyncio

from app.database.client import OrientDB, Row
from app.repositories.audit import INSERT_AUDIT, AuditEntry
from app.repositories.listing import Filter, fetch_page
from app.repositories.network import ACCOUNT, ALERT, CUSTOMER, TRANSACTION

# LOW to CRITICAL as a number, so that lists can be sorted by it.
RANK = """if(eval("{0} = 'CRITICAL'"), 4, if(eval("{0} = 'HIGH'"), 3, if(eval("{0} = 'MEDIUM'"), 2, 1)))"""
ALERT_ROW = f"{ALERT}, details.rule AS rule, out('INVESTIGATED_IN')[0].caseId AS caseId"
CASE_ROW = """caseId, title, priority, status, riskScore, createdAt, updatedAt,
    out('ASSIGNED_TO')[0].investigatorId AS investigatorId, out('ASSIGNED_TO')[0].name AS investigatorName,
    in('INVESTIGATED_IN').size() AS alertCount"""
ALERT_SOURCE = f"(SELECT {ALERT_ROW}, {RANK.format('severity')} AS severityRank FROM Alert)"
CASE_SOURCE = f"(SELECT {CASE_ROW}, {RANK.format('priority')} AS priorityRank FROM Investigation)"

ALERT_ORDER = {
    "severity": "severityRank DESC, riskScore DESC, alertId",
    "risk": "riskScore DESC, alertId",
    "newest": "createdAt DESC, alertId",
    "oldest": "createdAt, alertId",
}
CASE_ORDER = {
    "newest": "createdAt DESC, caseId",
    "updated": "updatedAt DESC, caseId",
    "priority": "priorityRank DESC, riskScore DESC, caseId",
}

THIS_CASE = "(SELECT FROM Investigation WHERE caseId = :caseId)"


class CaseRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def _related(self, alerts: str, params: Row) -> dict[str, list[Row]]:
        """The customers, accounts and transactions behind the alerts that the subquery selects."""
        kinds = {
            "customers": ("Customer", CUSTOMER, "customerId"),
            "accounts": ("Account", ACCOUNT, "accountId"),
            "transactions": ("Transaction", TRANSACTION, "timestamp, transactionId"),
        }
        results = await asyncio.gather(
            *[
                self.db.query(
                    f"""SELECT {fields} FROM (
                        SELECT expand(record) FROM (
                            SELECT DISTINCT @rid AS record FROM (SELECT expand(in('GENERATED_ALERT')) FROM {alerts})
                            WHERE @class = '{name}')
                    ) ORDER BY {order}""",
                    params,
                )
                for name, fields, order in kinds.values()
            ]
        )
        return dict(zip(kinds, results, strict=True))

    # ---- alerts

    async def alerts(self, chosen: Filter, sort: str, page: int, size: int) -> tuple[list[Row], int]:
        return await fetch_page(self.db, "*", ALERT_SOURCE, chosen, ALERT_ORDER[sort], page, size)

    async def alert(self, key: str) -> Row | None:
        params = {"id": key}
        rows, related = await asyncio.gather(
            self.db.query(f"SELECT {ALERT_ROW}, details FROM Alert WHERE alertId = :id", params),
            self._related("(SELECT FROM Alert WHERE alertId = :id)", params),
        )
        return {**rows[0], **related} if rows else None

    async def alerts_by_id(self, keys: list[str]) -> list[Row]:
        return await self.db.query(f"SELECT {ALERT_ROW} FROM Alert WHERE alertId IN :ids", {"ids": keys})

    async def update_alert(self, key: str, status: str, details: Row, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                "UPDATE Alert SET status = :status, details = :details, updatedAt = sysdate() WHERE alertId = :id",
                INSERT_AUDIT,
            ],
            {"id": key, "status": status, "details": details, **audit.params()},
        )

    # ---- investigations

    async def investigators(self) -> list[Row]:
        return await self.db.query(
            """SELECT investigatorId, name, email, department,
                in('ASSIGNED_TO')[status IN ['OPEN', 'UNDER_REVIEW', 'ESCALATED']].size() AS openCases
            FROM Investigator WHERE status = 'ACTIVE' ORDER BY name"""
        )

    async def cases(self, chosen: Filter, sort: str, page: int, size: int) -> tuple[list[Row], int]:
        return await fetch_page(self.db, "*", CASE_SOURCE, chosen, CASE_ORDER[sort], page, size)

    async def case_head(self, key: str) -> Row | None:
        rows = await self.db.query(
            f"SELECT {CASE_ROW}, description, resolution, metadata FROM Investigation WHERE caseId = :id",
            {"id": key},
        )
        return rows[0] if rows else None

    async def case(self, key: str) -> Row | None:
        params, me = {"id": key}, "FROM Investigation WHERE caseId = :id"
        head, alerts, evidence, related = await asyncio.gather(
            self.case_head(key),
            self.db.query(
                f"""SELECT {ALERT} FROM (SELECT expand(in('INVESTIGATED_IN')) {me})
                    ORDER BY riskScore DESC, alertId""",
                params,
            ),
            self.db.query(
                f"""SELECT evidenceId, evidenceType, description, source, createdAt, metadata.addedBy AS addedBy
                    FROM (SELECT expand(out('CONTAINS_EVIDENCE')) {me}) ORDER BY evidenceId""",
                params,
            ),
            self._related(f"(SELECT expand(in('INVESTIGATED_IN')) {me})", params),
        )
        return {**head, "alerts": alerts, "evidence": evidence, **related} if head else None

    async def next_number(self, name: str, field: str, prefix: str) -> int:
        rows = await self.db.query(
            f"SELECT max({field}) AS last FROM {name} WHERE {field} LIKE :prefix", {"prefix": f"{prefix}%"}
        )
        last = rows[0]["last"] if rows else None
        return int(last.removeprefix(prefix)) + 1 if last else 1

    async def create(self, case: Row, alert_ids: list[str], investigator: str | None, audit: AuditEntry) -> None:
        statements = [
            """CREATE VERTEX Investigation SET caseId = :caseId, title = :title, description = :description,
                priority = :priority, status = 'OPEN', riskScore = :riskScore, metadata = :metadata,
                createdAt = sysdate(), updatedAt = sysdate()""",
            *self._link_statements(),
        ]
        params = {**case, "alertIds": alert_ids}
        if investigator:
            statements.append(self._assign_statement())
            params["investigatorId"] = investigator
        await self.db.transaction([*statements, INSERT_AUDIT], {**params, **audit.params()})

    async def link(self, key: str, alert_ids: list[str], metadata: Row, score: int, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                *self._link_statements(),
                """UPDATE Investigation SET riskScore = :riskScore, metadata = :metadata, updatedAt = sysdate()
                    WHERE caseId = :caseId""",
                INSERT_AUDIT,
            ],
            {"caseId": key, "alertIds": alert_ids, "metadata": metadata, "riskScore": score, **audit.params()},
        )

    @staticmethod
    def _link_statements() -> list[str]:
        return [
            f"""CREATE EDGE INVESTIGATED_IN FROM (SELECT FROM Alert WHERE alertId IN :alertIds) TO {THIS_CASE}
                SET relationshipCreatedAt = sysdate(), source = 'case-management'""",
            "UPDATE Alert SET status = 'LINKED', updatedAt = sysdate() WHERE alertId IN :alertIds",
        ]

    @staticmethod
    def _assign_statement() -> str:
        return f"""CREATE EDGE ASSIGNED_TO FROM {THIS_CASE}
            TO (SELECT FROM Investigator WHERE investigatorId = :investigatorId)
            SET relationshipCreatedAt = sysdate(), source = 'case-management'"""

    async def update(
        self,
        key: str,
        changes: Row,
        audit: AuditEntry,
        investigator: str | None = None,
        alert_status: str | None = None,
    ) -> None:
        """changes: property names set by the service, never by the user, with their new values."""
        assignments = "".join(f"{name} = :{name}, " for name in changes)
        statements = [f"UPDATE Investigation SET {assignments}updatedAt = sysdate() WHERE caseId = :caseId"]
        params = {"caseId": key, **changes, **audit.params()}
        if investigator:
            statements += ["DELETE EDGE ASSIGNED_TO WHERE out.caseId = :caseId", self._assign_statement()]
            params["investigatorId"] = investigator
        if alert_status:
            statements.append(
                """UPDATE (SELECT expand(in('INVESTIGATED_IN')) FROM Investigation WHERE caseId = :caseId)
                    SET status = :alertStatus, updatedAt = sysdate()"""
            )
            params["alertStatus"] = alert_status
        await self.db.transaction([*statements, INSERT_AUDIT], params)

    async def add_evidence(self, key: str, evidence: Row, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                """LET item = CREATE VERTEX Evidence SET evidenceId = :evidenceId, evidenceType = :evidenceType,
                    description = :description, source = :source, metadata = :metadata, createdAt = sysdate()""",
                f"""CREATE EDGE CONTAINS_EVIDENCE FROM {THIS_CASE} TO $item
                    SET relationshipCreatedAt = sysdate(), source = 'case-management'""",
                "UPDATE Investigation SET updatedAt = sysdate() WHERE caseId = :caseId",
                INSERT_AUDIT,
            ],
            {"caseId": key, **evidence, **audit.params()},
        )
