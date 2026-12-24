from datetime import date
from enum import StrEnum
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator

from app.schemas.common import UtcDatetime

# OrientDB returns a DATE as "2024-02-01 00:00:00".
Day = Annotated[date, BeforeValidator(lambda value: value[:10] if isinstance(value, str) else value)]


class RiskCategory(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class Indicator(BaseModel):
    rule: str
    name: str
    points: int
    occurrences: int
    explanations: list[str]


class Assessment(BaseModel):
    score: int
    category: RiskCategory
    assessedAt: UtcDatetime
    # Records entered by hand in the demo scripts may use a shorter form.
    indicators: list[Indicator | dict[str, Any]]


class AlertSummary(BaseModel):
    alertId: str
    alertType: str
    severity: RiskCategory
    status: str
    riskScore: int
    description: str
    createdAt: UtcDatetime


class CaseSummary(BaseModel):
    caseId: str
    title: str
    priority: RiskCategory
    status: str
    riskScore: int | None = None
    createdAt: UtcDatetime | None = None


class RiskContext(BaseModel):
    alerts: list[AlertSummary]
    investigations: list[CaseSummary]
    assessment: Assessment | None


class CustomerSummary(BaseModel):
    customerId: str
    fullName: str
    email: str
    riskLevel: RiskCategory
    riskScore: int | None = None
    accountStatus: str
    registrationDate: Day
    accountCount: int


class AccountSummary(BaseModel):
    accountId: str
    accountNumber: str
    accountType: str
    currency: str
    currentBalance: float
    accountStatus: str
    openedAt: UtcDatetime
    lastActivityAt: UtcDatetime | None = None
    riskScore: int | None = None
    riskCategory: RiskCategory | None = None
    customerId: str | None = None
    customerName: str | None = None


class TransactionSummary(BaseModel):
    transactionId: str
    amount: float
    currency: str
    transactionType: str
    transactionStatus: str
    timestamp: UtcDatetime
    channel: str
    riskScore: int | None = None
    riskCategory: RiskCategory | None = None
    senderAccount: str | None = None
    receiverAccount: str | None = None
    merchantId: str | None = None
    merchantName: str | None = None


class DeviceUse(BaseModel):
    deviceId: str
    deviceType: str
    operatingSystem: str | None = None
    browser: str | None = None
    lastSeen: UtcDatetime
    customerCount: int


class AddressUse(BaseModel):
    ipId: str
    ipAddress: str
    country: str
    city: str | None = None
    isProxy: bool
    lastSeen: UtcDatetime
    customerCount: int


class Associate(BaseModel):
    customerId: str
    fullName: str
    relationshipType: str | None = None
    confidence: float | None = None


class DeviceSharer(BaseModel):
    customerId: str
    fullName: str
    sharedDevices: int


class CustomerDetail(CustomerSummary, RiskContext):
    phone: str | None = None
    nationalIdReference: str
    dateOfBirth: Day | None = None
    accounts: list[AccountSummary]
    devices: list[DeviceUse]
    addresses: list[AddressUse]
    associates: list[Associate]
    deviceSharers: list[DeviceSharer]


class Totals(BaseModel):
    transactions: int
    total: float | None = None
    largest: float | None = None


class ConnectedAccount(BaseModel):
    accountId: str
    customerName: str | None = None
    riskScore: int | None = None
    direction: str
    transferCount: int
    totalAmount: float
    lastTransferAt: UtcDatetime | None = None


class AccountDetail(AccountSummary, RiskContext):
    openingBalance: float | None = None
    sent: Totals
    received: Totals
    connectedAccounts: list[ConnectedAccount]


class ActivityDay(BaseModel):
    day: date
    sent: float
    received: float
    transactions: int


class TransactionDetail(TransactionSummary, RiskContext):
    description: str | None = None
    metadata: dict[str, Any] | None = None
    sender: AccountSummary | None
    receiver: AccountSummary | None
