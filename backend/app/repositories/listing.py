"""Shared building blocks for filtered, sorted and paged lists."""

import asyncio
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from app.database.client import OrientDB, Row, to_db_datetime


@dataclass
class Filter:
    """Collects conditions written in the code and the values that belong to them."""

    conditions: list[str] = field(default_factory=list)
    params: Row = field(default_factory=dict)

    def add(self, condition: str, **values: Any) -> "Filter":
        """Adds the condition unless its value was not given."""
        if all(value is not None for value in values.values()):
            self.conditions.append(condition)
            for name, value in values.items():
                self.params[name] = to_db_datetime(value) if isinstance(value, datetime) else value
        return self

    def search(self, text: str | None, *fields: str) -> "Filter":
        if text and (words := text.lower().replace("%", "").replace("?", "").strip()):
            self.conditions.append("(" + " OR ".join(f"{name}.toLowerCase() LIKE :text" for name in fields) + ")")
            self.params["text"] = f"%{words}%"
        return self

    @property
    def where(self) -> str:
        return f" WHERE {' AND '.join(self.conditions)}" if self.conditions else ""


async def fetch_page(
    db: OrientDB, fields: str, source: str, chosen: Filter, order: str, page: int, size: int
) -> tuple[list[Row], int]:
    rows, total = await asyncio.gather(
        db.query(
            # The inner query picks the page, so the columns that follow edges are built for its rows only.
            f"""SELECT {fields} FROM (
                SELECT FROM {source}{chosen.where} ORDER BY {order} SKIP :skip LIMIT :limit)""",
            {**chosen.params, "skip": (page - 1) * size, "limit": size},
        ),
        db.query(f"SELECT count(*) AS n FROM {source}{chosen.where}", chosen.params),
    )
    return rows, total[0]["n"]
