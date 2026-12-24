from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, get_db
from app.database.client import OrientDB
from app.repositories.benchmarks import BenchmarkRepository
from app.schemas.benchmarks import BenchmarkRun

router = APIRouter(prefix="/benchmarks", tags=["Benchmarks"])


@router.get("/latest")
async def latest_run(_: CurrentUser, db: Annotated[OrientDB, Depends(get_db)]) -> BenchmarkRun | None:
    """The most recent stored measurement, or null when there is none."""
    row = await BenchmarkRepository(db).latest()
    return BenchmarkRun(**row) if row else None
