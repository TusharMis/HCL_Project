"""Thread-safe CSV/JSON in-memory store for RetailPulse backend."""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from typing import Any

import pandas as pd

from backend.config import DATA_FILES


class DataStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.loaded = False
        self.last_loaded_at: str | None = None
        self.tables: dict[str, pd.DataFrame] = {}
        self.json_data: dict[str, Any] = {}
        self.text_data: dict[str, str] = {}

    def ensure_loaded(self) -> None:
        if not self.loaded:
            self.reload()

    def reload(self) -> None:
        with self._lock:
            tables: dict[str, pd.DataFrame] = {}
            json_data: dict[str, Any] = {}
            text_data: dict[str, str] = {}

            for key, path in DATA_FILES.items():
                if not path.exists():
                    continue
                if path.suffix == ".csv":
                    tables[key] = pd.read_csv(path)
                elif path.suffix == ".json":
                    json_data[key] = json.loads(path.read_text(encoding="utf-8"))
                else:
                    text_data[key] = path.read_text(encoding="utf-8")

            self.tables = tables
            self.json_data = json_data
            self.text_data = text_data
            self.last_loaded_at = datetime.now(timezone.utc).isoformat()
            self.loaded = True

    def df(self, key: str) -> pd.DataFrame:
        self.ensure_loaded()
        return self.tables[key].copy()

    def filtered_orders(
        self,
        start_date: str | None = None,
        end_date: str | None = None,
        region: str | None = None,
        category: str | None = None,
        product: str | None = None,
        segment: str | None = None,
    ) -> pd.DataFrame:
        df = self.df("enriched_orders")
        if start_date:
            df = df[df["order_date"] >= start_date]
        if end_date:
            df = df[df["order_date"] <= end_date]
        if region and region != "All":
            df = df[df["region"] == region]
        if category and category != "All":
            df = df[df["category"] == category]
        if product and product != "All":
            df = df[df["product"] == product]
        if segment and segment != "All":
            df = df[df["segment_name"] == segment]
        return df


store = DataStore()
