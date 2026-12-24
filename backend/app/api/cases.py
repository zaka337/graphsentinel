from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import CaseWorker, PageNumber, PageSize, get_current_user
from app.api.network import Search, as_page
from app.repositories.listing import Filter
from app.schemas.cases import (
    AlertDetail,
    AlertLink,
    AlertRow,
    AlertStatus,
    AlertUpdate,
    CaseCreate,
    CaseDetail,
    CaseRow,
    CaseStatus,
    CaseUpdate,
    EvidenceCreate,
    Investigator,
    NoteCreate,
)
from app.schemas.common import Page
from app.schemas.network import RiskCategory
from app.services.cases import CaseService

# Every signed-in role may read. Changes need CaseWorker: administrator or investigator.
router = APIRouter(dependencies=[Depends(get_current_user)])


def get_case_service(request: Request) -> CaseService:
    return request.app.state.cases


Cases = Annotated[CaseService, Depends(get_case_service)]
Rule = Annotated[str | None, Query(pattern=r"^R\d\d$")]


@router.get("/alerts", tags=["Alerts"])
async def list_alerts(
    cases: Cases,
    search: Search = None,
    severity: RiskCategory | None = None,
    status: AlertStatus | None = None,
    rule: Rule = None,
    unassigned: bool = False,
    highRisk: bool = False,
    sort: Literal["severity", "risk", "newest", "oldest"] = "severity",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[AlertRow]:
    chosen = (
        Filter()
        .search(search, "alertId", "alertType", "description")
        .add("severity = :severity", severity=severity)
        .add("status = :status", status=status)
        .add("rule = :rule", rule=rule)
    )
    if unassigned:
        chosen.add("caseId IS NULL").add("status <> 'RESOLVED'")
    if highRisk:  # The number on the dashboard: unresolved, high or critical.
        chosen.add("severity IN ['HIGH', 'CRITICAL']").add("status <> 'RESOLVED'")
    return as_page(await cases.repository.alerts(chosen, sort, page, size), page, size)


@router.get("/alerts/{alert_id}", tags=["Alerts"])
async def get_alert(alert_id: str, cases: Cases) -> AlertDetail:
    return await cases.alert(alert_id)


@router.patch("/alerts/{alert_id}", tags=["Alerts"])
async def update_alert(alert_id: str, change: AlertUpdate, user: CaseWorker, cases: Cases) -> AlertDetail:
    return await cases.update_alert(alert_id, change, user)


@router.get("/investigators", tags=["Investigations"])
async def list_investigators(cases: Cases) -> list[Investigator]:
    return [Investigator(**row) for row in await cases.repository.investigators()]


@router.get("/investigations", tags=["Investigations"])
async def list_cases(
    cases: Cases,
    search: Search = None,
    status: CaseStatus | None = None,
    priority: RiskCategory | None = None,
    investigatorId: Annotated[str | None, Query(max_length=60)] = None,
    active: bool = False,
    sort: Literal["newest", "updated", "priority"] = "newest",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[CaseRow]:
    chosen = (
        Filter()
        .search(search, "caseId", "title", "investigatorName")
        .add("status = :status", status=status)
        .add("priority = :priority", priority=priority)
        .add("investigatorId = :investigatorId", investigatorId=investigatorId)
    )
    if active:
        chosen.add("status IN ['OPEN', 'UNDER_REVIEW', 'ESCALATED']")
    return as_page(await cases.repository.cases(chosen, sort, page, size), page, size)


@router.post("/investigations", tags=["Investigations"], status_code=201)
async def create_case(data: CaseCreate, user: CaseWorker, cases: Cases) -> CaseDetail:
    return await cases.create(data, user)


@router.get("/investigations/{case_id}", tags=["Investigations"])
async def get_case(case_id: str, cases: Cases) -> CaseDetail:
    return await cases.case(case_id)


@router.patch("/investigations/{case_id}", tags=["Investigations"])
async def update_case(case_id: str, data: CaseUpdate, user: CaseWorker, cases: Cases) -> CaseDetail:
    return await cases.update(case_id, data, user)


@router.post("/investigations/{case_id}/notes", tags=["Investigations"], status_code=201)
async def add_note(case_id: str, data: NoteCreate, user: CaseWorker, cases: Cases) -> CaseDetail:
    return await cases.add_note(case_id, data.text, user)


@router.post("/investigations/{case_id}/evidence", tags=["Investigations"], status_code=201)
async def add_evidence(case_id: str, data: EvidenceCreate, user: CaseWorker, cases: Cases) -> CaseDetail:
    return await cases.add_evidence(case_id, data, user)


@router.post("/investigations/{case_id}/alerts", tags=["Investigations"], status_code=201)
async def link_alerts(case_id: str, data: AlertLink, user: CaseWorker, cases: Cases) -> CaseDetail:
    return await cases.link_alerts(case_id, data.alertIds, user)
