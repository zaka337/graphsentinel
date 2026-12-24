import csv
import io
import json
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import AwareDatetime

from app.api.deps import AppSettings, AuditReader, PageNumber, PageSize, get_db
from app.database.client import OrientDB
from app.repositories.audit import AuditEntry, AuditRepository
from app.schemas.audit import AuditEvent
from app.schemas.common import Page

router = APIRouter(prefix="/audit-events", tags=["Audit"])

REPORT_LIMIT = 10_000
Database = Annotated[OrientDB, Depends(get_db)]
EventType = Annotated[str | None, Query(alias="eventType", max_length=50)]
Actor = Annotated[str | None, Query(max_length=254)]


@router.get("")
async def list_events(
    reader: AuditReader,
    db: Database,
    settings: AppSettings,
    event_type: EventType = None,
    actor: Actor = None,
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[AuditEvent]:
    visitor = reader.email == settings.visitor_email.lower()
    rows, total = await AuditRepository(db).search(
        event_type, actor, since, until, (page - 1) * size, size, hide_strangers=visitor
    )
    return Page(items=[AuditEvent(**row) for row in rows], total=total, page=page, pageSize=size)


@router.get("/types")
async def list_event_types(_: AuditReader, db: Database) -> list[str]:
    return await AuditRepository(db).types()


def _cell(value: str) -> str:
    """A leading apostrophe stops a spreadsheet from running the text as a formula."""
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/report")
async def audit_report(
    reader: AuditReader,
    db: Database,
    settings: AppSettings,
    event_type: EventType = None,
    actor: Actor = None,
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
) -> Response:
    """The newest 10,000 matching events as a CSV file. Creating a report is itself recorded."""
    audit = AuditRepository(db)
    visitor = reader.email == settings.visitor_email.lower()
    rows, total = await audit.search(event_type, actor, since, until, 0, REPORT_LIMIT, hide_strangers=visitor)
    text = io.StringIO()
    writer = csv.writer(text)
    writer.writerow(["Time (UTC)", "Event", "Actor", "Details", "Event id"])
    for row in rows:
        details = json.dumps(row["details"] or {}, ensure_ascii=False)
        writer.writerow([row["occurredAt"], row["eventType"], _cell(row["actor"]), details, row["eventId"]])
    await audit.add(AuditEntry("AUDIT_REPORT_CREATED", reader.email, {"events": len(rows), "matching": total}))
    # The byte order mark makes Excel read the file as UTF-8.
    return Response(
        "\ufeff" + text.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="graphsentinel-audit.csv"'},
    )
