from app.database.client import OrientDB, Row


class BenchmarkRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def latest(self) -> Row | None:
        """Written by database/benchmark.py. The application only reads it."""
        rows = await self.db.query(
            "SELECT runId, startedAt, environment, sizes, results FROM BenchmarkRun ORDER BY startedAt DESC LIMIT 1"
        )
        return rows[0] if rows else None
