from typing import Any

from pydantic import BaseModel

from app.schemas.common import UtcDatetime


class AuditEvent(BaseModel):
    eventId: str
    eventType: str
    actor: str
    occurredAt: UtcDatetime
    details: dict[str, Any] | None = None
