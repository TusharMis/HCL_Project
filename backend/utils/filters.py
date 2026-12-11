"""Filtering, validation, and serialization helpers for analytics endpoints."""
from __future__ import annotations

from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd
from fastapi import HTTPException

VALID_TIME_BANDS = {
    "all",
    "midnight_window",
    "night",
    "morning",
    "afternoon",
    "evening",
}

VALID_RISK_LEVELS = {"all", "High", "Medium", "Low", "None", "Unflagged"}


def validate_date_str(value: str | None, field_name: str) -> str | None:
    if value is None or value == "":
        return None
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid {field_name} '{value}'. Expected YYYY-MM-DD.",
        ) from exc
    return value


def filter_transactions(
    df: pd.DataFrame,
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    merchant_category: str | None = None,
    city: str | None = None,
    card_id: str | None = None,
    time_band: str | None = None,
    risk_level: str | None = None,
    flagged_only: bool | None = None,
    search: str | None = None,
) -> pd.DataFrame:
    """Apply vectorized filters to the scored transactions DataFrame."""
    if df.empty:
        return df

    start_date = validate_date_str(start_date, "start_date")
    end_date = validate_date_str(end_date, "end_date")
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date cannot be after end_date.",
        )

    mask = pd.Series(True, index=df.index)

    if start_date:
        mask &= df["txn_date"] >= start_date
    if end_date:
        mask &= df["txn_date"] <= end_date
    if merchant_category and merchant_category.lower() != "all":
        mask &= df["merchant_category"] == merchant_category
    if city and city.lower() != "all":
        mask &= df["city"] == city
    if card_id and card_id.strip():
        cid = card_id.strip().upper()
        mask &= df["card_id"].str.upper().str.contains(cid, regex=False, na=False)
    if time_band and time_band.lower() != "all":
        tb = time_band.lower()
        if tb not in VALID_TIME_BANDS:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid time_band '{time_band}'. Allowed: {sorted(VALID_TIME_BANDS)}",
            )
        if tb == "midnight_window":
            mask &= df["is_midnight_window"]
        elif tb == "night":
            mask &= df["txn_hour"].between(0, 3)
        elif tb == "morning":
            mask &= df["txn_hour"].between(4, 11)
        elif tb == "afternoon":
            mask &= df["txn_hour"].between(12, 17)
        elif tb == "evening":
            mask &= df["txn_hour"].between(18, 23)
    if risk_level and risk_level.lower() != "all":
        if risk_level not in VALID_RISK_LEVELS:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid risk_level '{risk_level}'.",
            )
        if risk_level == "Unflagged":
            mask &= df["combined_flag"] == 0
        else:
            mask &= df["risk_level"] == risk_level
    if flagged_only is True:
        mask &= df["combined_flag"] == 1
    elif flagged_only is False:
        mask &= df["combined_flag"] == 0

    if search and search.strip():
        q = search.strip().lower()
        mask &= (
            df["transaction_id"].str.lower().str.contains(q, regex=False, na=False)
            | df["card_id"].str.lower().str.contains(q, regex=False, na=False)
            | df["merchant_category"].str.lower().str.contains(q, regex=False, na=False)
            | df["city"].str.lower().str.contains(q, regex=False, na=False)
            | df["merchant_name"].str.lower().str.contains(q, regex=False, na=False)
        )

    return df.loc[mask]


def df_to_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Convert a DataFrame to JSON-serializable records with NaN converted to None."""
    if df.empty:
        return []
    cleaned = df.replace({np.nan: None})
    records = cleaned.to_dict(orient="records")
    for row in records:
        for k, v in row.items():
            if isinstance(v, (np.integer,)):
                row[k] = int(v)
            elif isinstance(v, (np.floating,)):
                row[k] = None if np.isnan(v) else float(v)
            elif isinstance(v, (np.bool_,)):
                row[k] = bool(v)
            elif isinstance(v, pd.Timestamp):
                row[k] = v.strftime("%Y-%m-%d %H:%M:%S")
    return records


def safe_float(val: Any, decimals: int = 2) -> float:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return 0.0
    return round(float(val), decimals)
