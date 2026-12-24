from typing import Annotated

from fastapi import Cookie, Depends, Query, Request

from app.core.config import Settings
from app.core.errors import NotAuthenticated, PermissionDenied
from app.core.security import read_token
from app.database.client import OrientDB
from app.schemas.users import Role, User
from app.services.auth import AuthService
from app.services.users import UserService

SESSION_COOKIE = "gs_session"


def get_db(request: Request) -> OrientDB:
    return request.app.state.db


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_auth_service(request: Request) -> AuthService:
    return request.app.state.auth


def get_user_service(db: Annotated[OrientDB, Depends(get_db)]) -> UserService:
    return UserService(db)


AppSettings = Annotated[Settings, Depends(get_app_settings)]
Auth = Annotated[AuthService, Depends(get_auth_service)]
Users = Annotated[UserService, Depends(get_user_service)]


def get_session_id(settings: AppSettings, gs_session: Annotated[str | None, Cookie()] = None) -> str:
    if not gs_session:
        raise NotAuthenticated()
    return read_token(gs_session, settings)


SessionId = Annotated[str, Depends(get_session_id)]


async def get_current_user(session_id: SessionId, auth: Auth) -> User:
    """Role and status are read from the database each time, so changes apply at once."""
    row = await auth.sessions.current_user(session_id)
    if row is None:
        raise NotAuthenticated("Your session has ended. Sign in again.")
    return User(**row)


CurrentUser = Annotated[User, Depends(get_current_user)]


def require(*roles: Role):
    async def check(user: CurrentUser) -> User:
        if user.role not in roles:
            raise PermissionDenied()
        return user

    return check


AdminUser = Annotated[User, Depends(require(Role.ADMINISTRATOR))]
CaseWorker = Annotated[User, Depends(require(Role.ADMINISTRATOR, Role.INVESTIGATOR))]
AuditReader = Annotated[User, Depends(require(Role.ADMINISTRATOR, Role.AUDITOR))]
PageNumber = Annotated[int, Query(alias="page", ge=1, le=10_000)]
PageSize = Annotated[int, Query(alias="pageSize", ge=1, le=100)]
