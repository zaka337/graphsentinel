from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """Read from the environment first, then from .env. The database root and admin
    passwords are deliberately not listed: the application never needs them."""

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    orientdb_url: str = "http://127.0.0.1:2480"
    orientdb_database: str = "graphsentinel"
    orientdb_app_user: str = "gs_app"
    orientdb_app_password: SecretStr
    # Role reader: used by the Database Intelligence Lab, so the database itself refuses any change.
    orientdb_reader_user: str = "gs_reader"
    orientdb_reader_password: SecretStr
    orientdb_timeout_seconds: float = 15
    orientdb_connections: int = Field(default=8, ge=1, le=32)

    jwt_secret: SecretStr = Field(min_length=32)
    session_hours: int = Field(default=8, ge=1, le=24)
    # Must be true wherever the site is served over HTTPS.
    cookie_secure: bool = False
    cors_origins: list[str] = ["http://localhost:3000"]

    # For a public demonstration, see start-public.ps1. The header must be one that the proxy in front always sets
    # itself. The visitor login is shared by strangers, so it cannot change its password, and the audit log keeps
    # neither full addresses nor e-mail addresses that belong to no account.
    client_address_header: str = ""
    visitor_email: str = ""

    login_window_seconds: int = 900
    login_attempts_per_account: int = 5
    login_attempts_per_address: int = 30


@lru_cache
def get_settings() -> Settings:
    return Settings()
