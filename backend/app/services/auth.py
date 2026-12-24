import uuid
from ipaddress import ip_address, ip_network

from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.core.errors import InvalidData, NotAuthenticated, PermissionDenied, TooManyAttempts
from app.core.rate_limit import RateLimiter
from app.core.security import create_token, hash_password, session_expiry, verify_password
from app.database.client import OrientDB
from app.repositories.audit import AuditEntry, AuditRepository
from app.repositories.users import SessionRepository, UserRepository
from app.schemas.users import Credentials, PasswordChange, User


def shortened(address: str) -> str:
    """Enough to tell a network, not a person."""
    try:
        version = ip_address(address).version
    except ValueError:
        return address
    return str(ip_network(f"{address}/{16 if version == 4 else 32}", strict=False))


class AuthService:
    def __init__(self, db: OrientDB, settings: Settings):
        self.settings = settings
        self.users, self.sessions, self.audit = UserRepository(db), SessionRepository(db), AuditRepository(db)
        window = settings.login_window_seconds
        self.per_account = RateLimiter(settings.login_attempts_per_account, window)
        self.per_address = RateLimiter(settings.login_attempts_per_address, window)

    async def _log(self, event: str, email: str, address: str, **details: str) -> AuditEntry:
        if self.settings.visitor_email:
            address = shortened(address)
            if await self.users.get_credentials(email) is None:
                email = "unknown account"
        return AuditEntry(event, email, {"address": address, **details})

    async def login(self, credentials: Credentials, address: str) -> tuple[User, str]:
        email = credentials.email
        # Keyed by address and e-mail together, so nobody can lock another person out from elsewhere.
        account_key = f"{address}|{email}"
        # The attempt is counted before the slow hash check, so parallel guesses cannot slip through.
        wait = self.per_address.hit(address) or self.per_account.hit(account_key)
        if wait:
            await self.audit.add(await self._log("LOGIN_BLOCKED", email, address))
            raise TooManyAttempts(headers={"Retry-After": str(wait)})

        row = await self.users.get_credentials(email)
        password = credentials.password.get_secret_value()
        valid = await run_in_threadpool(verify_password, password, row and row["passwordHash"])
        if not valid or not row["isActive"]:
            reason = "inactive account" if valid else "wrong e-mail or password"
            await self.audit.add(await self._log("LOGIN_FAILED", email, address, reason=reason))
            raise NotAuthenticated("The e-mail or password is not correct.")

        self.per_account.reset(account_key)
        session_id, expires_at = str(uuid.uuid4()), session_expiry(self.settings)
        await self.sessions.open(
            session_id, row["userId"], expires_at, await self._log("LOGIN_SUCCEEDED", email, address)
        )
        user = await self.sessions.current_user(session_id)
        if user is None:
            raise NotAuthenticated()
        return User(**user), create_token(session_id, expires_at, self.settings)

    async def logout(self, session_id: str, user: User) -> None:
        await self.sessions.close(session_id, AuditEntry("LOGOUT", user.email))

    async def change_password(self, user: User, change: PasswordChange) -> None:
        if user.email == self.settings.visitor_email.lower():
            raise PermissionDenied("This login is shared, so its password cannot be changed here.")
        row = await self.users.get_credentials(user.email)
        current = change.currentPassword.get_secret_value()
        if not await run_in_threadpool(verify_password, current, row and row["passwordHash"]):
            raise InvalidData("The current password is not correct.")
        password_hash = await run_in_threadpool(hash_password, change.newPassword.get_secret_value())
        await self.users.update(
            user.model_dump(),
            {"passwordHash": password_hash},
            revoke_sessions=True,
            audit=AuditEntry("PASSWORD_CHANGED", user.email, {"userId": user.userId}),
        )
