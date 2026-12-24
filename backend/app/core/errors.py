"""Application errors and their translation into one JSON shape:
{"error": {"code": "...", "message": "...", "fields": [...]}}"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("graphsentinel")


class AppError(Exception):
    status, code, message = 500, "internal_error", "Something went wrong on the server."

    def __init__(self, message: str | None = None, headers: dict[str, str] | None = None):
        super().__init__(message or self.message)
        self.message = message or self.message
        self.headers = headers


class NotAuthenticated(AppError):
    status, code, message = 401, "not_authenticated", "Sign in to continue."


class PermissionDenied(AppError):
    status, code, message = 403, "permission_denied", "Your role does not allow this action."


class NotFound(AppError):
    status, code, message = 404, "not_found", "The requested record does not exist."


class Conflict(AppError):
    status, code, message = 409, "conflict", "The change conflicts with existing data."


class InvalidData(AppError):
    status, code, message = 422, "invalid_data", "The database rejected a value."


class TooManyAttempts(AppError):
    status, code, message = 429, "too_many_attempts", "Too many sign-in attempts. Try again later."


class DatabaseError(AppError):
    code = "database_error"
    message = "The database could not complete the request."


class DatabaseUnavailable(AppError):
    status, code, message = 503, "database_unavailable", "The database is not reachable."


def _response(status: int, code: str, message: str, headers=None, fields=None) -> JSONResponse:
    error = {"code": code, "message": message}
    if fields:
        error["fields"] = fields
    return JSONResponse({"error": error}, status, headers)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(request: Request, error: AppError):
        if error.status >= 500:
            log.error("%s %s failed: %s", request.method, request.url.path, error.__cause__ or error)
        return _response(error.status, error.code, error.message, error.headers)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, error: RequestValidationError):
        # The rejected input is left out on purpose: it could be a password.
        fields = [
            {"field": ".".join(str(part) for part in item["loc"][1:]), "message": item["msg"]}
            for item in error.errors()
        ]
        return _response(422, "invalid_request", "Some values are missing or not valid.", fields=fields)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, error: HTTPException):
        return _response(error.status_code, "http_error", str(error.detail), error.headers)

    @app.exception_handler(Exception)
    async def unexpected(request: Request, error: Exception):
        log.exception("%s %s crashed", request.method, request.url.path, exc_info=error)
        return _response(500, AppError.code, AppError.message)
