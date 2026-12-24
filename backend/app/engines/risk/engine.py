import asyncio
import time
from collections import Counter

from app.database.client import OrientDB, Row
from app.engines.risk.rules import RULES, Facts, Finding
from app.engines.risk.scoring import Assessments, assess, category
from app.repositories.audit import AuditEntry
from app.repositories.risk import RiskRepository, Subject


class RiskEngine:
    def __init__(self, db: OrientDB):
        self.db, self.repository = db, RiskRepository(db)
        self._running = asyncio.Lock()

    async def run(self, actor: str) -> Row:
        """Detect, score and store. Everything is written in one transaction, so readers see either
        the old results or the new ones. Existing alerts keep their status; new cases add alerts."""
        async with self._running:
            started = time.perf_counter()
            await self.repository.add_missing_rules([rule.as_record() for rule in RULES])
            settings = {row["ruleId"]: row for row in await self.repository.rules()}
            owners = await self.repository.owners()
            findings = await self._detect(settings, owners)
            customers, accounts, transactions = assess(findings, owners)

            points = {rule: row["points"] for rule, row in settings.items()}
            subjects = [
                Subject(kind, key, score := item.score(points), category(score), item.indicators(settings))
                for kind, items in (
                    ("Customer", customers),
                    ("Account", accounts),
                    ("Transaction", transactions),
                )
                for key, item in items.items()
            ]
            alerts = self._alerts(findings, settings, customers, accounts, points)
            summary = {
                "findingsPerRule": dict(sorted(Counter(finding.rule for finding in findings).items())),
                "assessed": dict(Counter(subject.kind for subject in subjects)),
                "customerCategories": dict(Counter(s.category for s in subjects if s.kind == "Customer")),
            }
            summary["newAlerts"] = await self.repository.store(subjects, alerts, AuditEntry("RISK_RUN", actor, summary))
            summary["seconds"] = round(time.perf_counter() - started, 2)
            return summary

    async def _detect(self, settings: dict[str, Row], owners: dict[str, str]) -> list[Finding]:
        facts, findings = Facts(self.db), []
        points = {rule: row["points"] for rule, row in settings.items()}
        # R09 builds on the scores of the others, so it goes last.
        for rule in sorted(RULES, key=lambda rule: rule.id == "R09"):
            row = settings[rule.id]
            if not row["enabled"]:
                continue
            parameters = {**rule.parameters, **(row["parameters"] or {})}
            if rule.id == "R09":
                _, accounts, _ = assess(findings, owners)
                parameters["scores"] = {key: item.score(points) for key, item in accounts.items()}
            findings += await rule.detect(facts, parameters)
        return findings

    @staticmethod
    def _alerts(
        findings: list[Finding],
        settings: dict[str, Row],
        customers: Assessments,
        accounts: Assessments,
        points: dict[str, int],
    ) -> list[Row]:
        silent = {rule.id for rule in RULES if not rule.raises_alert}
        return [
            {
                "alertId": finding.alert_id,
                "alertType": settings[finding.rule]["name"],
                "severity": settings[finding.rule]["severity"],
                "description": finding.explanation,
                "riskScore": max(
                    [customers[key].score(points) for key in finding.customers]
                    + [accounts[key].score(points) for key in finding.accounts]
                ),
                "details": {"rule": finding.rule, "activityAt": finding.activity_at},
                "sources": [("Customer", key) for key in finding.customers]
                + [("Account", key) for key in finding.accounts]
                + [("Transaction", key) for key in finding.transactions],
            }
            for finding in findings
            if finding.rule not in silent
        ]
