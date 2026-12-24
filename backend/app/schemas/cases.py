from datetime import date
from enum import StrEnum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.schemas.common import UtcDatetime
from app.schemas.network import (
    AccountSummary,
    AlertSummary,
    CaseSummary,
    CustomerSummary,
    RiskCategory,
    TransactionSummary,
)


class CaseStatus(StrEnum):
    OPEN = "OPEN"
    UNDER_REVIEW = "UNDER_REVIEW"
    ESCALATED = "ESCALATED"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


AlertStatus = Literal["NEW", "REVIEWED", "LINKED", "RESOLVED"]
EvidenceType = Literal["TRANSACTION_RECORD", "DEVICE_LOG", "ACCESS_LOG", "DOCUMENT", "STATEMENT", "OTHER"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=150)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=2000)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- alerts


class AlertRow(AlertSummary):
    rule: str | None = None
    caseId: str | None = None


class AlertDetail(AlertRow):
    details: dict[str, Any] | None = None
    customers: list[CustomerSummary]
    accounts: list[AccountSummary]
    transactions: list[TransactionSummary]


class AlertUpdate(Strict):
    status: Literal["NEW", "REVIEWED", "RESOLVED"]
    resolution: LongText | None = None

    @model_validator(mode="after")
    def resolution_belongs_to_resolved(self):
        if (self.status == "RESOLVED") != (self.resolution is not None):
            raise ValueError("A resolution is required to resolve an alert, and only then")
        return self


# ---- investigations


class Investigator(BaseModel):
    investigatorId: str
    name: str
    email: str
    department: str | None = None
    openCases: int


class CaseRow(CaseSummary):
    updatedAt: UtcDatetime | None = None
    investigatorId: str | None = None
    investigatorName: str | None = None
    alertCount: int


class Evidence(BaseModel):
    evidenceId: str
    evidenceType: str
    description: str
    source: str | None = None
    createdAt: UtcDatetime | None = None


class TimelineEntry(BaseModel):
    at: UtcDatetime
    kind: Literal["STATUS", "NOTE", "EVIDENCE", "ALERT", "CHANGE"]
    text: str
    by: str | None = None


class CaseDetail(CaseRow):
    description: str | None = None
    resolution: str | None = None
    nextStatuses: list[CaseStatus]
    alerts: list[AlertSummary]
    evidence: list[Evidence]
    timeline: list[TimelineEntry]
    customers: list[CustomerSummary]
    accounts: list[AccountSummary]
    transactions: list[TransactionSummary]


class CaseCreate(Strict):
    title: Title
    description: LongText
    priority: RiskCategory
    investigatorId: str | None = None
    alertIds: list[str] = Field(min_length=1, max_length=50)


class CaseUpdate(Strict):
    status: CaseStatus | None = None
    priority: RiskCategory | None = None
    investigatorId: str | None = None
    resolution: LongText | None = None

    @model_validator(mode="after")
    def check(self):
        if not self.model_dump(exclude_none=True):
            raise ValueError("Give at least one value to change")
        if (self.status == CaseStatus.RESOLVED) != (self.resolution is not None):
            raise ValueError("A resolution is required to resolve a case, and only then")
        return self


class NoteCreate(Strict):
    text: LongText


class EvidenceCreate(Strict):
    evidenceType: EvidenceType
    description: LongText
    source: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]


class AlertLink(Strict):
    alertIds: list[str] = Field(min_length=1, max_length=50)


# ---- dashboard and search


class Totals(BaseModel):
    customers: int
    accounts: int
    transactions: int
    volume: float
    activeInvestigations: int
    highRiskAlerts: int
    suspiciousAccounts: int


class RiskShare(BaseModel):
    category: RiskCategory
    customers: int
    accounts: int


class DayActivity(BaseModel):
    day: date
    transactions: int
    volume: float
    flagged: int


class RuleCount(BaseModel):
    alertType: str
    open: int
    resolved: int


class StatusCount(BaseModel):
    status: CaseStatus
    cases: int


class Dashboard(BaseModel):
    totals: Totals
    riskDistribution: list[RiskShare]
    activity: list[DayActivity]
    alertsByType: list[RuleCount]
    casesByStatus: list[StatusCount]
    recentInvestigations: list[CaseRow]
    recentAlerts: list[AlertRow]


class SearchHit(BaseModel):
    kind: Literal["customer", "account", "transaction", "alert", "case"]
    id: str
    title: str
    detail: str
