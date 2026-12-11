"""FraudSight FastAPI application entry point."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import CORS_ORIGINS
from backend.routers import alerts, analytics, health, overview, quality, rules, transactions
from backend.services.data_store import store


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


@app.get("/")
def root():
    return {
        "service": "FraudSight API",
        "docs": "/docs",
        "health": "/api/health",
    }
