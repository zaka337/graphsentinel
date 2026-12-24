"""OrientDB access over its HTTP REST API. SQL stays visible in the repositories; this
module only sends it, binds parameters and translates errors."""

import asyncio
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote

import httpx

from app.core.config import Settings
from app.core.errors import AppError, Conflict, DatabaseError, DatabaseUnavailable, InvalidData

Row = dict[str, Any]

# OrientDB answers most rejected writes with HTTP 500, so the exception name decides.
_ERRORS: list[tuple[str, type[AppError], str | None]] = [
    ("ORecordDuplicatedException", Conflict, "A record with the same unique value already exists."),
    ("OConcurrentModificationException", Conflict, "Someone else changed this record. Reload and try again."),
    ("OValidationException", InvalidData, None),
]


def to_db_datetime(value: datetime) -> str:
    """The database stores UTC in the format set by 01_database_setup.sql."""
    return value.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S")


class OrientDB:
    """A small pool in which every connection keeps its own OrientDB session cookie.
    Measured on 3.2.58: ten connections sharing one session took about twice as long per query."""

    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None, read_only: bool = False):
        user, password, connections = (
            (settings.orientdb_reader_user, settings.orientdb_reader_password, 2)
            if read_only
            else (settings.orientdb_app_user, settings.orientdb_app_password, settings.orientdb_connections)
        )
        self._database = quote(settings.orientdb_database, safe="")
        tls = httpx.create_ssl_context()  # slow to build, so all connections share it
        self._clients = [
            httpx.AsyncClient(
                base_url=settings.orientdb_url,
                auth=(user, password.get_secret_value()),
                timeout=settings.orientdb_timeout_seconds,
                verify=tls,
                transport=transport,
            )
            for _ in range(connections)
        ]
        # Last in, first out: with little traffic only a few connections stay in use.
        self._idle: asyncio.LifoQueue[httpx.AsyncClient] = asyncio.LifoQueue()
        for client in self._clients:
            self._idle.put_nowait(client)

    async def close(self) -> None:
        for client in self._clients:
            await client.aclose()

    async def query(self, sql: str, params: Row | None = None) -> list[Row]:
        """Run one statement. Values belong in params (:name), never in the SQL text."""
        return await self._post("sql", sql, params)

    async def transaction(self, statements: list[str], params: Row, returns: str = "true") -> list[Row]:
        """Run all statements or none. On a version conflict OrientDB re-runs them up to 5 times."""
        script = ";\n".join(["BEGIN", *statements, "COMMIT RETRY 5", f"RETURN {returns}"]) + ";"
        return await self._post("script", script, params)

    async def _post(self, language: str, text: str, params: Row | None) -> list[Row]:
        # "/-/-1" switches off the REST API's default limit of 20 rows.
        url = f"/command/{self._database}/{language}/-/-1"
        client = await self._idle.get()
        try:
            response = await client.post(url, json={"command": text, "parameters": params or {}})
        except httpx.TransportError as error:
            raise DatabaseUnavailable() from error
        finally:
            self._idle.put_nowait(client)
        if response.is_error:
            raise self._translate(response)
        return response.json().get("result", [])

    @staticmethod
    def _translate(response: httpx.Response) -> AppError:
        try:
            detail = response.json()["errors"][0]["content"]
        except (ValueError, KeyError, IndexError, TypeError):
            detail = response.text
        for marker, error_type, message in _ERRORS:
            if marker in detail:
                return error_type(message)
        error = DatabaseError()
        # Logged by the error handler, never sent to the browser.
        error.__cause__ = RuntimeError(f"OrientDB HTTP {response.status_code}: {detail[:500]}")
        return error
