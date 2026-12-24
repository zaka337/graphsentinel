"""Reads parts of the graph for the explorer: neighbourhoods, connections and single paths.

Vertices are addressed by record id ("#26:52") once they are known, which is the fastest access
OrientDB offers. Class, property and edge names come from the constants below; user input is only
ever a bound value or a number checked by the API."""

import asyncio
from dataclasses import dataclass

from app.database.client import OrientDB, Row
from app.repositories.listing import Filter


@dataclass(frozen=True)
class Kind:
    """How one vertex class appears in the explorer."""

    vertex: str
    key: str
    label: str
    category: str | None = None  # property holding LOW to CRITICAL
    status: str | None = None
    properties: tuple[str, ...] = ()


KINDS = {
    "customer": Kind("Customer", "customerId", "fullName", "riskLevel", "accountStatus", ("email", "registrationDate")),
    "account": Kind(
        "Account",
        "accountId",
        "accountId",
        "riskCategory",
        "accountStatus",
        ("accountType", "currency", "currentBalance", "openedAt", "lastActivityAt"),
    ),
    "transaction": Kind(
        "Transaction",
        "transactionId",
        "transactionId",
        "riskCategory",
        "transactionStatus",
        ("amount", "currency", "transactionType", "channel", "timestamp"),
    ),
    "merchant": Kind("Merchant", "merchantId", "merchantName", "riskCategory", "status", ("category", "country")),
    "device": Kind(
        "Device",
        "deviceId",
        "deviceId",
        properties=("deviceType", "operatingSystem", "browser", "firstSeen", "lastSeen"),
    ),
    "address": Kind(
        "IPAddress", "ipId", "ipAddress", properties=("country", "city", "isp", "isProxy", "firstSeen", "lastSeen")
    ),
    "alert": Kind("Alert", "alertId", "alertType", "severity", "status", ("description", "createdAt")),
    "case": Kind("Investigation", "caseId", "title", "priority", "status", ("createdAt",)),
    "evidence": Kind(
        "Evidence", "evidenceId", "evidenceId", properties=("evidenceType", "description", "source", "createdAt")
    ),
    "investigator": Kind("Investigator", "investigatorId", "name", status="status", properties=("department",)),
}
KIND_OF = {kind.vertex: name for name, kind in KINDS.items()}
SEARCHABLE = [name for name in KINDS if name not in ("evidence", "investigator")]

NODE_FIELDS = ", ".join(
    dict.fromkeys(
        name
        for kind in KINDS.values()
        for name in (kind.key, kind.label, kind.category, kind.status, "riskScore", *kind.properties)
        if name
    )
)
EDGE_FIELDS = (
    "transferCount",
    "paymentCount",
    "totalAmount",
    "firstTransferAt",
    "lastTransferAt",
    "lastPaymentAt",
    "lastUsedAt",
    "lastAccessAt",
    "relationshipType",
    "confidence",
)

# ASSIGNED_TO is never followed: two cases of one investigator are not related by that.
ROUTES = {
    "money": ("OWNS", "TRANSFERS_TO", "PAYS"),
    "identity": ("USES_DEVICE", "ACCESSED_FROM", "LOCATED_AT", "ASSOCIATED_WITH"),
}
ROUTES["any"] = (
    *ROUTES["money"],
    *ROUTES["identity"],
    "INITIATED",
    "RECEIVED_BY",
    "GENERATED_ALERT",
    "INVESTIGATED_IN",
    "CONTAINS_EVIDENCE",
)
MAX_PATH = 12  # steps


def readable(name: str, value):
    """Dates leave the database as UTC text without saying so."""
    if isinstance(value, str) and len(value) == 19 and value[10] == " ":
        if name == "registrationDate":
            return value[:10]
        if name == "timestamp" or name.endswith(("At", "Seen")):
            return value.replace(" ", "T") + "Z"
    return value


def title(text: str) -> str:
    """CIRCULAR_TRANSFER -> Circular transfer; anything else stays as it is."""
    return text.replace("_", " ").capitalize() if "_" in text and text.isupper() else text


def as_node(row: Row, depth: int | None = None) -> Row:
    name = KIND_OF[row["type"]]
    kind = KINDS[name]
    return {
        "key": row["rid"],
        "kind": name,
        "id": row[kind.key],
        "label": title(row[kind.label] or row[kind.key]),
        "depth": depth,
        "degree": row["degree"],
        "riskScore": row["riskScore"],
        "category": row[kind.category] if kind.category else None,
        "status": row[kind.status] if kind.status else None,
        "properties": {field: readable(field, row[field]) for field in kind.properties if row.get(field) is not None},
    }


def as_edge(row: Row) -> Row:
    return {
        "key": row["rid"],
        "type": row["type"],
        "source": row["fromRid"],
        "target": row["toRid"],
        "properties": {name: readable(name, row[name]) for name in EDGE_FIELDS if row.get(name) is not None},
    }


class GraphRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def locate(self, kind: str, key: str) -> str | None:
        source = KINDS[kind]
        rows = await self.db.query(f"SELECT @rid AS rid FROM {source.vertex} WHERE {source.key} = :id", {"id": key})
        return rows[0]["rid"] if rows else None

    async def around(self, start: str, depth: int, kinds: list[str], limit: int) -> dict[str, int]:
        """Record id and distance of everything within reach, nearest first.
        MAXDEPTH and LIMIT accept no parameters inside TRAVERSE in 3.2.58, so checked numbers are written in."""
        rows = await self.db.query(
            f"""SELECT @rid AS rid, $depth AS depth FROM (
                TRAVERSE both() FROM :start MAXDEPTH {int(depth)}
                WHILE $depth = 0 OR @class IN :types
                LIMIT {int(limit)} STRATEGY BREADTH_FIRST)""",
            {"start": [start], "types": [KINDS[kind].vertex for kind in kinds]},
        )
        return {row["rid"]: row["depth"] for row in rows}

    async def nodes(self, rids: list[str]) -> list[Row]:
        return await self.db.query(
            f"SELECT @rid AS rid, @class AS type, bothE().size() AS degree, {NODE_FIELDS} FROM :rids", {"rids": rids}
        )

    async def edges(self, rids: list[str], others: list[str] | None = None) -> list[Row]:
        """The edges among 'rids', and between them and 'others'."""
        fields = f"@rid AS rid, @class AS type, out AS fromRid, in AS toRid, {', '.join(EDGE_FIELDS)}"
        rows = await self.db.query(
            f"SELECT {fields} FROM (SELECT expand(bothE()) FROM :rids) WHERE out IN :all AND in IN :all",
            {"rids": rids, "all": [*rids, *(others or [])]},
        )
        # An edge between two of the vertices is found from both ends.
        return [as_edge(row) for row in {row["rid"]: row for row in rows}.values()]

    async def path(self, start: str, end: str, route: str) -> list[str]:
        """Record ids along one shortest path, in either direction of the edges. Empty when there is none.
        maxDepth counts one more than the steps: with 12, OrientDB 3.2.58 finds paths of 11 steps at most."""
        rows = await self.db.query(
            f"""SELECT shortestPath(:start, :end, 'BOTH', {list(ROUTES[route])},
                {{'maxDepth': {MAX_PATH + 1}}}) AS path""",
            {"start": start, "end": end},
        )
        return rows[0]["path"] if rows else []

    async def search(self, text: str) -> list[Row]:
        """At most five vertices of each kind whose id or name contains the text."""

        def query(name: str):
            kind = KINDS[name]
            chosen = Filter().search(text, *dict.fromkeys((kind.key, kind.label)))
            return self.db.query(
                f"SELECT {kind.key} AS id, {kind.label} AS label FROM {kind.vertex}{chosen.where} ORDER BY id LIMIT 5",
                chosen.params,
            )

        results = await asyncio.gather(*[query(name) for name in SEARCHABLE])
        return [
            {"kind": name, "id": row["id"], "label": title(row["label"])}
            for name, rows in zip(SEARCHABLE, results, strict=True)
            for row in rows
        ]

    async def totals(self) -> tuple[dict[str, int], dict[str, int]]:
        count = "SELECT @class AS type, count(*) AS n FROM {} GROUP BY @class"
        vertices, edges = await asyncio.gather(
            self.db.query(count.format("GraphEntity")), self.db.query(count.format("Relationship"))
        )
        return (
            {KIND_OF[row["type"]]: row["n"] for row in vertices if row["type"] in KIND_OF},
            {row["type"]: row["n"] for row in edges},
        )
