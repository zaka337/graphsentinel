from pydantic import BaseModel

from app.schemas.common import UtcDatetime


class BenchmarkSize(BaseModel):
    customers: int
    vertices: int
    edges: int
    transactions: int
    loadSeconds: float
    recordsPerSecond: int


class Measurement(BaseModel):
    group: str
    key: str
    title: str
    customers: int
    index: str
    query: str
    executions: int
    avgMs: float
    minMs: float
    medianMs: float
    maxMs: float
    resultCount: float


class BenchmarkRun(BaseModel):
    runId: str
    startedAt: UtcDatetime
    environment: dict[str, str]
    sizes: list[BenchmarkSize]
    results: list[Measurement]
