import uuid
from dataclasses import dataclass, field
from datetime import datetime

from app.database.client import OrientDB, Row, to_db_datetime

# Added to the same transaction as the change it describes: neither exists without the other.
INSERT_AUDIT = """INSERT INTO AuditEvent SET eventId = :auditId, eventType = :auditType,
    actor = :auditActor, occurredAt = sysdate(), details = :auditDetails"""


@dataclass
class AuditEntry:
    event_type: str
    actor: str
    details: Row = field(default_factory=dict)

    def params(self) -> Row:
        return {
            "auditId": str(uuid.uuid4()),
            "auditType": self.event_type,
            "auditActor": self.actor,
            "auditDetails": self.details,
        }


class AuditRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def add(self, entry: AuditEntry) -> None:
        await self.db.query(INSERT_AUDIT, entry.params())

    async def types(self) -> list[str]:
        rows = await self.db.query("SELECT DISTINCT eventType AS name FROM AuditEvent")
        return sorted(row["name"] for row in rows)

    async def search(
        self,
        event_type: str | None,
        actor: str | None,
        since: datetime | None,
        until: datetime | None,
        skip: int,
        limit: int,
        hide_strangers: bool = False,
    ) -> tuple[list[Row], int]:
        """hide_strangers keeps e-mail addresses without an account, typed at a failed sign-in, out of the result."""
        conditions, params = [], {}
        accounts: set[str] = set()
        if hide_strangers:
            accounts = {row["email"] for row in await self.db.query("SELECT email FROM ApplicationUser")}
            if actor and "@" in actor and actor.lower() not in accounts:
                return [], 0
        if event_type:
            conditions.append("eventType = :eventType")
            params["eventType"] = event_type
        if actor:
            conditions.append("actor = :actor")
            params["actor"] = actor.lower()
        if since:
            conditions.append("occurredAt >= :since")
            params["since"] = to_db_datetime(since)
        if until:
            conditions.append("occurredAt <= :until")
            params["until"] = to_db_datetime(until)
        where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
        rows = await self.db.query(
            "SELECT eventId, eventType, actor, occurredAt, details FROM AuditEvent"
            f"{where} ORDER BY occurredAt DESC, eventId SKIP :skip LIMIT :limit",
            {**params, "skip": skip, "limit": limit},
        )
        if hide_strangers:
            rows = [
                {**row, "actor": "unknown account"} if "@" in row["actor"] and row["actor"] not in accounts else row
                for row in rows
            ]
        total = await self.db.query(f"SELECT count(*) AS n FROM AuditEvent{where}", params)
        return rows, total[0]["n"]
