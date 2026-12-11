"""Executive overview KPIs, risk distribution, and exposure summary."""
from __future__ import annotations

from fastapi import APIRouter, Query

from backend.services.data_store import store
from backend.utils.filters import filter_transactions, safe_float

router = APIRouter(prefix="/api", tags=["overview"])


@router.get("/overview")
def get_overview(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    merchant_category: str | None = Query(None),
    city: str | None = Query(None),
    time_band: str | None = Query(None),
):
    df = filter_transactions(
        store.get_scored(),
        start_date=start_date,
        end_date=end_date,
        merchant_category=merchant_category,
        city=city,
        time_band=time_band,
    )

    total_txns = int(len(df))
    if total_txns == 0:
        return {
            "empty": True,
            "kpis": {
                "total_transactions": 0,
                "total_volume": 0.0,
                "labelled_fraud_count": 0,
                "total_fraud_loss": 0.0,
                "fraud_rate_pct": 0.0,
                "fraud_value_share_pct": 0.0,
                "avg_fraud_ticket": 0.0,
                "avg_overall_ticket": 0.0,
                "fraud_ticket_multiple": 0.0,
                "flagged_count": 0,
                "true_positive_count": 0,
            },
            "risk_distribution": [],
            "exposure_summary": {
                "fraud_loss": 0.0,
                "fraud_value_share_pct": 0.0,
                "avg_fraud_ticket": 0.0,
                "night_fraud_rate_pct": 0.0,
                "day_fraud_rate_pct": 0.0,
                "night_vs_day_multiple": 0.0,
                "night_txns": 0,
                "night_fraud_count": 0,
                "day_txns": 0,
                "day_fraud_count": 0,
            },
            "insights": [],
        }

    fraud_df = df.loc[df["is_fraud"] == 1]
    total_volume = float(df["amount"].sum())
    fraud_count = int(len(fraud_df))
    fraud_loss = float(fraud_df["amount"].sum()) if fraud_count else 0.0
    fraud_rate_pct = 100.0 * fraud_count / total_txns
    fraud_value_share_pct = (100.0 * fraud_loss / total_volume) if total_volume > 0 else 0.0
    avg_fraud_ticket = (fraud_loss / fraud_count) if fraud_count > 0 else 0.0
    avg_overall_ticket = total_volume / total_txns
    ticket_multiple = (avg_fraud_ticket / avg_overall_ticket) if avg_overall_ticket > 0 else 0.0

    flagged_mask = df["combined_flag"] == 1
    flagged_count = int(flagged_mask.sum())
    tp_count = int((flagged_mask & (df["is_fraud"] == 1)).sum())

    # Risk distribution using actual risk_level and combined_flag
    risk_levels_order = [
        ("High", "High Risk (R1 + R2)", "#ef4444"),
        ("Medium", "Medium Risk (Score >= 0.4)", "#f59e0b"),
        ("Low", "Low Risk (R3 Only, Unflagged)", "#10b981"),
        ("None", "Unflagged (No Rule Triggered)", "#475569"),
    ]
    risk_distribution = []
    for key, label, color in risk_levels_order:
        sub = df.loc[df["risk_level"] == key]
        cnt = int(len(sub))
        risk_distribution.append(
            {
                "risk_level": key,
                "label": label,
                "color": color,
                "count": cnt,
                "fraud_count": int((sub["is_fraud"] == 1).sum()),
                "flagged_by_engine": int((sub["combined_flag"] == 1).sum()),
                "total_amount": safe_float(sub["amount"].sum(), 2),
                "pct": safe_float(100.0 * cnt / total_txns, 2),
            }
        )

    # Night vs Day fraud comparison
    night_mask = df["is_night"] == 1
    night_txns = int(night_mask.sum())
    night_fraud = int((night_mask & (df["is_fraud"] == 1)).sum())
    day_txns = int((~night_mask).sum())
    day_fraud = int((~night_mask & (df["is_fraud"] == 1)).sum())

    night_rate = (100.0 * night_fraud / night_txns) if night_txns > 0 else 0.0
    day_rate = (100.0 * day_fraud / day_txns) if day_txns > 0 else 0.0
    night_multiple = (night_rate / day_rate) if day_rate > 0 else 0.0

    # Dynamic insights calculated from the filtered slice
    insights: list[dict[str, str]] = []
    if fraud_count > 0:
        cat_grp = (
            fraud_df.groupby("merchant_category")["amount"]
            .agg(["count", "sum"])
            .sort_values("sum", ascending=False)
        )
        top_cat = str(cat_grp.index[0])
        top_cat_loss = float(cat_grp.iloc[0]["sum"])
        top_cat_share = (100.0 * top_cat_loss / fraud_loss) if fraud_loss > 0 else 0.0
        insights.append(
            {
                "title": "Loss Concentration",
                "text": (
                    f"{top_cat} accounts for {top_cat_share:.1f}% of labelled fraud loss "
                    f"in the selected slice ({int(cat_grp.iloc[0]['count'])} of {fraud_count} fraud transactions)."
                ),
            }
        )

        mw_count = int(df.loc[df["is_midnight_window"] & (df["is_fraud"] == 1)].shape[0])
        mw_txns = int(df["is_midnight_window"].sum())
        mw_fraud_share = (100.0 * mw_count / fraud_count) if fraud_count > 0 else 0.0
        mw_txn_share = (100.0 * mw_txns / total_txns) if total_txns > 0 else 0.0
        insights.append(
            {
                "title": "Midnight Rollover Activity",
                "text": (
                    f"The 23:50–00:10 window represents {mw_txn_share:.2f}% of transactions ({mw_txns:,}) "
                    f"but captures {mw_fraud_share:.1f}% of labelled fraud ({mw_count} of {fraud_count})."
                ),
            }
        )

    high_df = df.loc[df["risk_level"] == "High"]
    if len(high_df) > 0:
        high_fraud = int((high_df["is_fraud"] == 1).sum())
        high_prec = 100.0 * high_fraud / len(high_df)
        insights.append(
            {
                "title": "High-Tier Rule Agreement",
                "text": (
                    f"{len(high_df)} alerts triggered both R1 and R2 in this view; "
                    f"{high_fraud} are labelled fraud ({high_prec:.1f}% observed precision)."
                ),
            }
        )

    if night_multiple > 0:
        insights.append(
            {
                "title": "Night vs Daytime Exposure",
                "text": (
                    f"Night hours (00:00–03:59) show a {night_rate:.3f}% fraud rate vs "
                    f"{day_rate:.3f}% in daytime ({night_multiple:.1f}x relative rate)."
                ),
            }
        )

    return {
        "empty": False,
        "kpis": {
            "total_transactions": total_txns,
            "total_volume": safe_float(total_volume, 2),
            "labelled_fraud_count": fraud_count,
            "total_fraud_loss": safe_float(fraud_loss, 2),
            "fraud_rate_pct": safe_float(fraud_rate_pct, 4),
            "fraud_value_share_pct": safe_float(fraud_value_share_pct, 2),
            "avg_fraud_ticket": safe_float(avg_fraud_ticket, 2),
            "avg_overall_ticket": safe_float(avg_overall_ticket, 2),
            "fraud_ticket_multiple": safe_float(ticket_multiple, 1),
            "flagged_count": flagged_count,
            "true_positive_count": tp_count,
        },
        "risk_distribution": risk_distribution,
        "exposure_summary": {
            "fraud_loss": safe_float(fraud_loss, 2),
            "fraud_value_share_pct": safe_float(fraud_value_share_pct, 2),
            "avg_fraud_ticket": safe_float(avg_fraud_ticket, 2),
            "night_fraud_rate_pct": safe_float(night_rate, 4),
            "day_fraud_rate_pct": safe_float(day_rate, 4),
            "night_vs_day_multiple": safe_float(night_multiple, 2),
            "night_txns": night_txns,
            "night_fraud_count": night_fraud,
            "day_txns": day_txns,
            "day_fraud_count": day_fraud,
        },
        "insights": insights,
    }
