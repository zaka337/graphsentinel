from fastapi import APIRouter, Request, Response

from app.api.deps import SESSION_COOKIE, AppSettings, Auth, CurrentUser, SessionId
from app.schemas.users import Credentials, PasswordChange, User

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login")
async def login(
    credentials: Credentials, request: Request, response: Response, auth: Auth, settings: AppSettings
) -> User:
    address = request.client.host if request.client else "unknown"
    user, token = await auth.login(credentials, address)
    # HttpOnly keeps the token away from page scripts; SameSite=Strict stops cross-site requests.
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_hours * 3600,
        httponly=True,
        samesite="strict",
        secure=settings.cookie_secure,
    )
    return user


@router.post("/logout", status_code=204)
async def logout(response: Response, session_id: SessionId, user: CurrentUser, auth: Auth) -> None:
    await auth.logout(session_id, user)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/me")
async def me(user: CurrentUser) -> User:
    return user


@router.post("/password", status_code=204)
async def change_password(change: PasswordChange, response: Response, user: CurrentUser, auth: Auth) -> None:
    """Ends every session of this user, including the current one."""
    await auth.change_password(user, change)
    response.delete_cookie(SESSION_COOKIE)
