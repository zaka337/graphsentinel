from pydantic import BaseModel, ConfigDict, Field


class RiskRule(BaseModel):
    ruleId: str
    name: str
    description: str
    severity: str
    points: int
    enabled: bool
    parameters: dict[str, float]


class RiskRuleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    points: int | None = Field(default=None, ge=0, le=100)
    enabled: bool | None = None
    parameters: dict[str, int] | None = None


class RunSummary(BaseModel):
    findingsPerRule: dict[str, int]
    assessed: dict[str, int]
    customerCategories: dict[str, int]
    newAlerts: int
    seconds: float
