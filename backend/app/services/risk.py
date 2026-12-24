from app.core.errors import InvalidData, NotFound
from app.database.client import OrientDB
from app.engines.risk.engine import RiskEngine
from app.engines.risk.rules import RULES, RULES_BY_ID
from app.repositories.audit import AuditEntry
from app.repositories.risk import RiskRepository
from app.schemas.risk import RiskRule, RiskRuleUpdate

# Everything else only has to be at least 1.
UPPER_LIMITS = {"minPercentPassedOn": 100, "minScore": 100, "maxAccounts": 5}
LOWER_LIMITS = {"maxAccounts": 3, "minCustomers": 2}


class RiskService:
    def __init__(self, db: OrientDB):
        self.repository, self.engine = RiskRepository(db), RiskEngine(db)

    async def rules(self) -> list[RiskRule]:
        await self.repository.add_missing_rules([rule.as_record() for rule in RULES])
        return [RiskRule(**row) for row in await self.repository.rules()]

    async def update_rule(self, rule_id: str, change: RiskRuleUpdate, actor: str) -> RiskRule:
        """Takes effect at the next run of the engine."""
        if rule_id not in RULES_BY_ID:
            raise NotFound("This rule does not exist.")
        before = next(rule for rule in await self.rules() if rule.ruleId == rule_id)
        for name, value in (change.parameters or {}).items():
            low, high = LOWER_LIMITS.get(name, 1), UPPER_LIMITS.get(name, 10_000_000)
            if name not in RULES_BY_ID[rule_id].parameters:
                raise InvalidData(f"{rule_id} has no parameter {name}.")
            if not low <= value <= high:
                raise InvalidData(f"{name} must be between {low} and {high}.")
        after = before.model_copy(
            update={
                **change.model_dump(exclude_none=True, exclude={"parameters"}),
                "parameters": {**before.parameters, **(change.parameters or {})},
            }
        )
        if after != before:
            fields = ("points", "enabled", "parameters")
            history = {
                name: {"from": getattr(before, name), "to": getattr(after, name)}
                for name in fields
                if getattr(before, name) != getattr(after, name)
            }
            await self.repository.update_rule(
                after.model_dump(include={"ruleId", *fields}),
                AuditEntry("RISK_RULE_CHANGED", actor, {"ruleId": rule_id, "changes": history}),
            )
        return after
