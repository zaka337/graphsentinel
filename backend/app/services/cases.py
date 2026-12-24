import asyncio
import uuid
from datetime import UTC, datetime

from app.core.errors import Conflict, InvalidData, NotFound
from app.database.client import OrientDB, Row, to_db_datetime
from app.repositories.audit import AuditEntry
from app.repositories.cases import CaseRepository
from app.schemas.cases import (
    AlertDetail,
    AlertUpdate,
    CaseCreate,
    CaseDetail,
    CaseStatus,
    CaseUpdate,
    EvidenceCreate,
    Investigator,
)
from app.schemas.users import User

# A closed case is final. A resolved one can be taken up again.
NEXT = {
    CaseStatus.OPEN: [CaseStatus.UNDER_REVIEW],
    CaseStatus.UNDER_REVIEW: [CaseStatus.ESCALATED, CaseStatus.RESOLVED],
    CaseStatus.ESCALATED: [CaseStatus.UNDER_REVIEW, CaseStatus.RESOLVED],
    CaseStatus.RESOLVED: [CaseStatus.UNDER_REVIEW, CaseStatus.CLOSED],
    CaseStatus.CLOSED: [],
}
FINISHED = (CaseStatus.RESOLVED, CaseStatus.CLOSED)


def label(value: str) -> str:
    return value.replace("_", " ").capitalize()


def now() -> str:
    return to_db_datetime(datetime.now(UTC))


class CaseService:
    """One instance per server. The lock keeps two people from changing the same case or alert at the
    same moment, between the check of its state and the write."""

    def __init__(self, db: OrientDB):
        self.repository = CaseRepository(db)
        self._writing = asyncio.Lock()

    # ---- alerts

    async def alert(self, key: str) -> AlertDetail:
        row = await self.repository.alert(key)
        if row is None:
            raise NotFound("This alert does not exist.")
        return AlertDetail(**row)

    async def update_alert(self, key: str, change: AlertUpdate, actor: User) -> AlertDetail:
        async with self._writing:
            before = await self.alert(key)
            if before.caseId:
                raise Conflict(f"This alert belongs to {before.caseId}. Its status follows the case.")
            if before.status != change.status:
                details = {k: v for k, v in (before.details or {}).items() if k not in ("resolution", "handledBy")}
                if change.status != "NEW":
                    details["handledBy"] = actor.email
                if change.resolution:
                    details["resolution"] = change.resolution
                note = {"alertId": key, "from": before.status, "to": change.status}
                await self.repository.update_alert(
                    key, change.status, details, AuditEntry("ALERT_STATUS_CHANGED", actor.email, note)
                )
        return await self.alert(key)

    async def _free_alerts(self, keys: list[str]) -> list[Row]:
        """The alerts with these ids, if all exist and none is part of a case or resolved."""
        rows = await self.repository.alerts_by_id(keys)
        if len(rows) != len(set(keys)):
            raise NotFound("At least one alert does not exist.")
        for row in rows:
            if row["caseId"]:
                raise Conflict(f"Alert {row['alertId']} already belongs to {row['caseId']}.")
            if row["status"] == "RESOLVED":
                raise Conflict(f"Alert {row['alertId']} is resolved. Reopen it first.")
        return rows

    # ---- investigations

    async def _head(self, key: str) -> Row:
        row = await self.repository.case_head(key)
        if row is None:
            raise NotFound("This investigation does not exist.")
        return row

    async def _open_head(self, key: str) -> Row:
        row = await self._head(key)
        if row["status"] in FINISHED:
            raise Conflict(f"This case is {label(row['status']).lower()} and cannot be changed.")
        return row

    async def _investigator(self, key: str) -> Investigator:
        for row in await self.repository.investigators():
            if row["investigatorId"] == key:
                return Investigator(**row)
        raise InvalidData("This investigator does not exist or is not active.")

    async def case(self, key: str) -> CaseDetail:
        row = await self.repository.case(key)
        if row is None:
            raise NotFound("This investigation does not exist.")
        return CaseDetail(**row, nextStatuses=NEXT[row["status"]], timeline=self._timeline(row))

    @staticmethod
    def _timeline(case: Row) -> list[Row]:
        metadata = case["metadata"] or {}
        entries = [
            {"at": item["at"], "kind": "STATUS", "text": f"Status: {label(item['status'])}", "by": item.get("by")}
            for item in metadata.get("history", [])
        ]
        entries += [
            {"at": item["at"], "kind": "CHANGE", "text": item["text"], "by": item.get("by")}
            for item in metadata.get("changes", [])
        ]
        entries += [
            {"at": item["at"], "kind": "NOTE", "text": item["text"], "by": item.get("by")}
            for item in metadata.get("notes", [])
        ]
        entries += [
            {
                "at": item["createdAt"],
                "kind": "EVIDENCE",
                "text": f"{label(item['evidenceType'])}: {item['description']}",
                "by": item["addedBy"],
            }
            for item in case["evidence"]
            if item["createdAt"]
        ]
        entries += [
            {"at": item["createdAt"], "kind": "ALERT", "text": f"{item['alertType']}: {item['description']}"}
            for item in case["alerts"]
        ]
        return sorted(entries, key=lambda entry: entry["at"], reverse=True)

    async def create(self, data: CaseCreate, actor: User) -> CaseDetail:
        async with self._writing:
            alerts = await self._free_alerts(data.alertIds)
            investigator = await self._investigator(data.investigatorId) if data.investigatorId else None
            key = f"CASE-{await self.repository.next_number('Investigation', 'caseId', 'CASE-'):04}"
            await self.repository.create(
                {
                    "caseId": key,
                    "title": data.title,
                    "description": data.description,
                    "priority": data.priority,
                    "riskScore": max(row["riskScore"] for row in alerts),
                    "metadata": {
                        "rules": sorted({row["rule"] for row in alerts if row["rule"]}),
                        "history": [{"status": "OPEN", "at": now(), "by": actor.email}],
                    },
                },
                data.alertIds,
                data.investigatorId,
                AuditEntry(
                    "CASE_CREATED",
                    actor.email,
                    {
                        "caseId": key,
                        "alerts": data.alertIds,
                        "investigator": investigator.name if investigator else None,
                    },
                ),
            )
        return await self.case(key)

    async def update(self, key: str, data: CaseUpdate, actor: User) -> CaseDetail:
        async with self._writing:
            before = await self._head(key)
            if before["status"] in FINISHED and (data.priority or data.investigatorId):
                raise Conflict("Take the case up again before changing its priority or investigator.")
            metadata = dict(before["metadata"] or {})
            changes: Row = {}
            history: Row = {}
            log = list(metadata.get("changes", []))

            if data.status and data.status != before["status"]:
                if data.status not in NEXT[before["status"]]:
                    raise Conflict(
                        f"A case cannot go from {label(before['status']).lower()} to {label(data.status).lower()}."
                    )
                changes["status"] = data.status
                history["status"] = {"from": before["status"], "to": data.status}
                metadata["history"] = [
                    *metadata.get("history", []),
                    {"status": data.status, "at": now(), "by": actor.email},
                ]
                if data.status == CaseStatus.RESOLVED:
                    changes["resolution"] = history["resolution"] = data.resolution
                elif data.status == CaseStatus.UNDER_REVIEW and before["resolution"]:
                    # Kept in the history of changes, so reopening loses nothing.
                    changes["resolution"] = None
                    log.append(
                        {"at": now(), "by": actor.email, "text": f"Reopened. Resolution was: {before['resolution']}"}
                    )
            if data.priority and data.priority != before["priority"]:
                changes["priority"] = data.priority
                history["priority"] = {"from": before["priority"], "to": data.priority}
                log.append({"at": now(), "by": actor.email, "text": f"Priority: {label(data.priority)}"})
            investigator = None
            if data.investigatorId and data.investigatorId != before["investigatorId"]:
                investigator = await self._investigator(data.investigatorId)
                history["investigator"] = {"from": before["investigatorName"], "to": investigator.name}
                log.append({"at": now(), "by": actor.email, "text": f"Assigned to {investigator.name}"})

            if history:
                if log:
                    metadata["changes"] = log
                finished = changes.get("status")
                await self.repository.update(
                    key,
                    {**changes, "metadata": metadata},
                    AuditEntry("CASE_UPDATED", actor.email, {"caseId": key, "changes": history}),
                    investigator=investigator.investigatorId if investigator else None,
                    alert_status=None if not finished else "RESOLVED" if finished in FINISHED else "LINKED",
                )
        return await self.case(key)

    async def add_note(self, key: str, text: str, actor: User) -> CaseDetail:
        async with self._writing:
            metadata = dict((await self._open_head(key))["metadata"] or {})
            metadata["notes"] = [*metadata.get("notes", []), {"at": now(), "by": actor.email, "text": text}]
            await self.repository.update(
                key, {"metadata": metadata}, AuditEntry("CASE_NOTE_ADDED", actor.email, {"caseId": key})
            )
        return await self.case(key)

    async def add_evidence(self, key: str, data: EvidenceCreate, actor: User) -> CaseDetail:
        async with self._writing:
            await self._open_head(key)
            evidence_id = f"EV-{uuid.uuid4().hex[:12]}"
            await self.repository.add_evidence(
                key,
                {"evidenceId": evidence_id, **data.model_dump(), "metadata": {"addedBy": actor.email}},
                AuditEntry("CASE_EVIDENCE_ADDED", actor.email, {"caseId": key, "evidenceId": evidence_id}),
            )
        return await self.case(key)

    async def link_alerts(self, key: str, alert_ids: list[str], actor: User) -> CaseDetail:
        async with self._writing:
            case = await self._open_head(key)
            alerts = await self._free_alerts(alert_ids)
            metadata = dict(case["metadata"] or {})
            metadata["rules"] = sorted({*metadata.get("rules", []), *(row["rule"] for row in alerts if row["rule"])})
            metadata["changes"] = [
                *metadata.get("changes", []),
                {"at": now(), "by": actor.email, "text": f"Linked {len(alerts)} alert(s): {', '.join(alert_ids)}"},
            ]
            await self.repository.link(
                key,
                alert_ids,
                metadata,
                max([case["riskScore"] or 0, *(row["riskScore"] for row in alerts)]),
                AuditEntry("CASE_ALERTS_LINKED", actor.email, {"caseId": key, "alerts": alert_ids}),
            )
        return await self.case(key)
