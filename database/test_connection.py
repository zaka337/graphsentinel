"""Checks the REST connection and what each database account may do.

    python database/test_connection.py
"""
import sys

from run_script import OrientClient, OrientError, load_env

env = load_env()
URL, DB = env["ORIENTDB_URL"], env["ORIENTDB_DATABASE"]
app = OrientClient(URL, DB, "gs_app", env["ORIENTDB_APP_PASSWORD"])
reader = OrientClient(URL, DB, "gs_reader", env["ORIENTDB_READER_PASSWORD"])
wrong = OrientClient(URL, DB, "gs_app", "wrong-password")
failures = 0


def check(name: str, passed: bool, detail: object = "") -> None:
    global failures
    failures += not passed
    print(f"{'PASS' if passed else 'FAIL'}  {name}  {detail}")


def denied(client: OrientClient, sql: str) -> tuple[bool, str]:
    # Rolled back at the end, so that nothing is lost if the database wrongly accepts the statement.
    try:
        if sql.startswith("CREATE CLASS"):  # the schema cannot change inside a transaction
            client.command(sql)
        else:
            client.script(f"BEGIN;\n{sql};\nROLLBACK;")
    except OrientError as error:
        text = str(error)
        return "permission" in text.lower() or "Invalid role" in text or "immutable" in text or "not allowed" in text or "HTTP 401" in text or "HTTP 403" in text, text[:140]
    return False, "accepted"


BY_ID = "SELECT fullName FROM Customer WHERE customerId = :id"
KEY = "DEMO-CONNECTION-TEST"

rows = app.command(BY_ID, {"id": "DEMO-C1"})
check("application account reads with a named parameter", rows == [{"fullName": "Ana Demo"}], rows)
rows = app.command(BY_ID, {"id": "x' OR '1' = '1"})
check("an injection attempt in a parameter is plain text", rows == [], rows)

# Risk assessments are the only business records this account may also delete.
app.command("DELETE FROM RiskAssessment WHERE assessmentId = :id", {"id": KEY})
app.command("""INSERT INTO RiskAssessment SET assessmentId = :id, score = 0, category = 'LOW', assessedAt = sysdate(),
    subject = (SELECT FROM Customer WHERE customerId = 'DEMO-C1')""", {"id": KEY})
rows = reader.command("SELECT assessmentId FROM RiskAssessment WHERE assessmentId = :id", {"id": KEY})
check("application account writes, reader sees it", rows == [{"assessmentId": KEY}], rows)
app.command("DELETE FROM RiskAssessment WHERE assessmentId = :id", {"id": KEY})

check("reader cannot insert", *denied(reader, "INSERT INTO AuditEvent SET eventId = 'x', eventType = 'x', actor = 'x', occurredAt = sysdate()"))
check("reader cannot delete", *denied(reader, "DELETE VERTEX Customer WHERE customerId = 'DEMO-C1'"))
check("application account cannot create a class", *denied(app, "CREATE CLASS ConnectionTest"))
check("application account cannot read password hashes", *denied(app, "SELECT name, password FROM OUser"))
check("application account cannot delete audit events", *denied(app, "DELETE FROM AuditEvent"))
check("application account cannot change a past amount", *denied(app, "UPDATE Transaction SET amount = 1 WHERE transactionId = 'DEMO-T1'"))
check("application account cannot delete a transaction", *denied(app, "DELETE VERTEX Transaction WHERE transactionId = 'DEMO-T1'"))
check("application account cannot delete an account", *denied(app, "DELETE VERTEX Account WHERE accountId = 'DEMO-A1'"))
check("application account cannot raise its own rights", *denied(app, "GRANT ALL ON database.systemclusters TO writer"))
check("wrong password is refused", *denied(wrong, "SELECT FROM Customer LIMIT 1"))

print(f"\n{failures} failure(s)")
sys.exit(1 if failures else 0)
