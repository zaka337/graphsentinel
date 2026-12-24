from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LabParameter(BaseModel):
    name: str
    label: str
    default: int | str
    low: int | None = None
    high: int | None = None


class LabStatement(BaseModel):
    label: str | None = None
    sql: str


class LabQueryInfo(BaseModel):
    id: str
    name: str
    purpose: str
    explanation: str
    expected: str
    technique: str
    statements: list[LabStatement]
    parameters: list[LabParameter]


class LabRun(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parameters: dict[str, int | str] = Field(default={}, max_length=10)


class LabResult(LabStatement):
    # Measured in the API server: one HTTP request to OrientDB and its answer. The median if repeated.
    executionMs: float
    repetitions: int
    records: int
    columns: list[str]
    rows: list[dict[str, Any]]
    plan: str


class LabOutcome(BaseModel):
    id: str
    parameters: dict[str, int | str]
    results: list[LabResult]
