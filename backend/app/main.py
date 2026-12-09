from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - ensure all ORM models are registered before create_all
from app.api import ai, deliveries, incidents, inventory, suppliers, swarm, vehicles
from app.config import get_settings
from app.database import Base, SessionLocal, engine, get_db
from app.services.demo_seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    Base.metadata.create_all(bind=engine)
    if settings.demo_seed_on_startup:
        with SessionLocal() as db:
            seed_demo_data(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        description="RESQNET AI Emergency Operations Backend API (Phase 2 - SQLite Persisted DEMO Data)",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.exception_handler(Exception)
    async def sanitized_exception_handler(_request: Request, _exc: Exception):
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error. Request could not be completed."},
        )

    @app.get("/api/health", tags=["Health"])
    def health_check(db: Session = Depends(get_db)):
        db.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "database": "connected",
            "demo_mode": True,
            "gemini_integrated": True,
            "gemini_configured": settings.gemini_configured,
            "gemini_model": settings.gemini_model,
        }

    app.include_router(incidents.router, prefix="/api")
    app.include_router(suppliers.router, prefix="/api")
    app.include_router(inventory.router, prefix="/api")
    app.include_router(vehicles.router, prefix="/api")
    app.include_router(deliveries.router, prefix="/api")
    app.include_router(ai.router, prefix="/api")
    app.include_router(swarm.router, prefix="/api")

    return app


app = create_app()
