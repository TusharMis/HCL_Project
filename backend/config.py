"""Configuration for the RetailPulse Analytics API."""
from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT_DIR / "data" / "raw"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
OUTPUTS_DIR = ROOT_DIR / "outputs"
LOGS_DIR = ROOT_DIR / "logs"
DOCS_DIR = ROOT_DIR / "docs"
SUBMISSION_DIR = ROOT_DIR / "submission"

GITHUB_REPO_URL = "https://github.com/TusharMis/HCL_Project"

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

env_origins = os.getenv("CORS_ORIGINS", "")
CORS_ORIGINS = (
    [o.strip() for o in env_origins.split(",") if o.strip()]
    if env_origins
    else DEFAULT_CORS_ORIGINS
)

DATA_FILES = {
    "enriched_orders": OUTPUTS_DIR / "enriched_orders.csv",
    "monthly_performance": OUTPUTS_DIR / "monthly_performance.csv",
    "quarterly_performance": OUTPUTS_DIR / "quarterly_performance.csv",
    "product_performance": OUTPUTS_DIR / "product_performance.csv",
    "region_category_summary": OUTPUTS_DIR / "region_category_summary.csv",
    "order_segments": OUTPUTS_DIR / "order_segments.csv",
    "alerts": OUTPUTS_DIR / "outlier_and_margin_alerts.csv",
    "statistical_tests": OUTPUTS_DIR / "statistical_tests.json",
    "dim_region": PROCESSED_DIR / "dim_region.csv",
    "dim_product": PROCESSED_DIR / "dim_product.csv",
    "dim_date": PROCESSED_DIR / "dim_date.csv",
    "fact_orders": PROCESSED_DIR / "fact_orders.csv",
    "control_totals": PROCESSED_DIR / "control_totals.csv",
    "data_quality_summary": LOGS_DIR / "data_quality_summary.json",
    "etl_log": LOGS_DIR / "etl_quality_log.txt",
    "analytics_log": LOGS_DIR / "analytics_modeling_log.txt",
    "insights_doc": DOCS_DIR / "04_insights_and_recommendations.md",
    "quality_doc": DOCS_DIR / "03_data_quality_report.md",
}
