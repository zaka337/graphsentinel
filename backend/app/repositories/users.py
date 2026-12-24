from datetime import datetime

from app.database.client import OrientDB, Row, to_db_datetime
from app.repositories.audit import INSERT_AUDIT, AuditEntry

FIELDS = "userId, fullName, email, role, isActive, createdAt, lastLogin"
REVOKE_SESSIONS = """UPDATE UserSession SET revokedAt = sysdate()
    WHERE user.userId = :userId AND revokedAt IS NULL"""

CREATE_INVESTIGATOR = """CREATE VERTEX Investigator SET investigatorId = :userId, name = :fullName, email = :email,
    department = 'Financial Crime', status = 'ACTIVE', createdAt = sysdate()"""
SYNC_INVESTIGATOR = "UPDATE Investigator SET name = :fullName, status = :investigatorStatus WHERE email = :email"


class UserRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def get(self, user_id: str) -> Row | None:
        rows = await self.db.query(f"SELECT {FIELDS} FROM ApplicationUser WHERE userId = :userId", {"userId": user_id})
        return rows[0] if rows else None

    async def get_credentials(self, email: str) -> Row | None:
        """The only query that reads the password hash."""
        rows = await self.db.query(
            f"SELECT {FIELDS}, passwordHash FROM ApplicationUser WHERE email = :email", {"email": email}
        )
        return rows[0] if rows else None

    async def search(self, text: str | None, role: str | None, skip: int, limit: int) -> tuple[list[Row], int]:
        conditions, params = [], {}
        if text:
            conditions.append("(fullName.toLowerCase() LIKE :text OR email.toLowerCase() LIKE :text)")
            params["text"] = f"%{text.lower().replace('%', '').replace('?', '')}%"
        if role:
            conditions.append("role = :role")
            params["role"] = role
        where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
        rows = await self.db.query(
            f"SELECT {FIELDS} FROM ApplicationUser{where} ORDER BY fullName, userId SKIP :skip LIMIT :limit",
            {**params, "skip": skip, "limit": limit},
        )
        total = await self.db.query(f"SELECT count(*) AS n FROM ApplicationUser{where}", params)
        return rows, total[0]["n"]

    async def is_investigator(self, email: str) -> bool:
        return bool(await self.db.query("SELECT FROM Investigator WHERE email = :email", {"email": email}))

    async def create(self, user: Row, audit: AuditEntry, investigator: bool = False) -> None:
        await self.db.transaction(
            [
                """INSERT INTO ApplicationUser SET userId = :userId, fullName = :fullName, email = :email,
                    passwordHash = :passwordHash, role = :role, isActive = true, createdAt = sysdate()""",
                *([CREATE_INVESTIGATOR] if investigator else []),
                INSERT_AUDIT,
            ],
            {**user, **audit.params()},
        )

    async def update(
        self, user: Row, changes: Row, revoke_sessions: bool, audit: AuditEntry, new_investigator: bool = False
    ) -> None:
        """user: userId, email, fullName, role and isActive as they will be after the change."""
        # Column names come from this list, never from the request.
        allowed = [name for name in ("fullName", "role", "isActive", "passwordHash") if name in changes]
        assignments = ", ".join(f"{name} = :{name}" for name in allowed)
        statements = [f"UPDATE ApplicationUser SET {assignments} WHERE userId = :userId"]
        if revoke_sessions:
            statements.append(REVOKE_SESSIONS)
        # The graph holds investigators as vertices, because cases are assigned to them.
        statements.append(CREATE_INVESTIGATOR if new_investigator else SYNC_INVESTIGATOR)
        params = {
            "email": user["email"],
            "fullName": user["fullName"],
            "userId": user["userId"],
            "investigatorStatus": "ACTIVE" if user["isActive"] and user["role"] == "INVESTIGATOR" else "INACTIVE",
        }
        await self.db.transaction(
            [*statements, INSERT_AUDIT],
            {**params, **{name: changes[name] for name in allowed}, **audit.params()},
        )


class SessionRepository:
    def __init__(self, db: OrientDB):
        self.db = db

    async def open(self, session_id: str, user_id: str, expires_at: datetime, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                """INSERT INTO UserSession SET sessionId = :sessionId, createdAt = sysdate(),
                    expiresAt = :expiresAt,
                    user = (SELECT FROM ApplicationUser WHERE userId = :userId)""",
                # Expired sessions are of no further use; the audit log keeps the sign-ins.
                "DELETE FROM UserSession WHERE expiresAt < sysdate()",
                "UPDATE ApplicationUser SET lastLogin = sysdate() WHERE userId = :userId",
                INSERT_AUDIT,
            ],
            {
                "sessionId": session_id,
                "userId": user_id,
                "expiresAt": to_db_datetime(expires_at),
                **audit.params(),
            },
        )

    async def current_user(self, session_id: str) -> Row | None:
        """Follow the session's link to its user, but only while both are valid."""
        rows = await self.db.query(
            """SELECT user.userId AS userId, user.fullName AS fullName, user.email AS email,
                user.role AS role, user.isActive AS isActive, user.createdAt AS createdAt,
                user.lastLogin AS lastLogin
            FROM UserSession
            WHERE sessionId = :sessionId AND revokedAt IS NULL AND expiresAt > sysdate()
                AND user.isActive = true""",
            {"sessionId": session_id},
        )
        return rows[0] if rows else None

    async def close(self, session_id: str, audit: AuditEntry) -> None:
        await self.db.transaction(
            [
                """UPDATE UserSession SET revokedAt = sysdate()
                    WHERE sessionId = :sessionId AND revokedAt IS NULL""",
                INSERT_AUDIT,
            ],
            {"sessionId": session_id, **audit.params()},
        )
