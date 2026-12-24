from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.api.deps import CurrentUser
from app.schemas.lab import LabOutcome, LabQueryInfo, LabRun
from app.services.lab import LabService

router = APIRouter(prefix="/lab/queries", tags=["Database Intelligence Lab"])


def get_lab(request: Request) -> LabService:
    return request.app.state.lab


Lab = Annotated[LabService, Depends(get_lab)]


@router.get("")
async def list_queries(_: CurrentUser, lab: Lab) -> list[LabQueryInfo]:
    return lab.catalogue()


@router.post("/{query_id}/run")
async def run_query(query_id: str, wanted: LabRun, user: CurrentUser, lab: Lab) -> LabOutcome:
    """Runs one of the listed queries with checked values. SQL is never accepted from the client."""
    return await lab.run(query_id, wanted.parameters, user.email)
