"""Rule performance metrics, confusion matrix, baseline comparison, and risk tiers."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from backend.services.data_store import store
from backend.utils.filters import df_to_records, safe_float

router = APIRouter(prefix="/api/rules", tags=["rules"])

RULE_METADATA = {
    "COMBINED_ENGINE": {
        "display_name": "Combined Engine",
        "formula": "0.4 × R1 + 0.4 × R2 + 0.2 × R3 >= 0.4",
        "description": "Weighted multi-signal engine flagging transactions when score >= 0.4 (High >= 0.8, Medium >= 0.4).",
    },
    "R1_HIGH_AMOUNT": {
        "display_name": "R1 High Amount",
        "formula": "amount > max(card P95 [n >= 5], category IQR fence)",
        "description": "Flags spend exceeding both the cardholder's P95 and the merchant category's upper IQR fence.",
    },
    "R2_VELOCITY": {
        "display_name": "R2 Velocity",
        "formula": "count(card txns in [t - 600s, t]) >= 3",
        "description": "Detects card-testing and rapid cash-out bursts across midnight-safe 10-minute rolling windows.",
    },
    "R3_ODD_HOUR_OR_SHIFT": {
        "display_name": "R3 Odd Hour or Shift",
        "formula": "amount >= category P90 AND (00:00–03:59 OR category/city shift <= 60m)",
        "description": "Identifies high-value night transactions or sudden category/geography shifts within 60 minutes.",
    },
}


@router.get("/performance")
def get_rule_performance(rule: str | None = Query("COMBINED_ENGINE")):
    metrics_df = store.get_rule_metrics()
    baseline_df = store.get_baseline_metrics()
    recon_df = store.get_reconciliation()
    scored_df = store.get_scored()

    rules_list = []
    for _, row in metrics_df.iterrows():
        rule_id = str(row["rule"])
        meta = RULE_METADATA.get(rule_id, {"display_name": rule_id, "formula": "", "description": ""})
        rules_list.append(
            {
                "rule": rule_id,
                "display_name": meta["display_name"],
                "formula": meta["formula"],
                "description": meta["description"],
                "flagged": int(row["flagged"]),
                "TP": int(row["TP"]),
                "FP": int(row["FP"]),
                "FN": int(row["FN"]),
                "TN": int(row["TN"]),
                "precision": safe_float(row["precision"], 4),
                "precision_pct": safe_float(row["precision"] * 100.0, 2),
                "recall": safe_float(row["recall"], 4),
                "recall_pct": safe_float(row["recall"] * 100.0, 2),
                "f1": safe_float(row["f1"], 4),
                "false_positive_rate": safe_float(row["false_positive_rate"], 6),
                "fpr_pct": safe_float(row["false_positive_rate"] * 100.0, 3),
            }
        )

    valid_rules = {r["rule"] for r in rules_list}
    selected_key = rule or "COMBINED_ENGINE"
    if selected_key not in valid_rules:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid rule '{selected_key}'. Allowed: {sorted(valid_rules)}",
        )

    selected = next(r for r in rules_list if r["rule"] == selected_key)

    # Risk tier breakdown directly from scored_transactions
    tier_rows = []
    for tier_name, desc in [
        ("High", "R1 and R2 both fire (score >= 0.8)"),
        ("Medium", "One major rule fires (score 0.4–0.6)"),
        ("Low", "R3 fires alone (score 0.2, below alert threshold)"),
    ]:
        sub = scored_df.loc[scored_df["risk_level"] == tier_name]
        cnt = int(len(sub))
        fr = int((sub["is_fraud"] == 1).sum())
        tier_rows.append(
            {
                "risk_level": tier_name,
                "description": desc,
                "alerts": cnt,
                "confirmed_fraud": fr,
                "precision_pct": safe_float(100.0 * fr / cnt if cnt else 0.0, 2),
                "total_amount": safe_float(sub["amount"].sum(), 2),
            }
        )

    baseline = df_to_records(baseline_df) if baseline_df is not None else []
    reconciliation = df_to_records(recon_df)[0] if recon_df is not None and not recon_df.empty else None

    return {
        "selected_rule": selected,
        "rules": rules_list,
        "baseline_v1": baseline,
        "reconciliation": reconciliation,
        "risk_tiers": tier_rows,
    }
