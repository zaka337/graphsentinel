import re
from statistics import median
from time import perf_counter

from app.core.errors import InvalidData, NotFound
from app.database.client import OrientDB, Row
from app.repositories.audit import AuditEntry, AuditRepository
from app.repositories.lab import QUERIES, QUERIES_BY_ID, LabQuery, Parameter
from app.schemas.lab import LabOutcome, LabParameter, LabQueryInfo, LabResult, LabStatement

RECORD_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,59}")


def checked(parameter: Parameter, value: int | str) -> int | str:
    if parameter.low is None:
        text = str(value).strip()
        if not RECORD_ID.fullmatch(text):
            raise InvalidData(f"{parameter.label}: enter a record id such as {parameter.default}.")
        return text
    try:
        number = int(value)
    except ValueError:
        number = None
    if number is None or not parameter.low <= number <= parameter.high:
        raise InvalidData(f"{parameter.label}: enter a whole number from {parameter.low} to {parameter.high}.")
    return number


def information(query: LabQuery) -> LabQueryInfo:
    defaults = {parameter.name: parameter.default for parameter in query.parameters if parameter.inline}
    return LabQueryInfo(
        **{name: getattr(query, name) for name in ("id", "name", "purpose", "explanation", "expected", "technique")},
        statements=[LabStatement(label=item.label, sql=item.text(defaults)) for item in query.statements],
        parameters=[
            LabParameter(**{name: getattr(item, name) for name in ("name", "label", "default", "low", "high")})
            for item in query.parameters
        ],
    )


class LabService:
    """'reader' is connected with the read-only account; 'db' only writes the audit event."""

    def __init__(self, reader: OrientDB, db: OrientDB):
        self.reader, self.audit = reader, AuditRepository(db)

    def catalogue(self) -> list[LabQueryInfo]:
        return [information(query) for query in QUERIES]

    async def run(self, query_id: str, given: dict[str, int | str], actor: str) -> LabOutcome:
        query = QUERIES_BY_ID.get(query_id)
        if query is None:
            raise NotFound("This query does not exist.")
        if unknown := set(given) - {item.name for item in query.parameters}:
            raise InvalidData(f"Unknown parameter: {', '.join(sorted(unknown))}.")
        values = {item.name: checked(item, given.get(item.name, item.default)) for item in query.parameters}
        inline = {item.name: values[item.name] for item in query.parameters if item.inline}
        bound = {name: value for name, value in values.items() if name not in inline}

        texts = [item.text(inline) for item in query.statements]
        times: list[list[float]] = [[] for _ in texts]
        answers: list[list[Row]] = [[] for _ in texts]
        # Taking turns, so a busy moment on the server does not count against one statement only.
        for _ in range(query.repeat):
            for number, sql in enumerate(texts):
                started = perf_counter()
                answers[number] = await self.reader.query(sql, bound)
                times[number].append((perf_counter() - started) * 1000)

        results = []
        for number, (statement, sql) in enumerate(zip(query.statements, texts, strict=True)):
            plan = await self.reader.query(f"PROFILE {sql}", bound)
            rows = [
                {name: value for name, value in row.items() if not name.startswith(("@", "_$$$"))}
                for row in answers[number]
            ]
            results.append(
                LabResult(
                    label=statement.label,
                    sql=sql,
                    executionMs=round(median(times[number]), 2),
                    repetitions=query.repeat,
                    records=len(rows),
                    columns=list(rows[0]) if rows else [],
                    rows=rows,
                    plan=plan[0]["executionPlan"]["prettyPrint"],
                )
            )
        await self.audit.add(AuditEntry("LAB_QUERY_RUN", actor, {"query": query.id, "parameters": values}))
        return LabOutcome(id=query.id, parameters=values, results=results)
