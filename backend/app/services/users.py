import uuid

from starlette.concurrency import run_in_threadpool

from app.core.errors import Conflict, NotFound
from app.core.security import hash_password
from app.database.client import OrientDB
from app.repositories.audit import AuditEntry
from app.repositories.users import UserRepository
from app.schemas.users import Role, User, UserCreate, UserUpdate


class UserService:
    def __init__(self, db: OrientDB):
        self.users = UserRepository(db)

    async def get(self, user_id: str) -> User:
        row = await self.users.get(user_id)
        if row is None:
            raise NotFound("This user does not exist.")
        return User(**row)

    async def search(self, text: str | None, role: Role | None, page: int, size: int) -> tuple[list[User], int]:
        rows, total = await self.users.search(text, role, (page - 1) * size, size)
        return [User(**row) for row in rows], total

    async def create(self, data: UserCreate, actor: str) -> User:
        user_id = str(uuid.uuid4())
        password_hash = await run_in_threadpool(hash_password, data.password.get_secret_value())
        details = {"userId": user_id, "email": data.email, "role": data.role}
        try:
            await self.users.create(
                {
                    "userId": user_id,
                    "fullName": data.fullName,
                    "email": data.email,
                    "role": data.role,
                    "passwordHash": password_hash,
                },
                AuditEntry("USER_CREATED", actor, details),
                investigator=data.role == Role.INVESTIGATOR and not await self.users.is_investigator(data.email),
            )
        except Conflict:
            raise Conflict("A user with this e-mail already exists.") from None
        return await self.get(user_id)

    async def update(self, user_id: str, data: UserUpdate, actor: User) -> User:
        before = await self.get(user_id)
        if user_id == actor.userId and (
            data.isActive is False or data.role not in (None, actor.role) or data.password is not None
        ):
            # Also guarantees that an administrator always remains.
            raise Conflict("You cannot change your own role, status or password here.")

        changes = data.model_dump(exclude_none=True, exclude={"password"})
        history = {
            name: {"from": getattr(before, name), "to": value}
            for name, value in changes.items()
            if getattr(before, name) != value
        }
        if data.password is not None:
            changes["passwordHash"] = await run_in_threadpool(hash_password, data.password.get_secret_value())
            history["password"] = "reset"  # noqa: S105 - a note for the audit log
        if not history:
            return before
        after = before.model_copy(update={name: value for name, value in changes.items() if name != "passwordHash"})
        await self.users.update(
            after.model_dump(),
            changes,
            revoke_sessions=data.password is not None or data.isActive is False,
            audit=AuditEntry("USER_UPDATED", actor.email, {"userId": user_id, "changes": history}),
            new_investigator=after.role == Role.INVESTIGATOR
            and after.isActive
            and not await self.users.is_investigator(after.email),
        )
        return await self.get(user_id)
