from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.api.deps import AdminUser, CurrentUser
from app.schemas.risk import RiskRule, RiskRuleUpdate, RunSummary
from app.services.risk import RiskService

router = APIRouter(prefix="/risk", tags=["Risk engine"])


def get_risk_service(request: Request) -> RiskService:
    return request.app.state.risk


Risk = Annotated[RiskService, Depends(get_risk_service)]


@router.get("/rules")
async def list_rules(_: CurrentUser, risk: Risk) -> list[RiskRule]:
    return await risk.rules()


@router.patch("/rules/{rule_id}")
async def update_rule(rule_id: str, change: RiskRuleUpdate, admin: AdminUser, risk: Risk) -> RiskRule:
    return await risk.update_rule(rule_id, change, admin.email)


@router.post("/runs")
async def run_engine(admin: AdminUser, risk: Risk) -> RunSummary:
    return await risk.engine.run(admin.email)
