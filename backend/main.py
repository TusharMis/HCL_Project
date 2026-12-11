"""FraudSight FastAPI application entry point."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.config import CORS_ORIGINS, ROOT_DIR
from backend.routers import alerts, analytics, health, overview, quality, rules, transactions
from backend.services.data_store import store

FRONTEND_DIST_DIR = (ROOT_DIR / "frontend" / "dist").resolve()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    store.ensure_loaded()
    yield


app = FastAPI(
    title="FraudSight Transaction Intelligence API",
    description="Offline credit card transaction & fraud pattern analytics API backed by project CSV outputs.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(overview.router)
app.include_router(analytics.router)
app.include_router(rules.router)
app.include_router(transactions.router)
app.include_router(alerts.router)
app.include_router(quality.router)

assets_dir = FRONTEND_DIST_DIR / "assets"
if assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=assets_dir), name="frontend-assets")


@app.get("/", include_in_schema=False)
def root():
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {
        "service": "FraudSight API",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")

    index_file = FRONTEND_DIST_DIR / "index.html"
    if not index_file.is_file():
        raise HTTPException(status_code=404, detail="Not found.")

    candidate = (FRONTEND_DIST_DIR / full_path).resolve()
    if candidate.is_relative_to(FRONTEND_DIST_DIR) and candidate.is_file():
        return FileResponse(candidate)

    return FileResponse(index_file)
