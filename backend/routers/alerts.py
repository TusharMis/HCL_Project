"""Fraud investigation alert workspace and card timeline endpoints."""
from __future__ import annotations

import math

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from backend.services.data_store import store
from backend.utils.filters import df_to_records, filter_transactions, safe_float

router = APIRouter(prefix="/api", tags=["investigation"])


def _build_explanations(row: dict) -> list[str]:
    reasons = []
    if row.get("r1_high_amount") == 1:
        reasons.append(
            f"R1 High Amount (weight 0.4): ₹{row['amount']:,.2f} exceeds threshold ₹{row['r1_threshold_inr']:,.2f}."
        )
    if row.get("r2_velocity") == 1:
        reasons.append(
            f"R2 Velocity (weight 0.4): {row['txn_count_10m']} transactions on card {row['card_id']} within trailing 10 minutes."
        )
    if row.get("r3_odd_hour_or_shift") == 1:
        reasons.append(
            "R3 Odd Hour / Shift (weight 0.2): category P90+ spend during 00:00–03:59 or within 60m of a category/city shift."
        )
    if row.get("is_rapid_repeat") == 1:
        reasons.append("Flagged as rapid repeat (<= 60s, same card, amount, and category).")
    if not reasons:
        reasons.append("No fraud rules triggered.")
    return reasons


def _triggered_rules_map(alerts_long: pd.DataFrame) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = {}
    for tid, grp in alerts_long.groupby("transaction_id"):
        grouped[str(tid)] = [
            {
                "rule_name": str(r["rule_name"]),
                "rule_weight": float(r["rule_weight"]),
                "flagged_at": str(r["flagged_at"]),
            }
            for _, r in grp.iterrows()
        ]
    return grouped


@router.get("/alerts")
def list_alerts(
    risk_level: str | None = Query("all"),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
):
    scored = store.get_scored()
    flagged_csv = store.get_flagged()
    alerts_long = store.get_alerts_long()

    # Build tier summaries from flagged_transactions.csv (High/Medium) + scored/alerts_long (Low)
    # Note: Low risk (R3 only, score 0.2) is below combined_flag >= 0.4 threshold so it lives in
    # fraud_alerts_long.csv and scored_transactions.csv rather than flagged_transactions.csv.
    low_ids = set(alerts_long.loc[alerts_long["risk_level"] == "Low", "transaction_id"].astype(str))
    flagged_ids = set(flagged_csv["transaction_id"].astype(str))
    alert_universe_ids = flagged_ids | low_ids

    alert_df = scored.loc[scored["transaction_id"].isin(alert_universe_ids)].copy()

    # Apply date/category/city/search filters (excluding risk_level first so tier cards reflect filtered slice)
    base_filtered = filter_transactions(
        alert_df,
        start_date=start_date,
        end_date=end_date,
        merchant_category=merchant_category,
        city=city,
        search=search,
    )

    tiers = []
    for tier in ("High", "Medium", "Low"):
        sub = base_filtered.loc[base_filtered["risk_level"] == tier]
        cnt = int(len(sub))
        fr = int((sub["is_fraud"] == 1).sum())
        tiers.append(
            {
                "risk_level": tier,
                "alert_count": cnt,
                "fraud_count": fr,
                "precision_pct": safe_float(100.0 * fr / cnt if cnt else 0.0, 2),
                "total_amount": safe_float(sub["amount"].sum(), 2),
            }
        )

    # Filter by selected risk_level
    if risk_level and risk_level.lower() != "all":
        if risk_level not in ("High", "Medium", "Low"):
            raise HTTPException(status_code=422, detail="risk_level must be all, High, Medium, or Low.")
        filtered = base_filtered.loc[base_filtered["risk_level"] == risk_level]
    else:
        filtered = base_filtered

    # Sort High -> Medium -> Low, then by risk_score desc, amount desc
    filtered = filtered.sort_values(
        ["risk_score", "amount", "txn_ts_dt"], ascending=[False, False, False]
    )

    total = int(len(filtered))
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(page, total_pages)
    start_idx = (safe_page - 1) * page_size
    page_df = filtered.iloc[start_idx : start_idx + page_size]

    rules_lookup = _triggered_rules_map(alerts_long)
    cols = [
        "transaction_id",
        "card_id",
        "merchant_id",
        "merchant_name",
        "merchant_category",
        "city",
        "txn_ts",
        "amount",
        "risk_score",
        "risk_level",
        "r1_high_amount",
        "r2_velocity",
        "r3_odd_hour_or_shift",
        "combined_flag",
        "is_fraud",
        "gap_seconds",
        "txn_count_10m",
        "r1_threshold_inr",
    ]
    items = df_to_records(page_df[cols])
    for item in items:
        item["triggered_rules"] = rules_lookup.get(item["transaction_id"], [])

    return {
        "tiers": tiers,
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "total_pages": total_pages,
        "items": items,
    }


@router.get("/alerts/{transaction_id}")
def get_alert_detail(transaction_id: str):
    scored = store.get_scored()
    alerts_long = store.get_alerts_long()

    match = scored.loc[scored["transaction_id"] == transaction_id]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Alert transaction '{transaction_id}' not found.")

    txn_row = df_to_records(match.drop(columns=["txn_ts_dt"], errors="ignore"))[0]
    triggered = df_to_records(alerts_long.loc[alerts_long["transaction_id"] == transaction_id])

    card_id = txn_row["card_id"]
    card_txns = (
        scored.loc[scored["card_id"] == card_id]
        .sort_values(["txn_ts_dt", "transaction_id"], ascending=[True, True])
        .drop(columns=["txn_ts_dt"], errors="ignore")
    )

    return {
        "alert": txn_row,
        "triggered_rules": triggered,
        "explanations": _build_explanations(txn_row),
        "card_summary": {
            "card_id": card_id,
            "home_city": txn_row.get("home_city", "Unknown"),
            "card_tier": txn_row.get("card_tier", "Standard"),
            "total_transactions": int(len(card_txns)),
            "flagged_transactions": int((card_txns["combined_flag"] == 1).sum()),
            "labelled_fraud_count": int((card_txns["is_fraud"] == 1).sum()),
            "total_spend": safe_float(card_txns["amount"].sum(), 2),
        },
        "card_history": df_to_records(card_txns),
    }


@router.get("/cards/{card_id}/timeline")
def get_card_timeline(card_id: str):
    scored = store.get_scored()
    card_txns = (
        scored.loc[scored["card_id"] == card_id]
        .sort_values(["txn_ts_dt", "transaction_id"], ascending=[True, True])
        .drop(columns=["txn_ts_dt"], errors="ignore")
    )
    if card_txns.empty:
        raise HTTPException(status_code=404, detail=f"Card '{card_id}' not found.")

    records = df_to_records(card_txns)
    return {
        "card_id": card_id,
        "home_city": records[0].get("home_city", "Unknown"),
        "card_tier": records[0].get("card_tier", "Standard"),
        "total_transactions": len(records),
        "flagged_transactions": int((card_txns["combined_flag"] == 1).sum()),
        "labelled_fraud_count": int((card_txns["is_fraud"] == 1).sum()),
        "total_spend": safe_float(card_txns["amount"].sum(), 2),
        "timeline": records,
    }
