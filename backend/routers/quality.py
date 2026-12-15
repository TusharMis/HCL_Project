"""Data quality audit and documented insights endpoints."""
from __future__ import annotations

from fastapi import APIRouter

from backend.config import GITHUB_REPO_URL
from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["quality"])


@router.get("/data-quality")
def get_data_quality():
    store.ensure_loaded()
    return {
        "summary": store.json_data.get("data_quality_summary", {}),
        "control_totals": store.df("control_totals").to_dict(orient="records"),
        "etl_log": store.text_data.get("etl_log", ""),
        "analytics_log": store.text_data.get("analytics_log", ""),
    }


@router.get("/insights/documented")
def get_documented_insights():
    store.ensure_loaded()
    return {
        "github_url": GITHUB_REPO_URL,
        "insights_markdown": store.text_data.get("insights_doc", ""),
        "quality_markdown": store.text_data.get("quality_doc", ""),
        "statistical_tests": store.json_data.get("statistical_tests", {}),
    }
