from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_current_user, get_db
from app.database.client import OrientDB
from app.schemas.graph import (
    GraphHit,
    GraphTotals,
    Neighbourhood,
    NeighbourhoodRequest,
    NodeKind,
    PathResult,
    RecordName,
    Route,
)
from app.services.graph import GraphService

# Every signed-in role may read these; nothing here changes data.
router = APIRouter(prefix="/graph", tags=["Graph explorer"], dependencies=[Depends(get_current_user)])


def get_graph(db: Annotated[OrientDB, Depends(get_db)]) -> GraphService:
    return GraphService(db)


Explorer = Annotated[GraphService, Depends(get_graph)]


@router.post("/neighbourhood")
async def neighbourhood(wanted: NeighbourhoodRequest, graph: Explorer) -> Neighbourhood:
    """Everything within 'depth' steps. A POST because the known vertices do not fit into an address."""
    return await graph.neighbourhood(wanted)


@router.get("/path")
async def path(
    graph: Explorer, fromKind: NodeKind, fromId: RecordName, toKind: NodeKind, toId: RecordName, route: Route = "any"
) -> PathResult:
    """One shortest connection between two records, up to 12 steps long."""
    return await graph.path((fromKind, fromId), (toKind, toId), route)


@router.get("/search")
async def search(graph: Explorer, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[GraphHit]:
    return await graph.search(q)


@router.get("/totals")
async def totals(graph: Explorer) -> GraphTotals:
    return await graph.totals()
