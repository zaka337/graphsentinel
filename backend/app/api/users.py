from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import AdminUser, PageNumber, PageSize, Users
from app.schemas.common import Page
from app.schemas.users import Role, User, UserCreate, UserUpdate

router = APIRouter(prefix="/users", tags=["User management"])


@router.get("")
async def list_users(
    _: AdminUser,
    users: Users,
    search: Annotated[str | None, Query(max_length=100)] = None,
    role: Role | None = None,
    page: PageNumber = 1,
    size: PageSize = 25,
) -> Page[User]:
    items, total = await users.search(search, role, page, size)
    return Page(items=items, total=total, page=page, pageSize=size)


@router.post("", status_code=201)
async def create_user(data: UserCreate, admin: AdminUser, users: Users) -> User:
    return await users.create(data, admin.email)


@router.get("/{user_id}")
async def get_user(user_id: str, _: AdminUser, users: Users) -> User:
    return await users.get(user_id)


@router.patch("/{user_id}")
async def update_user(user_id: str, data: UserUpdate, admin: AdminUser, users: Users) -> User:
    return await users.update(user_id, data, admin)
