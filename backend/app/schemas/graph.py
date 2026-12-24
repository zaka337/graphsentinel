from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.network import RiskCategory

NodeKind = Literal[
    "customer",
    "account",
    "transaction",
    "merchant",
    "device",
    "address",
    "alert",
    "case",
    "evidence",
    "investigator",
]
RecordKey = Annotated[str, StringConstraints(pattern=r"^#\d{1,6}:\d{1,12}$")]
RecordName = Annotated[str, StringConstraints(min_length=1, max_length=80)]
Route = Literal["any", "money", "identity"]


class GraphNode(BaseModel):
    key: str
    kind: NodeKind
    id: str
    label: str
    depth: int | None = None
    # All relationships in the database, shown or not.
    degree: int
    riskScore: int | None = None
    category: RiskCategory | None = None
    status: str | None = None
    properties: dict[str, Any]


class GraphEdge(BaseModel):
    key: str
    type: str
    source: str
    target: str
    properties: dict[str, Any]


class Graph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class NeighbourhoodRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: NodeKind
    id: RecordName
    depth: int = Field(default=1, ge=1, le=4)
    kinds: list[NodeKind] = Field(min_length=1, max_length=10)
    limit: int = Field(default=150, ge=10, le=300)
    # Vertices already on screen: edges to them are included, they are not sent again.
    known: list[RecordKey] = Field(default=[], max_length=1000)


class Neighbourhood(Graph):
    root: str
    truncated: bool


class PathResult(Graph):
    found: bool
    steps: list[str]


class GraphHit(BaseModel):
    kind: NodeKind
    id: str
    label: str


class GraphTotals(BaseModel):
    nodes: dict[str, int]
    edges: dict[str, int]
