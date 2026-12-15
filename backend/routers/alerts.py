"""Outlier and margin-compression alert queue endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Query

from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["alerts"])


@router.get("/alerts")
def list_alerts(
    severity: str | None = Query(None),
    region: str | None = Query(None),
    category: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=200),
):
    df = store.df("alerts")
    if severity and severity != "All":
        df = df[df["alert_severity"] == severity]
    if region and region != "All":
        df = df[df["region"] == region]
    if category and category != "All":
        df = df[df["category"] == category]

    total = int(len(df))
    start = (page - 1) * page_size
    end = start + page_size
    stats = store.json_data.get("statistical_tests", {})

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "thresholds": {
            "iqr_sales_upper_fence": stats.get("iqr_sales_upper_fence"),
            "margin_p10_threshold": stats.get("margin_p10_threshold"),
        },
        "alerts": df.iloc[start:end].to_dict(orient="records"),
    }
