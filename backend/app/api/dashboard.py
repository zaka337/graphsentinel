from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_current_user, get_db
from app.database.client import OrientDB
from app.repositories.dashboard import DashboardRepository
from app.schemas.cases import Dashboard, SearchHit

router = APIRouter(tags=["Dashboard"], dependencies=[Depends(get_current_user)])


def get_dashboard(db: Annotated[OrientDB, Depends(get_db)]) -> DashboardRepository:
    return DashboardRepository(db)


Overview = Annotated[DashboardRepository, Depends(get_dashboard)]


@router.get("/dashboard")
async def dashboard(overview: Overview, days: Literal["30", "90", "180"] = "90") -> Dashboard:
    return await overview.overview(int(days))


@router.get("/search")
async def search(overview: Overview, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[SearchHit]:
    return await overview.search(q)
