"""Health, refresh, and filter metadata endpoints."""
from __future__ import annotations

from fastapi import APIRouter

from backend.config import GITHUB_REPO_URL
from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def get_health():
    store.ensure_loaded()
    orders = store.df("enriched_orders")
    alerts = store.df("alerts")
    return {
        "status": "ok",
        "service": "RetailPulse Analytics API",
        "github_url": GITHUB_REPO_URL,
        "last_loaded_at": store.last_loaded_at,
        "total_orders": int(len(orders)),
        "total_alerts": int(len(alerts)),
        "filter_options": {
            "min_date": str(orders["order_date"].min()),
            "max_date": str(orders["order_date"].max()),
            "regions": sorted(orders["region"].unique().tolist()),
            "categories": sorted(orders["category"].unique().tolist()),
            "products": sorted(orders["product"].unique().tolist()),
            "segments": sorted(orders["segment_name"].unique().tolist()),
        },
        "alert_summary": {
            "critical": int((alerts["alert_severity"] == "Critical").sum()),
            "high": int((alerts["alert_severity"] == "High").sum()),
            "medium": int((alerts["alert_severity"] == "Medium").sum()),
        },
    }


@router.post("/refresh")
def refresh_data():
    store.reload()
    return {"status": "reloaded", "last_loaded_at": store.last_loaded_at}
