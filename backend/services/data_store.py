"""Thread-safe, cached loader for all CSV, JSON, and documentation files."""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import HTTPException

from backend.config import DATA_FILES


class DataStore:
    """Loads project CSV outputs once into memory and supports explicit reload."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._loaded = False
        self._last_loaded_at: str | None = None
        self._scored: pd.DataFrame | None = None
        self._flagged: pd.DataFrame | None = None
        self._alerts_long: pd.DataFrame | None = None
        self._rule_metrics: pd.DataFrame | None = None
        self._baseline_metrics: pd.DataFrame | None = None
        self._reconciliation: pd.DataFrame | None = None
        self._dim_merchant: pd.DataFrame | None = None
        self._dim_customer: pd.DataFrame | None = None
        self._data_quality_summary: dict[str, Any] | None = None
        self._cleaning_log: str | None = None
        self._rule_eval_log: str | None = None
        self._data_quality_report: str | None = None
        self._insights_doc: str | None = None
        self._missing_files: list[str] = []
        self._errors: dict[str, str] = {}

    def ensure_loaded(self) -> None:
        with self._lock:
            if not self._loaded:
                self.reload()

    def reload(self) -> dict[str, Any]:
        with self._lock:
            self._missing_files = []
            self._errors = {}

            self._dim_merchant = self._read_csv("dim_merchant")
            self._dim_customer = self._read_csv("dim_customer")
            self._scored = self._load_scored()
            self._flagged = self._read_csv("flagged_transactions")
            self._alerts_long = self._read_csv("fraud_alerts_long")
            self._rule_metrics = self._read_csv("rule_performance_metrics")
            self._baseline_metrics = self._read_csv("baseline_v1_metrics")
            self._reconciliation = self._read_csv("reconciliation")

            self._data_quality_summary = self._read_json("data_quality_summary")
            self._cleaning_log = self._read_text("cleaning_log")
            self._rule_eval_log = self._read_text("rule_evaluation_log")
            self._data_quality_report = self._read_text("data_quality_report")
            self._insights_doc = self._read_text("insights_doc")

            self._loaded = True
            self._last_loaded_at = datetime.now(timezone.utc).isoformat()
            return self.status()

    def _read_csv(self, key: str) -> pd.DataFrame | None:
        path: Path = DATA_FILES[key]
        if not path.exists():
            self._missing_files.append(str(path.name))
            return None
        try:
            return pd.read_csv(path)
        except Exception as exc:
            self._errors[key] = f"Failed to read {path.name}: {exc}"
            return None

    def _read_json(self, key: str) -> dict[str, Any] | None:
        path: Path = DATA_FILES[key]
        if not path.exists():
            self._missing_files.append(str(path.name))
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            self._errors[key] = f"Failed to read {path.name}: {exc}"
            return None

    def _read_text(self, key: str) -> str | None:
        path: Path = DATA_FILES[key]
        if not path.exists():
            self._missing_files.append(str(path.name))
            return None
        try:
            return path.read_text(encoding="utf-8")
        except Exception as exc:
            self._errors[key] = f"Failed to read {path.name}: {exc}"
            return None

    def _load_scored(self) -> pd.DataFrame | None:
        path = DATA_FILES["scored_transactions"]
        if not path.exists():
            self._missing_files.append(path.name)
            return None
        try:
            df = pd.read_csv(
                path,
                dtype={
                    "transaction_id": str,
                    "card_id": str,
                    "merchant_id": str,
                    "merchant_category": str,
                    "city": str,
                    "risk_level": str,
                },
            )
            df["txn_ts_dt"] = pd.to_datetime(df["txn_ts"], format="%Y-%m-%d %H:%M:%S", errors="coerce")
            df["txn_date"] = df["txn_ts_dt"].dt.strftime("%Y-%m-%d")
            df["txn_hour"] = df["txn_ts_dt"].dt.hour
            df["txn_minute"] = df["txn_ts_dt"].dt.minute
            df["txn_second"] = df["txn_ts_dt"].dt.second
            df["day_name"] = df["txn_ts_dt"].dt.day_name()
            df["day_of_week"] = df["txn_ts_dt"].dt.dayofweek
            df["month_name"] = df["txn_ts_dt"].dt.month_name()
            df["month_ym"] = df["txn_ts_dt"].dt.strftime("%Y-%m")
            df["risk_level"] = df["risk_level"].fillna("None")

            # Midnight window: 23:50:00 through 00:10:00 (or <= 00:10:59; matches 23:50-00:10 check)
            secs_in_day = df["txn_hour"] * 3600 + df["txn_minute"] * 60 + df["txn_second"]
            df["is_midnight_window"] = (secs_in_day >= 23 * 3600 + 50 * 60) | (secs_in_day <= 10 * 60)

            if self._dim_merchant is not None and not self._dim_merchant.empty:
                merch_map = self._dim_merchant.set_index("merchant_id")["merchant_name"].to_dict()
                df["merchant_name"] = df["merchant_id"].map(merch_map).fillna(df["merchant_id"])
            else:
                df["merchant_name"] = df["merchant_id"]

            if self._dim_customer is not None and not self._dim_customer.empty:
                cust_city = self._dim_customer.set_index("card_id")["home_city"].to_dict()
                cust_tier = self._dim_customer.set_index("card_id")["card_tier"].to_dict()
                df["home_city"] = df["card_id"].map(cust_city).fillna("Unknown")
                df["card_tier"] = df["card_id"].map(cust_tier).fillna("Standard")
            else:
                df["home_city"] = "Unknown"
                df["card_tier"] = "Standard"

            return df
        except Exception as exc:
            self._errors["scored_transactions"] = f"Failed to parse scored_transactions.csv: {exc}"
            return None

    def status(self) -> dict[str, Any]:
        self.ensure_loaded()
        files_status = {
            name: path.exists() for name, path in DATA_FILES.items()
        }
        return {
            "loaded": self._loaded,
            "last_loaded_at": self._last_loaded_at,
            "row_counts": {
                "scored_transactions": int(len(self._scored)) if self._scored is not None else 0,
                "flagged_transactions": int(len(self._flagged)) if self._flagged is not None else 0,
                "fraud_alerts_long": int(len(self._alerts_long)) if self._alerts_long is not None else 0,
                "rule_performance_metrics": int(len(self._rule_metrics)) if self._rule_metrics is not None else 0,
            },
            "files_available": files_status,
            "missing_files": sorted(set(self._missing_files)),
            "errors": self._errors,
        }

    def get_scored(self) -> pd.DataFrame:
        self.ensure_loaded()
        if self._scored is None:
            raise HTTPException(
                status_code=503,
                detail="Dataset outputs/scored_transactions.csv is unavailable. Run the Python pipeline first.",
            )
        return self._scored

    def get_flagged(self) -> pd.DataFrame:
        self.ensure_loaded()
        if self._flagged is None:
            raise HTTPException(
                status_code=503,
                detail="Dataset outputs/flagged_transactions.csv is unavailable. Run the Python pipeline first.",
            )
        return self._flagged

    def get_alerts_long(self) -> pd.DataFrame:
        self.ensure_loaded()
        if self._alerts_long is None:
            raise HTTPException(
                status_code=503,
                detail="Dataset outputs/fraud_alerts_long.csv is unavailable.",
            )
        return self._alerts_long

    def get_rule_metrics(self) -> pd.DataFrame:
        self.ensure_loaded()
        if self._rule_metrics is None:
            raise HTTPException(
                status_code=503,
                detail="Dataset outputs/rule_performance_metrics.csv is unavailable.",
            )
        return self._rule_metrics

    def get_baseline_metrics(self) -> pd.DataFrame | None:
        self.ensure_loaded()
        return self._baseline_metrics

    def get_reconciliation(self) -> pd.DataFrame | None:
        self.ensure_loaded()
        return self._reconciliation

    def get_data_quality_bundle(self) -> dict[str, Any]:
        self.ensure_loaded()
        return {
            "summary": self._data_quality_summary,
            "cleaning_log": self._cleaning_log,
            "rule_evaluation_log": self._rule_eval_log,
            "data_quality_report_md": self._data_quality_report,
            "insights_doc_md": self._insights_doc,
            "missing_files": sorted(set(self._missing_files)),
        }


store = DataStore()
