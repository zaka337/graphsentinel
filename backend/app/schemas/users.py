from enum import StrEnum
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    SecretStr,
    StringConstraints,
    model_validator,
)

from app.schemas.common import UtcDatetime


class Role(StrEnum):
    ADMINISTRATOR = "ADMINISTRATOR"
    INVESTIGATOR = "INVESTIGATOR"
    AUDITOR = "AUDITOR"


def _check_password(value: SecretStr) -> SecretStr:
    if not 12 <= len(value.get_secret_value()) <= 128:
        raise ValueError("Use 12 to 128 characters")
    return value


Email = Annotated[EmailStr, AfterValidator(str.lower)]
NewPassword = Annotated[SecretStr, AfterValidator(_check_password)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]


class User(BaseModel):
    userId: str
    fullName: str
    email: str
    role: Role
    isActive: bool
    createdAt: UtcDatetime
    lastLogin: UtcDatetime | None = None


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fullName: Name
    email: Email
    role: Role
    password: NewPassword


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fullName: Name | None = None
    role: Role | None = None
    isActive: bool | None = None
    password: NewPassword | None = None

    @model_validator(mode="after")
    def something_to_change(self):
        if not self.model_dump(exclude_none=True):
            raise ValueError("Give at least one value to change")
        return self


class Credentials(BaseModel):
    email: Email
    password: SecretStr


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currentPassword: SecretStr
    newPassword: NewPassword
