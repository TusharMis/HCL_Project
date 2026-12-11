# Credit Card Transaction and Fraud Pattern Analysis

An end-to-end analytics project for **Banking and Finance**. It generates a realistic synthetic
card-transaction dataset, cleans it while logging every decision, applies three explainable fraud
rules, evaluates them against ground truth, loads an Oracle star schema, and documents a Power BI
investigation dashboard.

> **Status of verification.** The Python pipeline has been run end to end with `--seed 42` and every
> number in `docs/` comes from that run. The Oracle SQL was checked for syntax with an Oracle-dialect
> parser; it has not been executed against a live database in this build. Expected results are
> listed in `sql/03`, Part 5, so the first live run can be checked against them.

## Highlights

| Metric | Value (seed 42) |
|--------|-----------------|
| Cleaned transactions | 50,065 across 2,000 cards, 181 days |
| Labelled fraud | 84 (0.168 %), ₹51.95 lakh |
| Fraud rule recall (combined engine) | 65.5 % |
| Combined-engine precision | 12.9 % (FPR 0.74 %) |
| High-risk tier (R1 and R2 both fire) | 11 alerts, **100 % precise** |
| Labelled fraud lost during cleaning | **0** (enforced by an assertion) |

## Architecture

```mermaid
flowchart LR
    A[Synthetic generator<br/>50k rows + injected issues] --> B[transactions_raw.csv]
    B --> C[01 Cleaning<br/>dedupe, null recovery,<br/>flags, midnight checks]
    C --> D[Star-schema CSVs<br/>fact + 3 dimensions]
    D --> E[02 Rules engine<br/>R1 amount, R2 velocity, R3 odd hour/shift]
    E --> F[Scored, alerts,<br/>metrics CSVs]
    D --> G[(Oracle DW<br/>STG, DIM, FACT, ALERTS)]
    F --> G
    G --> H[SQL window views<br/>VW_RULE_SCORED etc.]
    H --> I[Power BI<br/>3-page report]
```

## Repository layout

```
credit-card-fraud-analysis/
├── README.md
├── requirements.txt
├── .gitignore
├── docs/
│   ├── 01_problem_statement_and_kpis.md     # problem, objectives, 9 KPI formulas
│   ├── 02_star_schema_diagram.md            # Mermaid ER diagram, keys, grain
│   ├── 03_data_quality_report.md            # counts, issue log, midnight checks
│   ├── 04_insights_and_recommendations.md   # patterns, rule trade-offs, actions
│   └── 05_demo_video_script.md              # 2–3 minute walkthrough
├── src/
│   ├── 01_data_generator_and_cleaning.py    # generate, clean, export star schema
│   └── 02_fraud_rules_and_evaluation.py     # 3 rules + combined engine + metrics
├── sql/
│   ├── 01_ddl_star_schema.sql               # tables, constraints, sequences, indexes
│   ├── 02_load_and_data_checks.sql          # SQL*Loader files, loads, C1–C11 checks
│   └── 03_fraud_velocity_queries_and_views.sql  # window queries, reporting views
├── powerbi/
│   └── POWERBI_BUILD_GUIDE.md               # model, DAX, pages, drill-through
├── data/
│   ├── raw/                                 # transactions_raw.csv (generated)
│   └── processed/                           # fact, dims, control_totals.csv (generated)
├── outputs/                                 # flagged_transactions.csv, metrics, alerts
├── logs/                                    # cleaning_log.txt, rule_evaluation_log.txt
├── backend/                                 # FastAPI analytics API (reads CSV outputs)
│   ├── main.py
│   ├── config.py
│   ├── routers/
│   ├── services/
│   └── utils/
└── frontend/                                # FraudSight React + Vite + Tailwind UI
    ├── .env.example
    └── src/
```

## Setup

Python 3.10 or later.

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Run the Python pipeline

```bash
# 1. Generate, clean and export the star schema (about 3 seconds)
python src/01_data_generator_and_cleaning.py --seed 42

# 2. Apply the fraud rules, evaluate them and write the outputs (about 2 seconds)
python src/02_fraud_rules_and_evaluation.py
```

Both scripts are deterministic for a given seed. Each one writes a log to `logs/`.

## Run the FraudSight Dashboard (FastAPI + React)

Start the FastAPI backend from the repository root (with `.venv` activated):

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --reload --port 8000
```

In a second terminal, start the React + Vite frontend:

```powershell
cd frontend
copy .env.example .env   # optional, defaults to http://localhost:8000
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. The dashboard reads all analytics dynamically from `outputs/`, `data/processed/`, `logs/`, and `docs/` without requiring a live Oracle connection.

## Deploy on Render

This repository includes a multi-stage [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) Blueprint that builds the React frontend, runs the seed-42 data pipeline during build, and serves both the FastAPI `/api/*` endpoints and the SPA from a single Render Web Service:

1. Push the repository to GitHub (`https://github.com/TusharMis/HCL_Project`).
2. In the [Render Dashboard](https://dashboard.render.com), choose **New + → Blueprint** (or **New + → Web Service** with **Docker** runtime), connect `TusharMis/HCL_Project`, and click **Apply / Create Web Service**.
3. Render automatically builds using `Dockerfile`, verifies `/api/health`, and serves the live dashboard at your `*.onrender.com` URL.

## Load and query Oracle

Run the scripts in this order, as the schema owner (for example `FRAUD_DW`):

1. `sql/01_ddl_star_schema.sql`: creates the tables, constraints, sequences and indexes.
2. Load the CSVs with SQL*Loader. The control files are in Part A of `sql/02_load_and_data_checks.sql`.
   Example:
   ```bash
   cd data/processed
   sqlldr userid=FRAUD_DW/<pwd>@ORCLPDB1 control=load_fact.ctl log=load_fact.log bad=load_fact.bad
   ```
3. `sql/02_load_and_data_checks.sql`, Part B: moves staged rows into the fact table and gathers stats.
4. `sql/02_load_and_data_checks.sql`, Part C: runs the reconciliation checks C1–C11. Every check should
   return PASS, or a count of zero for the orphan and duplicate checks.
5. `sql/03_fraud_velocity_queries_and_views.sql`: creates the views and runs the analytical queries.

## Power BI

Open `powerbi/POWERBI_BUILD_GUIDE.md` and follow it from section 1. The guide covers the data
model, every DAX measure, the three pages, the slicers, the drill-downs and the drill-through.

## Dashboard preview layout

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│  PAGE 1  EXECUTIVE FRAUD OVERVIEW                                                │
│  [Volume ₹20.04 Cr] [Fraud Loss ₹51.95 L] [Fraud Count 84] [Rate 0.168%]         │
│  [Value share 2.59%] [Avg fraud ticket ₹61,844]                                  │
│ ┌──────────────────────────────┐ ┌────────────────────────────────────────┐      │
│ │ Daily fraud loss (line)      │ │ Fraud loss by category (bar, drillable)│      │
│ └──────────────────────────────┘ └────────────────────────────────────────┘      │
│ ┌──────────────────────────────┐ ┌──────────────┐ ┌────────────────────────┐      │
│ │ Hour × category heat-map     │ │ Time band    │ │ Night vs day multiple  │      │
│ └──────────────────────────────┘ │ donut        │ └────────────────────────┘      │
│                                  └──────────────┘                                │
├──────────────────────────────────────────────────────────────────────────────────┤
│  PAGE 2  RULE PERFORMANCE                                                        │
│  [Rule selector]  [Precision] [Recall] [F1] [Flagged]                            │
│ ┌──────────────────────────┐ ┌───────────────────────────────────────────────┐   │
│ │ Confusion matrix 2×2     │ │ Rule table: TP FP FN TN, precision, recall, F1│   │
│ └──────────────────────────┘ └───────────────────────────────────────────────┘   │
│ ┌──────────────────────────┐ ┌───────────────────────────────────────────────┐   │
│ │ Precision vs recall      │ │ FP vs TP by rule (clustered bar)              │   │
│ └──────────────────────────┘ └───────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────────────────────────┤
│  PAGE 3  FLAGGED-TRANSACTION INVESTIGATION  (drill-through → Card Timeline)      │
│  [Slicers: risk level · category · outcome · date]                               │
│ ┌──────────────────────────────────────────────────────────────────────────────┐ │
│ │ Flagged transactions table (risk colour, gap_seconds highlighted)            │ │
│ └──────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────┐ │
│ │ Amount over time for the selected card (markers coloured by risk level)      │ │
│ └──────────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────┘
```

## Fraud rules

| Rule | Logic | Why |
|------|-------|-----|
| **R1 High amount** | Amount exceeds both the card's P95 (cards with at least 5 transactions) and the merchant category's IQR fence | Catches unusually large spend, judged against the category norm |
| **R2 Velocity** | At least 3 transactions on the same card in the trailing 10 minutes, inclusive | Card-testing and rapid cash-out. Handles midnight rollover |
| **R3 Odd hour or shift** | Amount at or above the category P90, AND (00:00–03:59 OR a category or city change within 60 minutes of the card's previous transaction) | Night-time high-value spend and sudden behavioural shifts |
| **Combined** | 0.4·R1 + 0.4·R2 + 0.2·R3, alert at ≥ 0.4. Risk: High ≥ 0.8, Medium ≥ 0.4, Low > 0 | Rewards agreement between rules |

No rule uses `is_fraud` to set its threshold. Labels are used only for evaluation.

## Key design decisions

1. **Fraud is never dropped.** Cleaning removes exact duplicates and sign errors on legitimate rows
   only. An assertion stops the run if any labelled fraud transaction would be lost.
2. **Rapid repeats are flagged, not deleted.** Same card, same amount and category, within 60 seconds,
   with a new ID. They may be double taps or probes, so they are kept and marked.
3. **Outliers are flagged, not removed.** Sixty-one per cent of fraud sits above the global IQR fence,
   so removing outliers would remove the signal.
4. **Category-aware thresholds.** The first version used one global fence. It produced 3,101 false
   positives. Category-aware fences reduced that to 371, a fall of 88 %.
5. **Midnight-safe windows.** Python uses epoch seconds with binary search. Oracle uses
   `RANGE BETWEEN INTERVAL '10' MINUTE PRECEDING AND CURRENT ROW` on `TIMESTAMP`. Both count across 00:00.

## Results

| Rule | Flagged | Precision | Recall | F1 | FPR |
|------|--------:|----------:|-------:|---:|----:|
| R1 High amount | 404 | 10.9 % | 52.4 % | 0.180 | 0.72 % |
| R2 Velocity | 33 | **66.7 %** | 26.2 % | 0.376 | **0.02 %** |
| R3 Odd hour or shift | 865 | 4.7 % | 48.8 % | 0.086 | 1.65 % |
| **Combined** | 426 | 12.9 % | **65.5 %** | 0.216 | 0.74 % |

The full analysis is in `docs/04_insights_and_recommendations.md`.

## Limitations

* The data is synthetic. Real-world rates and ticket sizes will differ.
* Rule thresholds are sensible defaults, not calibrated values.
* Oracle SQL was syntax-checked but not executed against a live instance in this build.

## Tech stack

Python 3.10+, pandas, NumPy, scikit-learn (metrics), Matplotlib and Seaborn (available for plots),
Oracle SQL (window functions, views, SQL*Loader), Power BI (DAX), Mermaid (diagrams).
