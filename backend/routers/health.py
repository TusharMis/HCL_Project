"""Health, status, filter metadata, and cache refresh endpoints."""
from __future__ import annotations

from fastapi import APIRouter

from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check():
    status = store.status()
    scored_available = status["files_available"].get("scored_transactions", False)
    filter_options = {
        "min_date": None,
        "max_date": None,
        "categories": [],
        "cities": [],
        "risk_levels": ["High", "Medium", "Low", "None"],
    }
    if scored_available:
        try:
            df = store.get_scored()
            filter_options["min_date"] = str(df["txn_date"].min())
            filter_options["max_date"] = str(df["txn_date"].max())
            filter_options["categories"] = sorted(df["merchant_category"].dropna().unique().tolist())
            filter_options["cities"] = sorted(df["city"].dropna().unique().tolist())
        except Exception:
            pass

    return {
        "status": "ok" if scored_available and not status["errors"] else "degraded",
        "last_loaded_at": status["last_loaded_at"],
        "row_counts": status["row_counts"],
        "files_available": status["files_available"],
        "missing_files": status["missing_files"],
        "errors": status["errors"],
        "filter_options": filter_options,
    }


@router.post("/refresh")
def refresh_data():
    status = store.reload()
    return {
        "status": "reloaded",
        "last_loaded_at": status["last_loaded_at"],
        "row_counts": status["row_counts"],
        "missing_files": status["missing_files"],
        "errors": status["errors"],
    }
