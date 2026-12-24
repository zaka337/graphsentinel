from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime

from app.api.deps import PageNumber, PageSize, get_current_user, get_db
from app.core.errors import InvalidData, NotFound
from app.database.client import OrientDB
from app.repositories.listing import Filter
from app.repositories.network import NetworkRepository
from app.schemas.common import Page
from app.schemas.network import (
    AccountDetail,
    AccountSummary,
    ActivityDay,
    CustomerDetail,
    CustomerSummary,
    RiskCategory,
    TransactionDetail,
    TransactionSummary,
)

# Every signed-in role may read these; nothing here changes data.
router = APIRouter(dependencies=[Depends(get_current_user)])


def get_network(db: Annotated[OrientDB, Depends(get_db)]) -> NetworkRepository:
    return NetworkRepository(db)


Network = Annotated[NetworkRepository, Depends(get_network)]
Search = Annotated[str | None, Query(max_length=100)]


def as_page(rows_and_total, page: int, size: int) -> dict:
    rows, total = rows_and_total
    return {"items": rows, "total": total, "page": page, "pageSize": size}


def found(row, name: str):
    if row is None:
        raise NotFound(f"This {name} does not exist.")
    return row


@router.get("/customers", tags=["Customers"])
async def list_customers(
    network: Network,
    search: Search = None,
    riskLevel: RiskCategory | None = None,
    status: Literal["ACTIVE", "SUSPENDED", "CLOSED"] | None = None,
    sort: Literal["risk", "name", "newest"] = "risk",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[CustomerSummary]:
    chosen = (
        Filter()
        .search(search, "fullName", "email", "customerId")
        .add("riskLevel = :riskLevel", riskLevel=riskLevel)
        .add("accountStatus = :status", status=status)
    )
    return as_page(await network.customers(chosen, sort, page, size), page, size)


@router.get("/customers/{customer_id}", tags=["Customers"])
async def get_customer(customer_id: str, network: Network) -> CustomerDetail:
    return found(await network.customer(customer_id), "customer")


@router.get("/customers/{customer_id}/transactions", tags=["Customers"])
async def customer_transactions(
    customer_id: str, network: Network, page: PageNumber = 1, size: PageSize = 25
) -> Page[TransactionSummary]:
    return as_page(await network.customer_transactions(customer_id, page, size), page, size)


@router.get("/accounts", tags=["Accounts"])
async def list_accounts(
    network: Network,
    search: Search = None,
    accountType: Literal["CHECKING", "SAVINGS", "BUSINESS"] | None = None,
    status: Literal["ACTIVE", "FROZEN", "CLOSED"] | None = None,
    riskCategory: RiskCategory | None = None,
    highRisk: bool = False,
    sort: Literal["risk", "balance", "activity"] = "risk",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[AccountSummary]:
    chosen = (
        Filter()
        .search(search, "accountId", "accountNumber", "in('OWNS')[0].fullName")
        .add("accountType = :accountType", accountType=accountType)
        .add("accountStatus = :status", status=status)
        .add("riskCategory = :riskCategory", riskCategory=riskCategory)
    )
    if highRisk:  # The suspicious accounts on the dashboard.
        chosen.add("riskCategory IN ['HIGH', 'CRITICAL']")
    return as_page(await network.accounts(chosen, sort, page, size), page, size)


@router.get("/accounts/{account_id}", tags=["Accounts"])
async def get_account(account_id: str, network: Network) -> AccountDetail:
    return found(await network.account(account_id), "account")


@router.get("/accounts/{account_id}/transactions", tags=["Accounts"])
async def account_transactions(
    account_id: str,
    network: Network,
    direction: Literal["all", "in", "out"] = "all",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[TransactionSummary]:
    return as_page(await network.account_transactions(account_id, direction, page, size), page, size)


@router.get("/accounts/{account_id}/activity", tags=["Accounts"])
async def account_activity(account_id: str, network: Network) -> list[ActivityDay]:
    return await network.account_activity(account_id)


@router.get("/transactions", tags=["Transactions"])
async def list_transactions(
    network: Network,
    search: Search = None,
    minAmount: Annotated[float | None, Query(ge=0)] = None,
    maxAmount: Annotated[float | None, Query(ge=0)] = None,
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    status: Literal["PENDING", "COMPLETED", "FAILED", "REVERSED"] | None = None,
    transactionType: Literal["TRANSFER", "PAYMENT", "DEPOSIT", "WITHDRAWAL"] | None = None,
    riskCategory: RiskCategory | None = None,
    sort: Literal["newest", "oldest", "amount", "risk"] = "newest",
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[TransactionSummary]:
    if minAmount is not None and maxAmount is not None and minAmount > maxAmount:
        raise InvalidData("The smallest amount is larger than the largest amount.")
    if since and until and since > until:
        raise InvalidData("The start date is after the end date.")
    chosen = (
        Filter()
        .search(search, "transactionId")
        .add("amount >= :minAmount", minAmount=minAmount)
        .add("amount <= :maxAmount", maxAmount=maxAmount)
        .add("timestamp >= :since", since=since)
        .add("timestamp <= :until", until=until)
        .add("transactionStatus = :status", status=status)
        .add("transactionType = :transactionType", transactionType=transactionType)
        .add("riskCategory = :riskCategory", riskCategory=riskCategory)
    )
    return as_page(await network.transactions(chosen, sort, page, size), page, size)


@router.get("/transactions/{transaction_id}", tags=["Transactions"])
async def get_transaction(transaction_id: str, network: Network) -> TransactionDetail:
    return found(await network.transaction(transaction_id), "transaction")
