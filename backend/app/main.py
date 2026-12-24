from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api import audit, auth, benchmarks, cases, dashboard, graph, lab, network, risk, users
from app.api.deps import get_db
from app.core.config import Settings, get_settings
from app.core.errors import install_error_handlers
from app.database.client import OrientDB
from app.services.auth import AuthService
from app.services.cases import CaseService
from app.services.lab import LabService
from app.services.risk import RiskService


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = settings
        app.state.db = OrientDB(settings)
        app.state.auth = AuthService(app.state.db, settings)
        app.state.risk = RiskService(app.state.db)
        app.state.cases = CaseService(app.state.db)
        app.state.reader = OrientDB(settings, read_only=True)
        app.state.lab = LabService(app.state.reader, app.state.db)
        yield
        await app.state.reader.close()
        await app.state.db.close()

    app = FastAPI(title="GraphSentinel API", version="0.1.0", lifespan=lifespan)
    install_error_handlers(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def response_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    api = APIRouter(prefix="/api/v1")

    @api.get("/health", tags=["System"])
    async def health(db: Annotated[OrientDB, Depends(get_db)]) -> dict[str, str]:
        """Answers 503 when the database cannot be reached."""
        await db.query("SELECT 1 AS ok")
        return {"status": "ok"}

    for module in (auth, users, audit, dashboard, network, graph, cases, risk, lab, benchmarks):
        api.include_router(module.router)
    app.include_router(api)
    return app
