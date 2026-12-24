import asyncio

from app.core.errors import InvalidData, NotFound
from app.database.client import OrientDB
from app.repositories.graph import GraphRepository, as_node
from app.schemas.graph import GraphHit, GraphTotals, Neighbourhood, NeighbourhoodRequest, PathResult


class GraphService:
    def __init__(self, db: OrientDB):
        self.repository = GraphRepository(db)

    async def _locate(self, kind: str, key: str) -> str:
        rid = await self.repository.locate(kind, key)
        if rid is None:
            raise NotFound(f"{key} does not exist.")
        return rid

    async def neighbourhood(self, wanted: NeighbourhoodRequest) -> Neighbourhood:
        root = await self._locate(wanted.kind, wanted.id)
        # One more than allowed shows whether something was left out.
        depths = await self.repository.around(root, wanted.depth, wanted.kinds, wanted.limit + 1)
        shown = list(depths)[: wanted.limit]
        rows, edges = await asyncio.gather(self.repository.nodes(shown), self.repository.edges(shown, wanted.known))
        known = set(wanted.known)
        return Neighbourhood(
            root=root,
            truncated=len(depths) > wanted.limit,
            nodes=[as_node(row, depths[row["rid"]]) for row in rows if row["rid"] not in known],
            edges=edges,
        )

    async def path(self, start: tuple[str, str], end: tuple[str, str], route: str) -> PathResult:
        if start == end:
            raise InvalidData("Choose two different records.")
        first, last = await asyncio.gather(self._locate(*start), self._locate(*end))
        steps = await self.repository.path(first, last, route)
        if not steps:
            rows = await self.repository.nodes([first, last])
            return PathResult(found=False, steps=[], nodes=[as_node(row) for row in rows], edges=[])
        rows, edges = await asyncio.gather(self.repository.nodes(steps), self.repository.edges(steps))
        links = {frozenset(pair) for pair in zip(steps, steps[1:], strict=False)}
        return PathResult(
            found=True,
            steps=steps,
            nodes=[as_node(row, steps.index(row["rid"])) for row in rows],
            edges=[edge for edge in edges if frozenset((edge["source"], edge["target"])) in links],
        )

    async def search(self, text: str) -> list[GraphHit]:
        return [GraphHit(**row) for row in await self.repository.search(text)]

    async def totals(self) -> GraphTotals:
        nodes, edges = await self.repository.totals()
        return GraphTotals(nodes=nodes, edges=edges)
