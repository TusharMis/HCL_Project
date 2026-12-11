"""
02_fraud_rules_and_evaluation.py
================================
Applies three explainable fraud rules and a weighted combined risk score to the
star-schema fact table, reconciles flags against the ground-truth `is_fraud`
label, and reports Precision, Recall, F1 and the confusion matrix for every rule.

Usage
-----
    python src/02_fraud_rules_and_evaluation.py

Rules (unsupervised: no threshold is learned from `is_fraud`)
-------------------------------------------------------------
R1  HIGH_AMOUNT           amount > max(card P95 [needs >=5 txns], category IQR fence)
R2  VELOCITY              >= 3 transactions on the same card in the trailing
                          10-minute window [t-600s, t] (inclusive). Computed on epoch seconds,
                          so a window crossing 23:59:59 -> 00:00:00 is handled.
R3  ODD_HOUR_OR_SHIFT     amount >= category P90 AND (hour in 00:00-03:59
                          OR, within 60 min of the card's previous txn, the
                          merchant category or the city changed)
Combined engine: score = 0.4*R1 + 0.4*R2 + 0.2*R3, alert when score >= 0.4.
"""
from __future__ import annotations

import logging
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score

ROOT = Path(__file__).resolve().parents[1]
PROC_DIR = ROOT / "data" / "processed"
OUT_DIR = ROOT / "outputs"
LOG_DIR = ROOT / "logs"

log = logging.getLogger("rules")

EPOCH = pd.Timestamp("1970-01-01")
MIN_CARD_HISTORY = 5
VELOCITY_WINDOW_SEC = 600
VELOCITY_MIN_TXNS = 3
HIGH_VALUE_QUANTILE = 0.90
NIGHT_HOURS = [0, 1, 2, 3]          # 00:00 - 03:59
SHIFT_WINDOW_SEC = 3600
ALERT_THRESHOLD = 0.4

RULE_WEIGHTS = {"R1_HIGH_AMOUNT": 0.4, "R2_VELOCITY": 0.4, "R3_ODD_HOUR_OR_SHIFT": 0.2}
RULE_COLUMNS = {"R1_HIGH_AMOUNT": "r1_high_amount",
                "R2_VELOCITY": "r2_velocity",
                "R3_ODD_HOUR_OR_SHIFT": "r3_odd_hour_or_shift"}


def configure_logging() -> None:
    fmt = logging.Formatter("%(asctime)s | %(levelname)-7s | %(message)s")
    log.setLevel(logging.INFO)
    log.handlers.clear()
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(fmt)
    file_handler = logging.FileHandler(LOG_DIR / "rule_evaluation_log.txt", mode="w", encoding="utf-8")
    file_handler.setFormatter(fmt)
    log.addHandler(console)
    log.addHandler(file_handler)


# ----------------------------------------------------------------------------
# Velocity primitive (midnight-safe)
# ----------------------------------------------------------------------------
def velocity_counts(card_ids: np.ndarray, epoch_sec: np.ndarray,
                    window_sec: int = VELOCITY_WINDOW_SEC) -> np.ndarray:
    """
    For every transaction, count transactions on the same card whose epoch time
    lies in [t - window, t] inclusive. Uses binary search on sorted epoch seconds per card,
    so the window is a true time window: 23:58 -> 00:02 correctly yields 2 gaps.
    """
    counts = np.zeros(len(epoch_sec), dtype=np.int64)
    positions = pd.Series(np.arange(len(epoch_sec))).groupby(np.asarray(card_ids)).indices
    for pos in positions.values():
        t = epoch_sec[pos]
        order = np.argsort(t, kind="stable")
        ts = t[order]
        upper = np.searchsorted(ts, ts, side="right")
        lower = np.searchsorted(ts, ts - window_sec, side="left")
        counts[pos[order]] = upper - lower
    return counts


def self_test_midnight_velocity() -> None:
    """Unit test: a burst straddling midnight must be counted across the boundary."""
    ts = pd.to_datetime(["2026-01-01 23:58:00", "2026-01-01 23:59:30",
                         "2026-01-02 00:02:00", "2026-01-02 00:20:00"])
    epoch = np.asarray((ts - EPOCH).total_seconds(), dtype=np.int64)
    got = velocity_counts(np.array(["C1"] * 4), epoch)
    expected = np.array([1, 2, 3, 1])
    if not np.array_equal(got, expected):
        raise AssertionError(f"Midnight velocity self-test failed: got {got.tolist()}")
    log.info("Self-test PASS: midnight-crossing 10-min velocity counts = %s", got.tolist())


# ----------------------------------------------------------------------------
# Data loading
# ----------------------------------------------------------------------------
def load_inputs() -> pd.DataFrame:
    fact = pd.read_csv(
        PROC_DIR / "fact_transactions.csv",
        dtype={"transaction_id": str, "card_id": str, "merchant_id": str},
        parse_dates=["txn_ts"],
    )
    merch = pd.read_csv(PROC_DIR / "dim_merchant.csv")
    df = fact.merge(merch[["merchant_id", "merchant_category"]], on="merchant_id",
                    how="left", validate="many_to_one")
    if df["merchant_category"].isna().any():
        raise AssertionError("Unmapped merchant_id found in fact table")
    df = df.sort_values(["card_id", "txn_ts", "transaction_id"]).reset_index(drop=True)
    log.info("Loaded %s transactions (%s labelled fraud)", f"{len(df):,}", int(df["is_fraud"].sum()))
    return df


# ----------------------------------------------------------------------------
# Rules
# ----------------------------------------------------------------------------
def rule_high_amount(df: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """
    R1: amount must exceed BOTH the cardholder's own P95 and the IQR fence of the
    transaction's merchant category. Category-aware fences stop ordinary jewellery
    or electronics purchases from being compared with grocery spend.
    """
    amt = df["amount"]
    card_grp = amt.groupby(df["card_id"])
    card_n = card_grp.transform("size")
    card_p95 = card_grp.transform(lambda s: s.quantile(0.95))
    card_threshold = card_p95.where(card_n >= MIN_CARD_HISTORY, 0.0)

    cat_grp = amt.groupby(df["merchant_category"])
    q1 = cat_grp.transform(lambda s: s.quantile(0.25))
    q3 = cat_grp.transform(lambda s: s.quantile(0.75))
    category_fence = (q3 + 1.5 * (q3 - q1)).to_numpy()

    threshold = np.maximum(card_threshold.to_numpy(), category_fence)
    return (amt.to_numpy() > threshold).astype(int), threshold


def rule_velocity(df: pd.DataFrame) -> np.ndarray:
    """R2: at least 3 card transactions in the trailing 10 minutes (including this one)."""
    epoch = (df["txn_ts"] - EPOCH).dt.total_seconds().astype(np.int64).to_numpy()
    counts = velocity_counts(df["card_id"].to_numpy(), epoch)
    df["txn_count_10m"] = counts
    return (counts >= VELOCITY_MIN_TXNS).astype(int)


def rule_odd_hour_or_shift(df: pd.DataFrame) -> np.ndarray:
    """R3: high-value AND (night-time OR a sudden merchant/geo shift within 60 minutes)."""
    high_value = df["amount"] >= df.groupby("merchant_category")["amount"].transform(
        lambda s: s.quantile(HIGH_VALUE_QUANTILE))
    night = df["txn_ts"].dt.hour.isin(NIGHT_HOURS)

    by_card = df.groupby("card_id")
    prev_ts = by_card["txn_ts"].shift(1)
    prev_cat = by_card["merchant_category"].shift(1)
    prev_city = by_card["city"].shift(1)

    gap = (df["txn_ts"] - prev_ts).dt.total_seconds()
    df["gap_seconds"] = gap
    within_window = gap.between(0, SHIFT_WINDOW_SEC)
    category_shift = prev_cat.notna() & (df["merchant_category"] != prev_cat)
    known_cities = prev_city.notna() & (prev_city != "Unknown") & (df["city"] != "Unknown")
    geo_shift = known_cities & (df["city"] != prev_city)

    shift = within_window & (category_shift | geo_shift)
    return (high_value & (night | shift)).astype(int)


def apply_rules(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["r1_high_amount"], df["r1_threshold_inr"] = rule_high_amount(df)
    df["r2_velocity"] = rule_velocity(df)
    df["r3_odd_hour_or_shift"] = rule_odd_hour_or_shift(df)

    score = (RULE_WEIGHTS["R1_HIGH_AMOUNT"] * df["r1_high_amount"]
             + RULE_WEIGHTS["R2_VELOCITY"] * df["r2_velocity"]
             + RULE_WEIGHTS["R3_ODD_HOUR_OR_SHIFT"] * df["r3_odd_hour_or_shift"]).round(2)
    df["risk_score"] = score
    df["combined_flag"] = (score >= ALERT_THRESHOLD).astype(int)
    df["risk_level"] = np.select([score >= 0.8, score >= 0.4, score > 0],
                                 ["High", "Medium", "Low"], default="None")
    log.info("Rules applied. Combined engine flagged %s transactions", f"{df['combined_flag'].sum():,}")
    return df


# ----------------------------------------------------------------------------
# Evaluation
# ----------------------------------------------------------------------------
def evaluate(y_true: np.ndarray, y_pred: np.ndarray, name: str) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "rule": name,
        "flagged": int(y_pred.sum()),
        "TP": int(tp), "FP": int(fp), "FN": int(fn), "TN": int(tn),
        "precision": round(precision_score(y_true, y_pred, zero_division=0), 4),
        "recall": round(recall_score(y_true, y_pred, zero_division=0), 4),
        "f1": round(f1_score(y_true, y_pred, zero_division=0), 4),
        "false_positive_rate": round(fp / (fp + tn), 6) if (fp + tn) else 0.0,
    }


def build_metrics(df: pd.DataFrame) -> pd.DataFrame:
    y = df["is_fraud"].to_numpy()
    rows = [evaluate(y, df[col].to_numpy(), name) for name, col in RULE_COLUMNS.items()]
    rows.append(evaluate(y, df["combined_flag"].to_numpy(), "COMBINED_ENGINE"))
    return pd.DataFrame(rows)


def build_reconciliation(df: pd.DataFrame) -> pd.DataFrame:
    flagged = df["combined_flag"] == 1
    fraud = df["is_fraud"] == 1
    tp = int((flagged & fraud).sum())
    fn = int((~flagged & fraud).sum())
    return pd.DataFrame([{
        "total_transactions": len(df),
        "labelled_fraud": int(fraud.sum()),
        "engine_flagged": int(flagged.sum()),
        "flagged_and_fraud_TP": tp,
        "flagged_not_fraud_FP": int((flagged & ~fraud).sum()),
        "fraud_missed_FN": fn,
        "fraud_detection_rate_pct": round(100 * tp / (tp + fn), 2) if (tp + fn) else 0.0,
    }])


def build_alerts_long(df: pd.DataFrame) -> pd.DataFrame:
    """One row per (transaction, rule) hit. Maps 1:1 to FACT_FRAUD_ALERTS."""
    frames = []
    for rule, col in RULE_COLUMNS.items():
        hit = df.loc[df[col] == 1]
        frames.append(pd.DataFrame({
            "transaction_id": hit["transaction_id"],
            "rule_name": rule,
            "rule_weight": RULE_WEIGHTS[rule],
            "flagged_at": hit["txn_ts"].dt.strftime("%Y-%m-%d %H:%M:%S"),
            "risk_level": hit["risk_level"],
            "is_confirmed_fraud": hit["is_fraud"],
        }))
    return pd.concat(frames, ignore_index=True)


# ----------------------------------------------------------------------------
# Entry point
# ----------------------------------------------------------------------------
def main() -> None:
    for folder in (OUT_DIR, LOG_DIR):
        folder.mkdir(parents=True, exist_ok=True)
    configure_logging()
    log.info("=== 02 Fraud rules & evaluation ===")

    self_test_midnight_velocity()
    df = apply_rules(load_inputs())

    export_cols = ["transaction_id", "card_id", "merchant_id", "merchant_category", "city",
                   "txn_ts", "amount", "is_fraud", "is_night", "is_rapid_repeat",
                   "amount_outlier_iqr", "seconds_since_prev_card_txn", "gap_seconds",
                   "txn_count_10m", "r1_threshold_inr", "r1_high_amount", "r2_velocity",
                   "r3_odd_hour_or_shift", "risk_score", "risk_level", "combined_flag"]
    scored = df[export_cols].copy()
    scored["txn_ts"] = scored["txn_ts"].dt.strftime("%Y-%m-%d %H:%M:%S")
    scored["r1_threshold_inr"] = scored["r1_threshold_inr"].round(2)
    scored["gap_seconds"] = scored["gap_seconds"].round(0).astype("Int64")
    scored.to_csv(OUT_DIR / "scored_transactions.csv", index=False)

    flagged = scored.loc[scored["combined_flag"] == 1].sort_values(
        ["risk_score", "amount"], ascending=[False, False])
    flagged.to_csv(OUT_DIR / "flagged_transactions.csv", index=False)

    metrics = build_metrics(df)
    metrics.to_csv(OUT_DIR / "rule_performance_metrics.csv", index=False)

    recon = build_reconciliation(df)
    recon.to_csv(OUT_DIR / "flag_vs_label_reconciliation.csv", index=False)

    alerts = build_alerts_long(df)
    alerts.to_csv(OUT_DIR / "fraud_alerts_long.csv", index=False)

    log.info("--- Rule performance (ground truth = is_fraud) ---")
    log.info("\n%s", metrics.to_string(index=False))
    log.info("--- Flagged vs labelled reconciliation ---")
    log.info("\n%s", recon.T.to_string(header=False))
    log.info("Outputs written to outputs/: flagged_transactions.csv, rule_performance_metrics.csv, "
             "scored_transactions.csv, fraud_alerts_long.csv, flag_vs_label_reconciliation.csv")


if __name__ == "__main__":
    main()
