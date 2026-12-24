import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import Settings
from app.core.errors import NotAuthenticated

ALGORITHM = "HS256"
_hasher = PasswordHasher()  # Argon2id with the library's current defaults
# Verified when the e-mail is unknown, so that both cases take equally long.
_DUMMY_HASH = _hasher.hash(uuid.uuid4().hex)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def create_token(session_id: str, expires_at: datetime, settings: Settings) -> str:
    claims = {"sid": session_id, "iat": datetime.now(UTC), "exp": expires_at}
    return jwt.encode(claims, settings.jwt_secret.get_secret_value(), ALGORITHM)


def read_token(token: str, settings: Settings) -> str:
    """Return the session id, or raise if the token is forged, expired or incomplete."""
    try:
        claims = jwt.decode(
            token, settings.jwt_secret.get_secret_value(), [ALGORITHM], options={"require": ["exp", "sid"]}
        )
    except jwt.InvalidTokenError:
        raise NotAuthenticated() from None
    return claims["sid"]


def session_expiry(settings: Settings) -> datetime:
    return datetime.now(UTC).replace(microsecond=0) + timedelta(hours=settings.session_hours)
