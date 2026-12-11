"""Transaction monitoring endpoints: paginated table, detail view, and CSV export."""
from __future__ import annotations

import io
import math

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from backend.services.data_store import store
from backend.utils.filters import df_to_records, filter_transactions

router = APIRouter(prefix="/api", tags=["transactions"])

SORT_COLUMNS = {
    "txn_ts": "txn_ts_dt",
    "amount": "amount",
    "risk_score": "risk_score",
    "transaction_id": "transaction_id",
    "card_id": "card_id",
}

TABLE_COLUMNS = [
    "transaction_id",
    "card_id",
    "merchant_id",
    "merchant_name",
    "merchant_category",
    "city",
    "txn_ts",
    "txn_date",
    "amount",
    "risk_level",
    "risk_score",
    "r1_high_amount",
    "r2_velocity",
    "r3_odd_hour_or_shift",
    "combined_flag",
    "is_fraud",
    "is_night",
    "is_rapid_repeat",
    "amount_outlier_iqr",
    "gap_seconds",
    "txn_count_10m",
    "r1_threshold_inr",
]


def _apply_sort(df, sort_by: str, sort_dir: str):
    if sort_by not in SORT_COLUMNS:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid sort_by '{sort_by}'. Allowed: {sorted(SORT_COLUMNS)}",
        )
    if sort_dir not in ("asc", "desc"):
        raise HTTPException(status_code=422, detail="sort_dir must be 'asc' or 'desc'.")
    col = SORT_COLUMNS[sort_by]
    return df.sort_values([col, "transaction_id"], ascending=[sort_dir == "asc", True])


@router.get("/transactions")
def list_transactions(
    search: str | None = Query(None),
    risk_level: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    time_band: str | None = Query(None),
    flagged_only: bool | None = Query(None),
    is_fraud: int | None = Query(None),
    sort_by: str = Query("txn_ts"),
    sort_dir: str = Query("desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
):
    df = filter_transactions(
        store.get_scored(),
        start_date=start_date,
        end_date=end_date,
        merchant_category=merchant_category,
        city=city,
        card_id=card_id,
        time_band=time_band,
        risk_level=risk_level,
        flagged_only=flagged_only,
        search=search,
    )
    if is_fraud is not None:
        if is_fraud not in (0, 1):
            raise HTTPException(status_code=422, detail="is_fraud must be 0 or 1.")
        df = df.loc[df["is_fraud"] == is_fraud]

    sorted_df = _apply_sort(df, sort_by, sort_dir)
    total = int(len(sorted_df))
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(page, total_pages)
    start_idx = (safe_page - 1) * page_size
    page_df = sorted_df.iloc[start_idx : start_idx + page_size][TABLE_COLUMNS]

    return {
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "total_pages": total_pages,
        "items": df_to_records(page_df),
    }


@router.get("/transactions/{transaction_id}")
def get_transaction_detail(transaction_id: str):
    df = store.get_scored()
    match = df.loc[df["transaction_id"] == transaction_id]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Transaction '{transaction_id}' not found.")

    row = df_to_records(match.drop(columns=["txn_ts_dt"], errors="ignore"))[0]

    alerts_df = store.get_alerts_long()
    triggered = df_to_records(alerts_df.loc[alerts_df["transaction_id"] == transaction_id])

    explanations = []
    if row["r1_high_amount"] == 1:
        explanations.append(
            f"R1 High Amount triggered: amount ₹{row['amount']:,.2f} exceeded threshold ₹{row['r1_threshold_inr']:,.2f} (max of card P95 and category IQR fence)."
        )
    if row["r2_velocity"] == 1:
        explanations.append(
            f"R2 Velocity triggered: {row['txn_count_10m']} transactions on card {row['card_id']} within trailing 10 minutes (threshold >= 3)."
        )
    if row["r3_odd_hour_or_shift"] == 1:
        explanations.append(
            "R3 Odd Hour or Shift triggered: amount >= category P90 combined with odd hour (00:00–03:59) or category/city shift within 60 minutes."
        )
    if not explanations:
        explanations.append("No fraud rules triggered for this transaction.")

    return {
        "transaction": row,
        "triggered_rules": triggered,
        "explanations": explanations,
    }


@router.get("/export/transactions")
def export_transactions_csv(
    search: str | None = Query(None),
    risk_level: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    time_band: str | None = Query(None),
    flagged_only: bool | None = Query(None),
    is_fraud: int | None = Query(None),
    sort_by: str = Query("txn_ts"),
    sort_dir: str = Query("desc"),
):
    df = filter_transactions(
        store.get_scored(),
        start_date=start_date,
        end_date=end_date,
        merchant_category=merchant_category,
        city=city,
        card_id=card_id,
        time_band=time_band,
        risk_level=risk_level,
        flagged_only=flagged_only,
        search=search,
    )
    if is_fraud is not None:
        df = df.loc[df["is_fraud"] == is_fraud]

    sorted_df = _apply_sort(df, sort_by, sort_dir)
    export_cols = [
        "transaction_id",
        "card_id",
        "merchant_id",
        "merchant_name",
        "merchant_category",
        "city",
        "txn_ts",
        "amount",
        "risk_level",
        "risk_score",
        "r1_high_amount",
        "r2_velocity",
        "r3_odd_hour_or_shift",
        "combined_flag",
        "is_fraud",
        "gap_seconds",
        "txn_count_10m",
    ]
    buf = io.StringIO()
    sorted_df[export_cols].to_csv(buf, index=False)
    buf.seek(0)

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=fraud_transactions_export.csv"},
    )
