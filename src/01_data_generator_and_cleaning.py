"""
01_data_generator_and_cleaning.py
=================================
Generates a realistic synthetic card-transaction dataset (~50,000 rows) with
deliberately injected data-quality issues, cleans it while logging every
decision, and exports Oracle-ready star-schema CSV files.

Usage
-----
    python src/01_data_generator_and_cleaning.py --seed 42

Cleaning principles
-------------------
* Labelled fraud rows are NEVER dropped (class-imbalance safeguard). An
  invariant check at the end asserts that every fraud transaction_id survives.
* Exact duplicates (identical fields, same transaction_id) are removed.
  Same-ID rows with different content are counted separately as conflicts.
* Rapid repeats (same card, same amount and category, new ID, seconds apart)
  are KEPT and flagged, because they may be legitimate or fraudulent.
* Amount outliers are FLAGGED, never removed.
* Midnight-crossing activity is measured on full datetimes, so no time window
  resets at 00:00:00.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
PROC_DIR = ROOT / "data" / "processed"
LOG_DIR = ROOT / "logs"

log = logging.getLogger("cleaning")

# ----------------------------------------------------------------------------
# Generator configuration
# ----------------------------------------------------------------------------
TOTAL_ROWS = 50_000             # target rows including fraud and midnight cases
N_CARDS = 2_000
N_DAYS = 181                    # 2026-01-01 .. 2026-06-30
START_TS = pd.Timestamp("2026-01-01 00:00:00")

N_HIGH_AMOUNT_FRAUD = 22        # single high-value daytime fraud
N_NIGHT_FRAUD = 18              # high-value 00:00-03:59 fraud
N_BURSTS = 11                   # card-testing bursts ...
BURST_LEN = 4                   # ... of 4 transactions each (44 rows)

N_MIDNIGHT_SINGLES = 150        # normal txns within +/-10 min of midnight
N_MIDNIGHT_PAIRS = 40           # normal pairs straddling 00:00
N_MIDNIGHT_TRIPLES = 10         # legitimate busy-midnight triples (rule-2 false positives)

N_DUPLICATES = 300              # exact duplicate rows injected
N_RAPID_REPEATS = 80            # legitimate rapid repeats (new ID, seconds apart)
N_NEGATIVE_AMOUNTS = 15         # sign-error rows on legitimate transactions
PCT_NULL_CITY = 0.012
PCT_NULL_CATEGORY = 0.004
PCT_MESSY_TEXT = 0.02
REPEAT_WINDOW_SEC = 60

N_FRAUD = N_HIGH_AMOUNT_FRAUD + N_NIGHT_FRAUD + N_BURSTS * BURST_LEN
N_MIDNIGHT = N_MIDNIGHT_SINGLES + 2 * N_MIDNIGHT_PAIRS + 3 * N_MIDNIGHT_TRIPLES
N_NORMAL = TOTAL_ROWS - N_FRAUD - N_MIDNIGHT

CITIES = ["Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai",
          "Kolkata", "Pune", "Ahmedabad", "Ghaziabad", "Jaipur"]

# category -> (median ticket size in INR, three merchant names each)
CATEGORIES = {
    "Grocery":        (1_200,  ["Big Basket Mart", "Fresh Daily Store", "Metro Grocers"]),
    "Fuel":           (2_500,  ["IndoFuel Station", "Petro Hub", "City Fuel Point"]),
    "Dining":         (900,    ["Spice Garden", "Urban Bistro", "Street Feast"]),
    "Electronics":    (15_000, ["TechWorld", "GadgetHub", "Digital Bazaar"]),
    "Travel":         (6_000,  ["SkyFare Air", "RailRide", "StayEasy Hotels"]),
    "Healthcare":     (2_000,  ["CarePlus Pharmacy", "MediLab Diagnostics", "Apollo Clinic"]),
    "Utilities":      (1_800,  ["PowerGrid Bill", "AquaFlow Water", "NetLink Broadband"]),
    "Entertainment":  (700,    ["CineMax", "StreamPlus", "FunZone Arcade"]),
    "Apparel":        (2_200,  ["Trendline", "Fabric Story", "UrbanThreads"]),
    "Online Gaming":  (500,    ["GameArena", "PlayNow Store", "QuestPlay"]),
    "Jewellery":      (25_000, ["Gold Crest", "Diamond Ray", "Silver Vault"]),
    "Money Transfer": (5_000,  ["QuickPay Remit", "SafeSend", "FastWallet"]),
}
CATEGORY_NAMES = list(CATEGORIES)
CAT_INDEX = {c: i for i, c in enumerate(CATEGORY_NAMES)}
CATEGORY_WEIGHTS = np.array([14, 8, 12, 5, 7, 6, 8, 6, 6, 5, 2, 6], dtype=float)
CATEGORY_WEIGHTS /= CATEGORY_WEIGHTS.sum()

RAW_COLUMNS = ["transaction_id", "card_id", "timestamp", "merchant_id",
               "merchant_category", "city", "amount", "is_fraud"]
TS_FMT = "%Y-%m-%d %H:%M:%S"


# ----------------------------------------------------------------------------
# Logging
# ----------------------------------------------------------------------------
def configure_logging() -> None:
    """Send log lines to the console and to logs/cleaning_log.txt."""
    fmt = logging.Formatter("%(asctime)s | %(levelname)-7s | %(message)s")
    log.setLevel(logging.INFO)
    log.handlers.clear()
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(fmt)
    file_handler = logging.FileHandler(LOG_DIR / "cleaning_log.txt", mode="w", encoding="utf-8")
    file_handler.setFormatter(fmt)
    log.addHandler(console)
    log.addHandler(file_handler)


# ----------------------------------------------------------------------------
# Synthetic data generation
# ----------------------------------------------------------------------------
def build_customers(rng: np.random.Generator) -> pd.DataFrame:
    """DIM_CUSTOMER: one row per card."""
    return pd.DataFrame({
        "card_id": [f"C{i:05d}" for i in range(1, N_CARDS + 1)],
        "home_city": rng.choice(CITIES, size=N_CARDS),
        "card_tier": rng.choice(["Standard", "Gold", "Platinum"], size=N_CARDS, p=[0.6, 0.3, 0.1]),
    })


def build_merchants() -> pd.DataFrame:
    """DIM_MERCHANT: three merchants per category, IDs M001..M036."""
    rows, n = [], 0
    for category, (_, names) in CATEGORIES.items():
        for name in names:
            n += 1
            rows.append({"merchant_id": f"M{n:03d}", "merchant_name": name,
                         "merchant_category": category})
    return pd.DataFrame(rows)


def build_dim_time() -> pd.DataFrame:
    """DIM_TIME: hourly grain. time_key = YYYYMMDDHH. One extra day covers burst spill-over."""
    hours = pd.date_range(START_TS, periods=(N_DAYS + 1) * 24, freq="h")
    return pd.DataFrame({
        "time_key": hours.strftime("%Y%m%d%H").astype(int),
        "full_hour_ts": hours.strftime(TS_FMT),
        "txn_date": hours.strftime("%Y-%m-%d"),
        "txn_hour": hours.hour,
        "day_name": hours.day_name(),
        "month_name": hours.month_name(),
        "is_night": ((hours.hour >= 0) & (hours.hour <= 3)).astype(int),
    })


def random_timestamps(rng: np.random.Generator, n: int) -> pd.DatetimeIndex:
    seconds = rng.integers(0, N_DAYS * 86_400, size=n)
    return pd.DatetimeIndex(START_TS + pd.to_timedelta(seconds, unit="s"))


def midnight_anchor(rng: np.random.Generator) -> pd.Timestamp:
    """Return an exact 00:00:00 boundary inside the observation window."""
    return START_TS + pd.Timedelta(days=int(rng.integers(1, N_DAYS)))


def merchant_ids(rng: np.random.Generator, categories) -> list[str]:
    """Pick one of the three merchants inside each category."""
    k = [CAT_INDEX[c] for c in categories]
    j = rng.integers(0, 3, len(k))
    return [f"M{3 * a + b + 1:03d}" for a, b in zip(k, j)]


def amounts(rng: np.random.Generator, categories, boost=1.0) -> np.ndarray:
    """Lognormal ticket size around each category median, scaled by `boost`."""
    median = np.array([CATEGORIES[c][0] for c in categories], dtype=float)
    noise = rng.lognormal(mean=0.0, sigma=0.5, size=len(median))
    return np.round(np.maximum(10.0, median * noise * np.asarray(boost, dtype=float)), 2)


def make_rows(rng, cards: pd.DataFrame, ts, cats, is_fraud: int,
              boost=1.0, city_override=None) -> pd.DataFrame:
    """Assemble a block of transactions. 85% of normal rows happen in the home city."""
    cats = np.asarray(cats, dtype=object)
    n = len(cats)
    if city_override is None:
        home = cards["home_city"].to_numpy(dtype=object)
        travel = rng.choice(CITIES, size=n).astype(object)
        city = np.where(rng.random(n) < 0.85, home, travel)
    else:
        city = np.asarray(city_override, dtype=object)
    return pd.DataFrame({
        "card_id": cards["card_id"].to_numpy(dtype=object),
        "timestamp": pd.DatetimeIndex(ts),
        "merchant_id": merchant_ids(rng, cats),
        "merchant_category": cats,
        "city": city,
        "amount": amounts(rng, cats, boost),
        "is_fraud": is_fraud,
    })


def generate_normal(rng, cust: pd.DataFrame, n: int) -> pd.DataFrame:
    cards = cust.iloc[rng.integers(0, len(cust), n)].reset_index(drop=True)
    cats = rng.choice(CATEGORY_NAMES, size=n, p=CATEGORY_WEIGHTS)
    return make_rows(rng, cards, random_timestamps(rng, n), cats, is_fraud=0)


def generate_fraud(rng, cust: pd.DataFrame) -> pd.DataFrame:
    """Three fraud archetypes: high-value daytime, night-time, and card-testing bursts."""
    parts = []

    n = N_HIGH_AMOUNT_FRAUD
    cards = cust.iloc[rng.integers(0, len(cust), n)].reset_index(drop=True)
    cats = rng.choice(["Electronics", "Jewellery", "Travel", "Money Transfer"], size=n)
    parts.append(make_rows(rng, cards, random_timestamps(rng, n), cats, 1,
                           boost=rng.uniform(8, 20, n)))

    n = N_NIGHT_FRAUD
    cards = cust.iloc[rng.integers(0, len(cust), n)].reset_index(drop=True)
    day = rng.integers(0, N_DAYS, n)
    secs = rng.integers(0, 4 * 3600, n)          # 00:00:00 .. 03:59:59
    ts = START_TS + pd.to_timedelta(day * 86_400 + secs, unit="s")
    cats = rng.choice(["Electronics", "Jewellery", "Online Gaming", "Money Transfer", "Travel"], size=n)
    parts.append(make_rows(rng, cards, ts, cats, 1, boost=rng.uniform(3, 8, n)))

    burst_boost = np.array([0.2, 0.5, 3.0, 8.0])  # small probe charges, then cash-out
    for _ in range(N_BURSTS):
        card_idx = int(rng.integers(0, len(cust)))
        cards = cust.iloc[[card_idx] * BURST_LEN].reset_index(drop=True)
        if rng.random() < 0.5:                    # half of bursts straddle midnight
            start = midnight_anchor(rng) - pd.Timedelta(seconds=int(rng.integers(30, 240)))
        else:
            start = random_timestamps(rng, 1)[0]
        offsets = np.concatenate([[0], np.cumsum(rng.integers(30, 120, BURST_LEN - 1))])
        ts = [start + pd.Timedelta(seconds=int(o)) for o in offsets]
        cats = rng.choice(["Online Gaming", "Money Transfer", "Apparel", "Electronics"], size=BURST_LEN)
        cities = rng.choice(CITIES, size=BURST_LEN)
        parts.append(make_rows(rng, cards, ts, cats, 1, boost=burst_boost, city_override=cities))

    return pd.concat(parts, ignore_index=True)


def generate_midnight(rng, cust: pd.DataFrame) -> pd.DataFrame:
    """Legitimate transactions around 00:00 to exercise midnight-safe window logic."""
    ts_list, card_list, cat_list = [], [], []
    for _ in range(N_MIDNIGHT_SINGLES):
        anchor = midnight_anchor(rng)
        ts_list.append(anchor + pd.Timedelta(seconds=int(rng.integers(-600, 600))))
        card_list.append(int(rng.integers(0, len(cust))))
        cat_list.append(rng.choice(CATEGORY_NAMES, p=CATEGORY_WEIGHTS))
    for _ in range(N_MIDNIGHT_PAIRS):
        anchor, card = midnight_anchor(rng), int(rng.integers(0, len(cust)))
        for offset in (-30, 20):
            ts_list.append(anchor + pd.Timedelta(seconds=offset))
            card_list.append(card)
            cat_list.append(rng.choice(CATEGORY_NAMES, p=CATEGORY_WEIGHTS))
    for _ in range(N_MIDNIGHT_TRIPLES):
        anchor, card = midnight_anchor(rng), int(rng.integers(0, len(cust)))
        for offset in (-240, -60, 150):
            ts_list.append(anchor + pd.Timedelta(seconds=offset))
            card_list.append(card)
            cat_list.append(rng.choice(CATEGORY_NAMES, p=CATEGORY_WEIGHTS))
    cards = cust.iloc[card_list].reset_index(drop=True)
    return make_rows(rng, cards, ts_list, cat_list, is_fraud=0)


def inject_issues(rng, base: pd.DataFrame) -> pd.DataFrame:
    """Add realistic data-quality defects so that the cleaning step has work to do."""
    base = base.reset_index(drop=True)
    n = len(base)
    base.insert(0, "transaction_id", [f"TXN{i:09d}" for i in range(1, n + 1)])

    idx = rng.choice(n, int(PCT_MESSY_TEXT * n), replace=False)          # messy casing/spaces
    base.loc[idx, "city"] = base.loc[idx, "city"].str.lower().map(lambda s: f"  {s} ")

    idx = rng.choice(n, int(PCT_NULL_CITY * n), replace=False)           # null city
    base.loc[idx, "city"] = np.nan

    idx = rng.choice(n, int(PCT_NULL_CATEGORY * n), replace=False)       # null category
    base.loc[idx, "merchant_category"] = np.nan                          # merchant_id kept -> recoverable

    legit = np.flatnonzero((base["is_fraud"] == 0).to_numpy())           # sign errors
    idx = rng.choice(legit, N_NEGATIVE_AMOUNTS, replace=False)
    base.loc[idx, "amount"] = -base.loc[idx, "amount"]

    dups = base.iloc[rng.choice(n, N_DUPLICATES, replace=False)].copy()  # exact duplicates

    legit_pos = np.flatnonzero(((base["is_fraud"] == 0) & (base["amount"] > 0)).to_numpy())
    reps = base.iloc[rng.choice(legit_pos, N_RAPID_REPEATS, replace=False)].copy()
    reps["timestamp"] = reps["timestamp"] + pd.to_timedelta(rng.integers(5, 40, len(reps)), unit="s")
    reps["transaction_id"] = [f"TXN{n + i:09d}" for i in range(1, len(reps) + 1)]

    out = pd.concat([base, dups, reps], ignore_index=True)
    return out.sample(frac=1.0, random_state=int(rng.integers(1_000_000_000))).reset_index(drop=True)


# ----------------------------------------------------------------------------
# Cleaning
# ----------------------------------------------------------------------------
def clean(raw: pd.DataFrame, merch: pd.DataFrame, report: dict) -> pd.DataFrame:
    """Run every cleaning step, recording counts in `report` and logging each step."""
    df = raw.copy()
    report["raw_rows"] = len(df)
    report["raw_fraud_rows"] = int(df["is_fraud"].sum())
    fraud_ids_before = set(df.loc[df["is_fraud"] == 1, "transaction_id"])
    log.info("Step 1  Parse timestamps")

    df["timestamp"] = pd.to_datetime(df["timestamp"], format=TS_FMT, errors="coerce")
    bad_ts = df["timestamp"].isna()
    report["unparseable_timestamp_rows"] = int(bad_ts.sum())
    if (bad_ts & (df["is_fraud"] == 1)).any():
        raise ValueError("Labelled fraud rows have unparseable timestamps; investigate before cleaning.")
    df = df.loc[~bad_ts].copy()

    log.info("Step 2  Standardise text (trim, title-case)")
    for col in ("card_id", "merchant_id", "merchant_category", "city"):
        df[col] = df[col].str.strip()
    df["city"] = df["city"].str.title()
    df["merchant_category"] = df["merchant_category"].str.title()

    log.info("Step 3  Recover null merchant_category from merchant master")
    cat_lookup = merch.set_index("merchant_id")["merchant_category"]
    null_cat = df["merchant_category"].isna()
    report["null_category_rows"] = int(null_cat.sum())
    df.loc[null_cat, "merchant_category"] = df.loc[null_cat, "merchant_id"].map(cat_lookup)
    report["null_category_recovered"] = int(null_cat.sum() - df["merchant_category"].isna().sum())
    df["merchant_category"] = df["merchant_category"].fillna("Unknown")

    log.info("Step 4  Null city -> 'Unknown' (row kept; fraud may depend on it)")
    null_city = df["city"].isna() | (df["city"] == "")
    report["null_city_rows"] = int(null_city.sum())
    report["null_city_fraud_rows"] = int((null_city & (df["is_fraud"] == 1)).sum())
    df.loc[null_city, "city"] = "Unknown"

    log.info("Step 5  Duplicate resolution (exact vs same-ID conflict)")
    full_dup = df.duplicated(keep="first")
    id_dup = df.duplicated(subset=["transaction_id"], keep="first")
    report["exact_duplicate_rows_removed"] = int(full_dup.sum())
    report["duplicate_id_conflicts"] = int((id_dup & ~full_dup).sum())
    report["fraud_rows_among_duplicates"] = int((id_dup & (df["is_fraud"] == 1)).sum())
    df = df.loc[~id_dup].copy()

    log.info("Step 6  Invalid amounts (<=0 or null) on legitimate rows only")
    bad_amt = df["amount"].isna() | (df["amount"] <= 0)
    if (bad_amt & (df["is_fraud"] == 1)).any():
        raise ValueError("Labelled fraud rows have invalid amounts; refusing to drop them.")
    report["invalid_amount_rows_removed"] = int(bad_amt.sum())
    df = df.loc[~bad_amt].copy()

    log.info("Step 7  Card-level sequence features (midnight-safe, full datetimes)")
    df = df.sort_values(["card_id", "timestamp", "transaction_id"]).reset_index(drop=True)
    by_card = df.groupby("card_id", sort=False)
    prev_ts = by_card["timestamp"].shift(1)
    prev_amt = by_card["amount"].shift(1)
    prev_cat = by_card["merchant_category"].shift(1)
    gap = (df["timestamp"] - prev_ts).dt.total_seconds()
    df["seconds_since_prev_card_txn"] = gap
    rapid = ((gap >= 0) & (gap <= REPEAT_WINDOW_SEC)
             & (df["amount"] == prev_amt) & (df["merchant_category"] == prev_cat))
    df["is_rapid_repeat"] = rapid.astype(int)
    report["rapid_repeat_rows_kept_flagged"] = int(rapid.sum())
    report["rapid_repeat_fraud_rows"] = int((rapid & (df["is_fraud"] == 1)).sum())

    log.info("Step 8  Midnight verification: same-card pairs <=10 min straddling 00:00")
    crosses = ((gap >= 0) & (gap <= 600)
               & (df["timestamp"].dt.normalize() != prev_ts.dt.normalize()))
    report["midnight_crossing_pairs_10min"] = int(crosses.sum())
    report["midnight_crossing_pairs_fraud"] = int((crosses & (df["is_fraud"] == 1)).sum())

    log.info("Step 9  Amount outliers (IQR) flagged, not removed")
    q1, q3 = df["amount"].quantile([0.25, 0.75])
    fence = q3 + 1.5 * (q3 - q1)
    df["amount_outlier_iqr"] = (df["amount"] > fence).astype(int)
    report["iqr_upper_fence_inr"] = round(float(fence), 2)
    report["iqr_outlier_rows"] = int(df["amount_outlier_iqr"].sum())
    report["iqr_outlier_fraud_rows"] = int(((df["amount_outlier_iqr"] == 1) & (df["is_fraud"] == 1)).sum())

    log.info("Step 10 Derived time keys and night flag (00:00-03:59)")
    hour = df["timestamp"].dt.hour
    df["time_key"] = df["timestamp"].dt.strftime("%Y%m%d%H").astype(int)
    df["txn_hour"] = hour
    df["is_night"] = hour.between(0, 3).astype(int)
    report["night_rows_00_to_04"] = int(df["is_night"].sum())

    log.info("Step 11 Invariant: no labelled fraud transaction lost")
    lost = fraud_ids_before - set(df.loc[df["is_fraud"] == 1, "transaction_id"])
    report["fraud_rows_lost"] = len(lost)
    if lost:
        raise AssertionError(f"{len(lost)} labelled fraud rows were lost during cleaning")

    report["clean_rows"] = len(df)
    report["clean_fraud_rows"] = int(df["is_fraud"].sum())
    report["fraud_rate_pct_raw"] = round(100 * report["raw_fraud_rows"] / report["raw_rows"], 4)
    report["fraud_rate_pct_clean"] = round(100 * report["clean_fraud_rows"] / report["clean_rows"], 4)
    return df


def build_fact(df: pd.DataFrame) -> pd.DataFrame:
    """FACT_TRANSACTIONS in Oracle column order."""
    fact = df.rename(columns={"timestamp": "txn_ts"})[[
        "transaction_id", "card_id", "merchant_id", "time_key", "txn_ts", "amount", "city",
        "is_fraud", "is_rapid_repeat", "seconds_since_prev_card_txn", "amount_outlier_iqr", "is_night",
    ]].copy()
    fact["txn_ts"] = fact["txn_ts"].dt.strftime(TS_FMT)
    fact["seconds_since_prev_card_txn"] = fact["seconds_since_prev_card_txn"].round().astype("Int64")
    return fact


def assert_referential_integrity(fact, cust, merch, dim_time) -> None:
    checks = {
        "fact.card_id -> dim_customer": fact["card_id"].isin(cust["card_id"]).all(),
        "fact.merchant_id -> dim_merchant": fact["merchant_id"].isin(merch["merchant_id"]).all(),
        "fact.time_key -> dim_time": fact["time_key"].isin(dim_time["time_key"]).all(),
        "fact.transaction_id unique": fact["transaction_id"].is_unique,
    }
    for name, ok in checks.items():
        log.info("FK/PK check %-34s %s", name, "PASS" if ok else "FAIL")
    if not all(checks.values()):
        raise AssertionError("Referential integrity check failed")


def write_control_totals(fact, cust, merch, dim_time) -> None:
    """Expected values that the Oracle reconciliation script compares against."""
    rows = [
        {"table_name": "FACT_TRANSACTIONS", "expected_rows": len(fact),
         "expected_fraud_rows": int(fact["is_fraud"].sum()),
         "expected_amount_sum": round(float(fact["amount"].sum()), 2)},
        {"table_name": "DIM_CUSTOMER", "expected_rows": len(cust),
         "expected_fraud_rows": None, "expected_amount_sum": None},
        {"table_name": "DIM_MERCHANT", "expected_rows": len(merch),
         "expected_fraud_rows": None, "expected_amount_sum": None},
        {"table_name": "DIM_TIME", "expected_rows": len(dim_time),
         "expected_fraud_rows": None, "expected_amount_sum": None},
    ]
    pd.DataFrame(rows).to_csv(PROC_DIR / "control_totals.csv", index=False)


# ----------------------------------------------------------------------------
# Entry point
# ----------------------------------------------------------------------------
def main() -> None:
    parser = argparse.ArgumentParser(description="Generate and clean synthetic card transactions.")
    parser.add_argument("--seed", type=int, default=42, help="RNG seed for reproducibility")
    args = parser.parse_args()

    for folder in (RAW_DIR, PROC_DIR, LOG_DIR):
        folder.mkdir(parents=True, exist_ok=True)
    configure_logging()
    log.info("=== 01 Data generation & cleaning | seed=%s ===", args.seed)

    rng = np.random.default_rng(args.seed)
    cust = build_customers(rng)
    merch = build_merchants()
    dim_time = build_dim_time()

    base = pd.concat([
        generate_normal(rng, cust, N_NORMAL),
        generate_fraud(rng, cust),
        generate_midnight(rng, cust),
    ], ignore_index=True)
    raw = inject_issues(rng, base)
    raw_out = raw.assign(timestamp=raw["timestamp"].dt.strftime(TS_FMT))[RAW_COLUMNS]
    raw_out.to_csv(RAW_DIR / "transactions_raw.csv", index=False)
    log.info("Generated raw dataset: %s rows -> data/raw/transactions_raw.csv", f"{len(raw_out):,}")

    # Re-read from disk so the cleaning step is reproducible from the raw file alone.
    raw_disk = pd.read_csv(RAW_DIR / "transactions_raw.csv",
                           dtype={"transaction_id": str, "card_id": str, "merchant_id": str})
    report: dict = {}
    clean_df = clean(raw_disk, merch, report)

    fact = build_fact(clean_df)
    assert_referential_integrity(fact, cust, merch, dim_time)

    fact.to_csv(PROC_DIR / "fact_transactions.csv", index=False)
    cust.to_csv(PROC_DIR / "dim_customer.csv", index=False)
    merch.to_csv(PROC_DIR / "dim_merchant.csv", index=False)
    dim_time.to_csv(PROC_DIR / "dim_time.csv", index=False)
    write_control_totals(fact, cust, merch, dim_time)
    (LOG_DIR / "data_quality_summary.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    log.info("--- Data quality summary ---")
    for key, value in report.items():
        log.info("%-34s %s", key, value)
    log.info("Oracle-ready files written to data/processed/")


if __name__ == "__main__":
    main()
