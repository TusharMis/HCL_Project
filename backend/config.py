"""Configuration for the FraudSight backend API."""
from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
OUTPUTS_DIR = ROOT_DIR / "outputs"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
RAW_DIR = ROOT_DIR / "data" / "raw"
LOGS_DIR = ROOT_DIR / "logs"
DOCS_DIR = ROOT_DIR / "docs"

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
    "scored_transactions": OUTPUTS_DIR / "scored_transactions.csv",
    "flagged_transactions": OUTPUTS_DIR / "flagged_transactions.csv",
    "fraud_alerts_long": OUTPUTS_DIR / "fraud_alerts_long.csv",
    "rule_performance_metrics": OUTPUTS_DIR / "rule_performance_metrics.csv",
    "baseline_v1_metrics": OUTPUTS_DIR / "baseline_v1_global_threshold_metrics.csv",
    "reconciliation": OUTPUTS_DIR / "flag_vs_label_reconciliation.csv",
    "dim_merchant": PROCESSED_DIR / "dim_merchant.csv",
    "dim_customer": PROCESSED_DIR / "dim_customer.csv",
    "dim_time": PROCESSED_DIR / "dim_time.csv",
    "fact_transactions": PROCESSED_DIR / "fact_transactions.csv",
    "data_quality_summary": LOGS_DIR / "data_quality_summary.json",
    "cleaning_log": LOGS_DIR / "cleaning_log.txt",
    "rule_evaluation_log": LOGS_DIR / "rule_evaluation_log.txt",
    "data_quality_report": DOCS_DIR / "03_data_quality_report.md",
    "insights_doc": DOCS_DIR / "04_insights_and_recommendations.md",
}
