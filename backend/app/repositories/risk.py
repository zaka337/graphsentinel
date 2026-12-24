import json
from dataclasses import dataclass

from app.database.client import OrientDB, Row
from app.repositories.audit import INSERT_AUDIT, AuditEntry

KEYS = {"Customer": "customerId", "Account": "accountId", "Transaction": "transactionId"}
CATEGORY_FIELD = {"Customer": "riskLevel", "Account": "riskCategory", "Transaction": "riskCategory"}
RULE_FIELDS = "ruleId, name, description, severity, points, enabled, parameters"


@dataclass
class Subject:
    kind: str
    key: str
    score: int
    category: str
    indicators: list[Row]


class RiskRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    # ---- rules

    async def rules(self) -> list[Row]:
        return await self.db.query(f"SELECT {RULE_FIELDS} FROM RiskRule ORDER BY ruleId")

    async def add_missing_rules(self, records: list[Row]) -> None:
        known = {row["ruleId"] for row in await self.rules()}
        for record in records:
            if record["ruleId"] not in known:
                await self.db.query(
                    """INSERT INTO RiskRule SET ruleId = :ruleId, name = :name, description = :description,
                        severity = :severity, points = :points, enabled = :enabled, parameters = :parameters""",
                    record,
                )

    async def update_rule(self, rule: Row, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                """UPDATE RiskRule SET points = :points, enabled = :enabled, parameters = :parameters
                    WHERE ruleId = :ruleId""",
                INSERT_AUDIT,
            ],
            {**rule, **audit.params()},
        )

    # ---- reading

    async def owners(self) -> dict[str, str]:
        rows = await self.db.query("SELECT accountId, in('OWNS')[0].customerId AS customerId FROM Account")
        return {row["accountId"]: row["customerId"] for row in rows if row["customerId"]}

    async def assessment(self, kind: str, key: str) -> Row | None:
        rows = await self.db.query(
            f"""SELECT score, category, assessedAt, indicators FROM RiskAssessment
            WHERE subject = (SELECT FROM {kind} WHERE {KEYS[kind]} = :key)""",
            {"key": key},
        )
        return rows[0] if rows else None

    # ---- writing a run

    async def store(self, subjects: list[Subject], alerts: list[Row], audit: AuditEntry) -> int:
        """Replace all scores and assessments and add the alerts that do not exist yet."""
        rids: dict[tuple[str, str], str] = {}
        statements, params = ["DELETE FROM RiskAssessment"], audit.params()
        scored = {(subject.kind, subject.key): subject for subject in subjects}
        for kind, key_field in KEYS.items():
            field = CATEGORY_FIELD[kind]
            rows = await self.db.query(
                f"SELECT @rid AS rid, {key_field} AS key, riskScore, {field} AS category FROM {kind}"
            )
            for row in rows:
                rids[kind, row["key"]] = row["rid"]
                subject = scored.get((kind, row["key"]))
                score, name = (subject.score, subject.category) if subject else (0, "LOW")
                if (row["riskScore"], row["category"]) != (score, name):
                    statements.append(f"UPDATE {row['rid']} SET riskScore = {score}, {field} = '{name}'")

        for number, subject in enumerate(subjects):
            params |= {f"i{number}": subject.indicators, f"a{number}": f"RA-{subject.key}"}
            statements.append(
                f"""INSERT INTO RiskAssessment SET assessmentId = :a{number}, score = {subject.score},
                    subject = {rids[subject.kind, subject.key]}, category = '{subject.category}',
                    assessedAt = sysdate(), indicators = :i{number}"""
            )

        known = {row["alertId"] for row in await self.db.query("SELECT alertId FROM Alert")}
        new = [alert for alert in alerts if alert["alertId"] not in known]
        for number, alert in enumerate(new):
            fields = ("alertId", "alertType", "severity", "description", "riskScore", "details")
            params |= {f"n{number}{name}": alert[name] for name in fields}
            assignments = ", ".join(f"{name} = :n{number}{name}" for name in fields)
            statements.append(
                f"LET alert{number} = CREATE VERTEX Alert SET {assignments}, status = 'NEW', createdAt = sysdate()"
            )
            for source in dict.fromkeys(alert["sources"]):
                statements.append(
                    f"""CREATE EDGE GENERATED_ALERT FROM {rids[source]} TO $alert{number}
                        SET relationshipCreatedAt = sysdate(), source = 'risk-engine'"""
                )
        params["auditDetails"] = json.loads(json.dumps({**audit.details, "newAlerts": len(new)}))
        await self.db.transaction([*statements, INSERT_AUDIT], params)
        return len(new)
