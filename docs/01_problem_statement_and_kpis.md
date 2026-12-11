# 01. Problem Statement, Objectives and KPIs

## 1. Business problem

Card issuers authorise millions of transactions a day. A small share of them are fraudulent, but
the losses are concentrated: a few high-value or rapid-fire transactions can cost far more than
thousands of ordinary purchases. Fraud teams need to answer three questions every day:

1. **Where is the money leaking?** Which merchant categories, hours and cities carry fraud losses?
2. **Which rules catch fraud, and at what cost?** Every rule that flags a legitimate purchase
   creates a declined card, an angry customer and an analyst's time.
3. **Which transactions should an analyst look at first?** Alerts need a risk ranking, not just a flag.

This project builds an end-to-end analytics pipeline that answers these questions with
transparent, explainable rules, a reconciled star schema in Oracle, and a Power BI investigation
workspace.

## 2. Objectives

| # | Objective | Evidence in this repository |
|---|-----------|-----------------------------|
| O1 | Clean and validate raw card transactions without discarding labelled fraud | `src/01_data_generator_and_cleaning.py`, `docs/03_data_quality_report.md` |
| O2 | Implement at least three fraud rules, mirrored in Python and Oracle SQL | `src/02_fraud_rules_and_evaluation.py`, `sql/03_fraud_velocity_queries_and_views.sql` |
| O3 | Evaluate each rule and the combined engine with Precision, Recall, F1 and a confusion matrix | `outputs/rule_performance_metrics.csv` |
| O4 | Reconcile flagged counts against ground-truth `is_fraud` across CSV, Oracle and Power BI | `outputs/flag_vs_label_reconciliation.csv`, `sql/02_load_and_data_checks.sql` (C1–C11) |
| O5 | Handle midnight rollover correctly in every rolling-window calculation | Python self-test, SQL `RANGE` windows, `docs/03_data_quality_report.md` §5 |
| O6 | Deliver a Power BI report with an executive view, a rule-performance view and an investigation drill-through | `powerbi/POWERBI_BUILD_GUIDE.md` |

## 3. Scope and assumptions

* **Data.** Synthetic, seeded (`--seed 42`), 50,000 base transactions across 2,000 cards and 181 days
  (1 Jan to 30 Jun 2026). Currency is INR. Synthetic data is used because real card data is
  confidential; the same pipeline accepts a real export with the same schema.
* **Fraud base rate.** 84 labelled fraud rows, about 0.17 % of transactions, to mirror real-world
  imbalance. Fraud is injected as three archetypes: high-value daytime, high-value night-time and
  four-transaction card-testing bursts, half of which straddle midnight.
* **Rules are unsupervised.** No threshold is learned from `is_fraud`. The labels are used only for
  evaluation. This keeps the evaluation honest and matches how rules are deployed.
* **Out of scope.** Real-time streaming, customer notification, and supervised ML. The rule engine
  is the baseline that any ML model has to beat.

## 4. Key performance indicators

Notation: `T` = all transactions, `F` = transactions with `is_fraud = 1`, `A(x)` = amount of
transaction `x`, `P` = flagged by the engine, `TP`, `FP`, `FN`, `TN` = confusion-matrix counts.

| # | KPI | Definition | Formula | Current value (seed 42) |
|---|-----|-----------|---------|-------------------------|
| 1 | **Total Transaction Volume** | Count and value of all cleaned transactions | Count: `\|T\|`; Value: `Σ A(t)` for `t ∈ T` | 50,065 txns; ₹20,04,20,299.14 (₹200.42 M) |
| 2 | **Total Fraud Loss (₹)** | Value of labelled fraud | `Σ A(f)` for `f ∈ F` | ₹51,94,910.79 (₹5.19 M) |
| 3 | **Fraud Rate %** | Share of count, and separately share of value | Count: `100 · \|F\| / \|T\|`; Value: `100 · Σ A(f) / Σ A(t)` | 0.168 % by count; 2.59 % by value |
| 4 | **Rule Detection Recall** | Share of fraud a rule catches | `TP / (TP + FN)` | Combined engine 65.5 %; R2 velocity 26.2 % |
| 5 | **False Positive Rate** | Share of legitimate transactions wrongly flagged | `FP / (FP + TN)` | Combined engine 0.74 % |
| 6 | **Average Fraud Ticket Size (₹)** | Mean value of a fraud transaction | `Σ A(f) / \|F\|` | ₹61,844.18 (15.4× the overall average of ₹4,003.20) |
| 7 | Precision (supporting) | Share of alerts that are real fraud | `TP / (TP + FP)` | Combined engine 12.9 % |
| 8 | F1-Score (supporting) | Harmonic mean of precision and recall | `2·TP / (2·TP + FP + FN)` | Combined engine 0.216 |
| 9 | Alerts per confirmed fraud (supporting) | Analyst workload per fraud caught | `P / TP` | 7.7 |

**Why both fraud rate measures?** The count-based rate (0.17 %) hides the financial exposure.
Fraud is rare but expensive, so the value-based rate (2.59 %) is the one that matters for loss budgets.

**Why FPR and not only precision?** Precision depends on base rate. FPR is stable, and it
converts directly into customer friction: 0.74 % of 49,656 legitimate transactions is about 371
declined or challenged payments in six months.
