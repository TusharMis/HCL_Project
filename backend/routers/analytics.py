"""Fraud analytics endpoints: trends, category, hourly, city, and time patterns."""
from __future__ import annotations

import numpy as np
import pandas as pd
from fastapi import APIRouter, Query

from backend.services.data_store import store
from backend.utils.filters import filter_transactions, safe_float

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

DAYS_ORDER = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
]


def _filtered(
    start_date: str | None,
    end_date: str | None,
    merchant_category: str | None,
    city: str | None,
    card_id: str | None,
    time_band: str | None,
) -> pd.DataFrame:
    return filter_transactions(
        store.get_scored(),
        start_date=start_date,
        end_date=end_date,
        merchant_category=merchant_category,
        city=city,
        card_id=card_id,
        time_band=time_band,
    )


@router.get("/fraud-trends")
def get_fraud_trends(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = _filtered(start_date, end_date, merchant_category, city, card_id, time_band)
    if df.empty:
        return {"daily": [], "monthly": [], "day_of_week": [], "spike_threshold_count": 0}

    # Daily aggregation
    df_tmp = df.assign(
        fraud_amt=np.where(df["is_fraud"] == 1, df["amount"], 0.0),
    )
    daily_grp = (
        df_tmp.groupby("txn_date", as_index=False)
        .agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
        .sort_values("txn_date")
    )

    mean_fc = float(daily_grp["fraud_count"].mean())
    std_fc = float(daily_grp["fraud_count"].std(ddof=0)) if len(daily_grp) > 1 else 0.0
    spike_threshold = max(3.0, mean_fc + 2.0 * std_fc)

    daily = [
        {
            "date": row["txn_date"],
            "txn_count": int(row["txn_count"]),
            "total_volume": safe_float(row["total_volume"], 2),
            "fraud_count": int(row["fraud_count"]),
            "fraud_loss": safe_float(row["fraud_loss"], 2),
            "flagged_count": int(row["flagged_count"]),
            "is_spike": bool(row["fraud_count"] >= spike_threshold and row["fraud_count"] > 0),
        }
        for _, row in daily_grp.iterrows()
    ]

    # Monthly aggregation
    monthly_grp = (
        df_tmp.groupby(["month_ym", "month_name"], as_index=False)
        .agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
        .sort_values("month_ym")
    )
    monthly = [
        {
            "month_ym": row["month_ym"],
            "month_name": row["month_name"],
            "txn_count": int(row["txn_count"]),
            "total_volume": safe_float(row["total_volume"], 2),
            "fraud_count": int(row["fraud_count"]),
            "fraud_loss": safe_float(row["fraud_loss"], 2),
            "flagged_count": int(row["flagged_count"]),
            "fraud_rate_pct": safe_float(
                100.0 * row["fraud_count"] / row["txn_count"] if row["txn_count"] else 0.0, 3
            ),
        }
        for _, row in monthly_grp.iterrows()
    ]

    # Day of week aggregation
    dow_grp = (
        df_tmp.groupby("day_name", as_index=False)
        .agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
    )
    dow_map = {row["day_name"]: row for _, row in dow_grp.iterrows()}
    day_of_week = []
    for dname in DAYS_ORDER:
        row = dow_map.get(dname)
        if row is not None:
            tc = int(row["txn_count"])
            fc = int(row["fraud_count"])
            day_of_week.append(
                {
                    "day_name": dname,
                    "short_day": dname[:3],
                    "txn_count": tc,
                    "total_volume": safe_float(row["total_volume"], 2),
                    "fraud_count": fc,
                    "fraud_loss": safe_float(row["fraud_loss"], 2),
                    "flagged_count": int(row["flagged_count"]),
                    "fraud_rate_pct": safe_float(100.0 * fc / tc if tc else 0.0, 3),
                }
            )
        else:
            day_of_week.append(
                {
                    "day_name": dname,
                    "short_day": dname[:3],
                    "txn_count": 0,
                    "total_volume": 0.0,
                    "fraud_count": 0,
                    "fraud_loss": 0.0,
                    "flagged_count": 0,
                    "fraud_rate_pct": 0.0,
                }
            )

    return {
        "daily": daily,
        "monthly": monthly,
        "day_of_week": day_of_week,
        "spike_threshold_count": safe_float(spike_threshold, 2),
    }


@router.get("/category")
def get_category_analytics(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = _filtered(start_date, end_date, merchant_category, city, card_id, time_band)
    if df.empty:
        return {"categories": [], "total_fraud_loss": 0.0}

    df_tmp = df.assign(fraud_amt=np.where(df["is_fraud"] == 1, df["amount"], 0.0))
    grp = (
        df_tmp.groupby("merchant_category", as_index=False)
        .agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
        .sort_values(["fraud_loss", "fraud_count", "total_volume"], ascending=[False, False, False])
    )
    total_fraud_loss = float(grp["fraud_loss"].sum())

    categories = []
    for _, row in grp.iterrows():
        tc = int(row["txn_count"])
        fc = int(row["fraud_count"])
        fl = float(row["fraud_loss"])
        vol = float(row["total_volume"])
        categories.append(
            {
                "category": row["merchant_category"],
                "txn_count": tc,
                "total_volume": safe_float(vol, 2),
                "fraud_count": fc,
                "fraud_loss": safe_float(fl, 2),
                "fraud_loss_share_pct": safe_float(
                    100.0 * fl / total_fraud_loss if total_fraud_loss > 0 else 0.0, 2
                ),
                "fraud_rate_pct": safe_float(100.0 * fc / tc if tc > 0 else 0.0, 3),
                "avg_ticket": safe_float(vol / tc if tc > 0 else 0.0, 2),
                "avg_fraud_ticket": safe_float(fl / fc if fc > 0 else 0.0, 2),
                "flagged_count": int(row["flagged_count"]),
            }
        )

    return {
        "categories": categories,
        "total_fraud_loss": safe_float(total_fraud_loss, 2),
    }


@router.get("/hourly")
def get_hourly_analytics(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = _filtered(start_date, end_date, merchant_category, city, card_id, time_band)
    df_tmp = df.assign(fraud_amt=np.where(df["is_fraud"] == 1, df["amount"], 0.0)) if not df.empty else df

    grp_map: dict[int, pd.Series] = {}
    if not df.empty:
        grp = df_tmp.groupby("txn_hour", as_index=False).agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
        grp_map = {int(r["txn_hour"]): r for _, r in grp.iterrows()}

    hours = []
    for h in range(24):
        row = grp_map.get(h)
        tc = int(row["txn_count"]) if row is not None else 0
        fc = int(row["fraud_count"]) if row is not None else 0
        hours.append(
            {
                "hour": h,
                "hour_label": f"{h:02d}:00",
                "txn_count": tc,
                "total_volume": safe_float(row["total_volume"], 2) if row is not None else 0.0,
                "fraud_count": fc,
                "fraud_loss": safe_float(row["fraud_loss"], 2) if row is not None else 0.0,
                "flagged_count": int(row["flagged_count"]) if row is not None else 0,
                "fraud_rate_pct": safe_float(100.0 * fc / tc if tc > 0 else 0.0, 3),
                "is_night": h in (0, 1, 2, 3),
                "is_midnight_adjacent": h in (23, 0),
            }
        )
    return {"hours": hours}


@router.get("/city")
def get_city_analytics(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = _filtered(start_date, end_date, merchant_category, city, card_id, time_band)
    if df.empty:
        return {"cities": []}

    df_tmp = df.assign(fraud_amt=np.where(df["is_fraud"] == 1, df["amount"], 0.0))
    grp = (
        df_tmp.groupby("city", as_index=False)
        .agg(
            txn_count=("transaction_id", "count"),
            total_volume=("amount", "sum"),
            fraud_count=("is_fraud", "sum"),
            fraud_loss=("fraud_amt", "sum"),
            flagged_count=("combined_flag", "sum"),
        )
        .sort_values(["fraud_loss", "fraud_count", "txn_count"], ascending=[False, False, False])
    )
    cities = [
        {
            "city": row["city"],
            "txn_count": int(row["txn_count"]),
            "total_volume": safe_float(row["total_volume"], 2),
            "fraud_count": int(row["fraud_count"]),
            "fraud_loss": safe_float(row["fraud_loss"], 2),
            "flagged_count": int(row["flagged_count"]),
            "fraud_rate_pct": safe_float(
                100.0 * row["fraud_count"] / row["txn_count"] if row["txn_count"] > 0 else 0.0, 3
            ),
        }
        for _, row in grp.iterrows()
    ]
    return {"cities": cities}


@router.get("/time-patterns")
def get_time_patterns(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    card_id: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = _filtered(start_date, end_date, merchant_category, city, card_id, time_band)
    if df.empty:
        return {
            "night_vs_day": [],
            "midnight_window": {},
            "amount_distribution": [],
            "time_bands": [],
        }

    total_txns = len(df)
    total_fraud = int((df["is_fraud"] == 1).sum())

    # Night (00:00-03:59) vs Daytime (04:00-23:59)
    night_mask = df["is_night"] == 1
    night_df = df.loc[night_mask]
    day_df = df.loc[~night_mask]

    def _period_stats(name: str, sub: pd.DataFrame) -> dict:
        n_tx = int(len(sub))
        n_fr = int((sub["is_fraud"] == 1).sum())
        vol = float(sub["amount"].sum()) if n_tx else 0.0
        floss = float(sub.loc[sub["is_fraud"] == 1, "amount"].sum()) if n_fr else 0.0
        return {
            "period": name,
            "txn_count": n_tx,
            "txn_share_pct": safe_float(100.0 * n_tx / total_txns if total_txns else 0.0, 2),
            "total_volume": safe_float(vol, 2),
            "fraud_count": n_fr,
            "fraud_share_pct": safe_float(100.0 * n_fr / total_fraud if total_fraud else 0.0, 2),
            "fraud_loss": safe_float(floss, 2),
            "fraud_rate_pct": safe_float(100.0 * n_fr / n_tx if n_tx else 0.0, 4),
        }

    night_stats = _period_stats("Night (00:00-03:59)", night_df)
    day_stats = _period_stats("Daytime (04:00-23:59)", day_df)
    night_vs_day_multiple = (
        safe_float(night_stats["fraud_rate_pct"] / day_stats["fraud_rate_pct"], 2)
        if day_stats["fraud_rate_pct"] > 0
        else 0.0
    )

    # Midnight 23:50-00:10 window
    mw_mask = df["is_midnight_window"]
    mw_df = df.loc[mw_mask]
    rest_df = df.loc[~mw_mask]
    mw_txns = int(len(mw_df))
    mw_fraud = int((mw_df["is_fraud"] == 1).sum())
    mw_fraud_loss = float(mw_df.loc[mw_df["is_fraud"] == 1, "amount"].sum()) if mw_fraud else 0.0
    mw_r2_flags = int((mw_df["r2_velocity"] == 1).sum())
    rest_txns = int(len(rest_df))
    rest_fraud = int((rest_df["is_fraud"] == 1).sum())
    mw_rate = (100.0 * mw_fraud / mw_txns) if mw_txns else 0.0
    rest_rate = (100.0 * rest_fraud / rest_txns) if rest_txns else 0.0

    midnight_window = {
        "window_label": "23:50 - 00:10",
        "window_txns": mw_txns,
        "window_txn_share_pct": safe_float(100.0 * mw_txns / total_txns if total_txns else 0.0, 2),
        "window_fraud_count": mw_fraud,
        "total_fraud_count": total_fraud,
        "window_fraud_share_pct": safe_float(100.0 * mw_fraud / total_fraud if total_fraud else 0.0, 2),
        "window_fraud_loss": safe_float(mw_fraud_loss, 2),
        "window_fraud_rate_pct": safe_float(mw_rate, 3),
        "window_r2_flags": mw_r2_flags,
        "rest_txns": rest_txns,
        "rest_fraud_count": rest_fraud,
        "rest_fraud_rate_pct": safe_float(rest_rate, 3),
        "window_vs_rest_multiple": safe_float(mw_rate / rest_rate if rest_rate > 0 else 0.0, 1),
    }

    # Amount distribution buckets
    bins = [0, 1000, 5000, 15000, 50000, 100000, float("inf")]
    labels = ["< ₹1K", "₹1K–₹5K", "₹5K–₹15K", "₹15K–₹50K", "₹50K–₹1L", "> ₹1L"]
    bucketed = pd.cut(df["amount"], bins=bins, labels=labels, right=True)
    df_amt = df.assign(bucket=bucketed, fraud_amt=np.where(df["is_fraud"] == 1, df["amount"], 0.0))
    amt_grp = df_amt.groupby("bucket", observed=False).agg(
        total_txns=("transaction_id", "count"),
        fraud_txns=("is_fraud", "sum"),
        fraud_loss=("fraud_amt", "sum"),
        total_volume=("amount", "sum"),
    )
    amount_distribution = []
    for label in labels:
        row = amt_grp.loc[label]
        tot = int(row["total_txns"])
        fr = int(row["fraud_txns"])
        amount_distribution.append(
            {
                "bucket": label,
                "total_txns": tot,
                "legit_txns": tot - fr,
                "fraud_txns": fr,
                "fraud_loss": safe_float(row["fraud_loss"], 2),
                "total_volume": safe_float(row["total_volume"], 2),
                "fraud_rate_pct": safe_float(100.0 * fr / tot if tot else 0.0, 3),
            }
        )

    # Granular 4-hour / operational time bands
    band_defs = [
        ("Night (00:00–03:59)", df["txn_hour"].between(0, 3)),
        ("Morning (04:00–11:59)", df["txn_hour"].between(4, 11)),
        ("Afternoon (12:00–17:59)", df["txn_hour"].between(12, 17)),
        ("Evening (18:00–23:59)", df["txn_hour"].between(18, 23)),
    ]
    time_bands = [_period_stats(label, df.loc[m]) for label, m in band_defs]

    return {
        "night_vs_day": [night_stats, day_stats],
        "night_vs_day_multiple": night_vs_day_multiple,
        "midnight_window": midnight_window,
        "amount_distribution": amount_distribution,
        "time_bands": time_bands,
    }
