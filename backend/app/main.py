from __future__ import annotations

import asyncio
import contextlib
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import SessionLocal, init_db
from app.mcp_server import build_mcp_asgi_app, mcp_server
from app.routers import auth, chat, commerce
from app.seed import seed_database
from app.simulator import simulator_loop

logger = logging.getLogger("twiggy.main")


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as db:
        try:
            stats = seed_database(db)
            logger.info("Database ready: %s", stats)
        except Exception as exc:
            logger.warning("Dataset seed skipped or failed: %s", exc)

    sim_task = None
    if settings.simulator_auto_advance_seconds > 0:
        sim_task = asyncio.create_task(simulator_loop())

    async with mcp_server.session_manager.run():
        try:
            yield
        finally:
            if sim_task:
                sim_task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await sim_task


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Twiggy Genie — AI-powered food ordering platform with authenticated REST API, "
        "official Streamable HTTP MCP server at /mcp, strict backend guardrails, and Genie AI agent."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id", "WWW-Authenticate"],
)

app.include_router(auth.router)
app.include_router(commerce.router)
app.include_router(chat.router)


@app.get("/api/health")
def health_check():
    from app.models import Dish, Restaurant

    with SessionLocal() as db:
        r_count = db.query(Restaurant).count()
        d_count = db.query(Dish).count()
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "restaurants": r_count,
        "dishes": d_count,
        "mcp_path": "/mcp",
        "database_backend": settings.database_backend,
        "agent_mode": "gemini" if settings.gemini_configured else "local_nlu_fallback",
        "gemini_configured": settings.gemini_configured,
        "warning": (
            None
            if settings.gemini_configured
            else "GEMINI_API_KEY is not configured; Genie is running in local_nlu_fallback mode."
        ),
    }


# Mount official authenticated Streamable HTTP MCP server at /mcp
# Normalize exact /mcp path to /mcp/ before Starlette Mount routing so clients
# posting to /mcp (without trailing slash) never get a 307 redirect.
mcp_asgi_app = build_mcp_asgi_app()
app.mount("/mcp", mcp_asgi_app)


@app.middleware("http")
async def normalize_mcp_path(request, call_next):
    if request.scope.get("path") == "/mcp":
        request.scope["path"] = "/mcp/"
    return await call_next(request)
