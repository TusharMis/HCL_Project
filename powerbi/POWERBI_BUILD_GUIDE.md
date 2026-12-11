# Power BI Build Guide: Credit Card Fraud Analysis

This guide builds `Fraud_Analysis.pbix` from the Oracle views created in
`sql/03_fraud_velocity_queries_and_views.sql`. Every measure below has been written to match the
Python and SQL definitions, so the dashboard can be reconciled against `outputs/`.

---

## 1. Connect to the data

1. **Get Data → Oracle Database.** Server: `<host>:1521/<service>`. Mode: **Import** (the data is
   small and the rule logic is precomputed). Authenticate with a read-only account.
2. Select these objects from the `FRAUD_DW` schema:

| Object | Role in the model | Rows (approx.) |
|--------|------------------|---------------:|
| `VW_RULE_SCORED` | **Txn**: main transaction table, includes all rule flags and the risk score | 50,065 |
| `DIM_CUSTOMER` | Dimension: cardholder | 2,000 |
| `DIM_MERCHANT` | Dimension: merchant and category | 36 |
| `DIM_TIME` | Dimension: hour, with `is_night` | 4,368 |
| `FACT_FRAUD_ALERTS` | Alert table, one row per rule hit | 1,302 |
| `VW_RULE_PRECISION_RECALL` | **Rule** metrics table (already aggregated) | 4 |
| `VW_FRAUD_SUMMARY` | Daily trend by category | aggregated |
| `VW_FLAGGED_TRANSACTIONS` | Investigation list | 426 |
| `VW_HOURLY_FRAUD_PROFILE` | Hour-of-day heat-map source | 24 |

3. In Power Query, rename `VW_RULE_SCORED` to `Txn` and set column types:
   `txn_ts` to *Date/Time*, `amount` to *Fixed decimal*, and every `r*_`, `combined_flag`,
   `is_fraud` and `is_night` column to *Whole number*.

4. Create the **Rule Selector** table (Modeling → New table):

```DAX
Rule Selector =
DATATABLE(
    "rule_name", STRING,
    "rule_label", STRING,
    {
        {"COMBINED_ENGINE", "Combined engine"},
        {"R1_HIGH_AMOUNT", "R1 High amount"},
        {"R2_VELOCITY", "R2 Velocity"},
        {"R3_ODD_HOUR_OR_SHIFT", "R3 Odd hour or shift"}
    }
)
```

5. Create a **Calendar** table. `DIM_TIME` is hourly, so it cannot be the date table on its own.

```DAX
Calendar =
ADDCOLUMNS(
    CALENDAR(DATE(2026, 1, 1), DATE(2026, 6, 30)),
    "Year", YEAR([Date]),
    "Month", FORMAT([Date], "MMM"),
    "MonthNo", MONTH([Date]),
    "Day", DAY([Date]),
    "Day Name", FORMAT([Date], "ddd")
)
```
Mark **Calendar** as the date table (Table tools → Mark as date table, column `Date`).

---

## 2. Data model relationships

Set every relationship to **single direction** and **many-to-one** from the dimension or the
parent table. Do not enable bi-directional filtering.

| From (one) | To (many) | Column | Notes |
|-----------|-----------|--------|-------|
| `DIM_CUSTOMER[card_id]` | `Txn[card_id]` | card_id | Cardholder slicing |
| `DIM_MERCHANT[merchant_id]` | `Txn[merchant_id]` | merchant_id | Category and merchant slicing |
| `DIM_TIME[time_key]` | `Txn[time_key]` | time_key | Hour-of-day and night analysis |
| `Txn[transaction_id]` | `FACT_FRAUD_ALERTS[transaction_id]` | transaction_id | Alerts drill-through |
| `Calendar[Date]` | `VW_FRAUD_SUMMARY[txn_date]` | Date | Daily trend (summary table only) |
| `Calendar[Date]` | `Txn` | none | **Do not** relate. Use `TRUNC` in DAX if a daily filter is needed |

`VW_RULE_PRECISION_RECALL` and `Rule Selector` are **disconnected**. The rule slicer on Page 2 drives
measures through `SELECTEDVALUE`, not through relationships.

### Hierarchies (drill-down)

* **Time:** `Calendar` → Year → Month → Day. Also, `DIM_TIME` → `txn_hour` (Hour) for the
  hour-of-day view.
* **Merchant:** `DIM_MERCHANT` → `merchant_category` → `merchant_name`.
* **Geography:** `Txn` → `city`.

To build a hierarchy: right-click the first field in Data view → **New hierarchy**, then drag the
other fields below it.

---

## 3. Calculated columns (Txn)

```DAX
Time Band =
SWITCH(
    TRUE(),
    Txn[txn_hour] <= 3, "1. Night 00-04",
    Txn[txn_hour] <= 11, "2. Morning 04-12",
    Txn[txn_hour] <= 17, "3. Afternoon 12-18",
    "4. Evening 18-24"
)

Risk Sort =
SWITCH(Txn[risk_level], "High", 3, "Medium", 2, "Low", 1, 0)

Outcome =
SWITCH(
    TRUE(),
    Txn[combined_flag] = 1 && Txn[is_fraud] = 1, "True positive",
    Txn[combined_flag] = 1 && Txn[is_fraud] = 0, "False positive",
    Txn[combined_flag] = 0 && Txn[is_fraud] = 1, "False negative",
    "True negative"
)

Amount Band =
SWITCH(
    TRUE(),
    Txn[amount] < 5000, "< ₹5k",
    Txn[amount] < 25000, "₹5k - 25k",
    Txn[amount] < 100000, "₹25k - 1L",
    "≥ ₹1L"
)
```

Set **Risk Level** sort-by-column to **Risk Sort**.

---

## 4. DAX measures

Create a blank table called **_Measures** and place every measure there. This keeps the field list tidy.

### 4.1 KPI cards (Page 1)

```DAX
Total Transactions = COUNTROWS(Txn)

Total Volume (INR) = SUM(Txn[amount])

Labelled Fraud Count = CALCULATE(COUNTROWS(Txn), Txn[is_fraud] = 1)

Total Fraud Loss (INR) = CALCULATE(SUM(Txn[amount]), Txn[is_fraud] = 1)

Fraud Rate % (count) =
DIVIDE([Labelled Fraud Count], [Total Transactions], 0)

Fraud Value Share % =
DIVIDE([Total Fraud Loss (INR)], [Total Volume (INR)], 0)

Avg Fraud Ticket (INR) =
DIVIDE([Total Fraud Loss (INR)], [Labelled Fraud Count], 0)

Night Fraud Rate % =
DIVIDE(
    CALCULATE([Labelled Fraud Count], Txn[is_night] = 1),
    CALCULATE([Total Transactions], Txn[is_night] = 1),
    0
)

Day Fraud Rate % =
DIVIDE(
    CALCULATE([Labelled Fraud Count], Txn[is_night] = 0),
    CALCULATE([Total Transactions], Txn[is_night] = 0),
    0
)

Night vs Day Multiple = DIVIDE([Night Fraud Rate %], [Day Fraud Rate %], 0)
```

Format `Fraud Rate %` and `Fraud Value Share %` as **Percentage** with 3 decimal places. Format
the INR measures with the ₹ symbol and an Indian digit grouping (Format → Custom: `₹ #,0`).

### 4.2 Combined-engine confusion matrix and metrics (Page 2)

```DAX
Flagged Count = CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1)

TP = CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1, Txn[is_fraud] = 1)

FP = CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1, Txn[is_fraud] = 0)

FN = CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 0, Txn[is_fraud] = 1)

TN = CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 0, Txn[is_fraud] = 0)

Precision = DIVIDE([TP], [TP] + [FP], 0)

Recall (Detection Rate) = DIVIDE([TP], [TP] + [FN], 0)

F1-Score = DIVIDE(2 * [TP], 2 * [TP] + [FP] + [FN], 0)

False Positive Rate = DIVIDE([FP], [FP] + [TN], 0)

Flagged vs Labelled Gap = [Flagged Count] - [Labelled Fraud Count]
```

### 4.3 Rule selector measures (Page 2 slicer on `Rule Selector[rule_name]`)

```DAX
Sel TP =
VAR r = SELECTEDVALUE('Rule Selector'[rule_name], "COMBINED_ENGINE")
RETURN
SWITCH(
    TRUE(),
    r = "R1_HIGH_AMOUNT",        CALCULATE(COUNTROWS(Txn), Txn[r1_high_amount] = 1, Txn[is_fraud] = 1),
    r = "R2_VELOCITY",           CALCULATE(COUNTROWS(Txn), Txn[r2_velocity] = 1, Txn[is_fraud] = 1),
    r = "R3_ODD_HOUR_OR_SHIFT",  CALCULATE(COUNTROWS(Txn), Txn[r3_odd_hour_or_shift] = 1, Txn[is_fraud] = 1),
    CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1, Txn[is_fraud] = 1)
)

Sel FP =
VAR r = SELECTEDVALUE('Rule Selector'[rule_name], "COMBINED_ENGINE")
RETURN
SWITCH(
    TRUE(),
    r = "R1_HIGH_AMOUNT",        CALCULATE(COUNTROWS(Txn), Txn[r1_high_amount] = 1, Txn[is_fraud] = 0),
    r = "R2_VELOCITY",           CALCULATE(COUNTROWS(Txn), Txn[r2_velocity] = 1, Txn[is_fraud] = 0),
    r = "R3_ODD_HOUR_OR_SHIFT",  CALCULATE(COUNTROWS(Txn), Txn[r3_odd_hour_or_shift] = 1, Txn[is_fraud] = 0),
    CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1, Txn[is_fraud] = 0)
)

Sel FN =
VAR r = SELECTEDVALUE('Rule Selector'[rule_name], "COMBINED_ENGINE")
RETURN
SWITCH(
    TRUE(),
    r = "R1_HIGH_AMOUNT",        CALCULATE(COUNTROWS(Txn), Txn[r1_high_amount] = 0, Txn[is_fraud] = 1),
    r = "R2_VELOCITY",           CALCULATE(COUNTROWS(Txn), Txn[r2_velocity] = 0, Txn[is_fraud] = 1),
    r = "R3_ODD_HOUR_OR_SHIFT",  CALCULATE(COUNTROWS(Txn), Txn[r3_odd_hour_or_shift] = 0, Txn[is_fraud] = 1),
    CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 0, Txn[is_fraud] = 1)
)

Sel Flagged =
VAR r = SELECTEDVALUE('Rule Selector'[rule_name], "COMBINED_ENGINE")
RETURN
SWITCH(
    TRUE(),
    r = "R1_HIGH_AMOUNT",        CALCULATE(COUNTROWS(Txn), Txn[r1_high_amount] = 1),
    r = "R2_VELOCITY",           CALCULATE(COUNTROWS(Txn), Txn[r2_velocity] = 1),
    r = "R3_ODD_HOUR_OR_SHIFT",  CALCULATE(COUNTROWS(Txn), Txn[r3_odd_hour_or_shift] = 1),
    CALCULATE(COUNTROWS(Txn), Txn[combined_flag] = 1)
)

Sel Precision = DIVIDE([Sel TP], [Sel TP] + [Sel FP], 0)
Sel Recall    = DIVIDE([Sel TP], [Sel TP] + [Sel FN], 0)
Sel F1        = DIVIDE(2 * [Sel TP], 2 * [Sel TP] + [Sel FP] + [Sel FN], 0)
```

Expected values (seed 42) to verify after load:

| Selection | Flagged | TP | FP | Precision | Recall | F1 |
|-----------|--------:|---:|---:|----------:|-------:|---:|
| R1 | 404 | 44 | 360 | 10.9 % | 52.4 % | 0.180 |
| R2 | 33 | 22 | 11 | 66.7 % | 26.2 % | 0.376 |
| R3 | 865 | 41 | 824 | 4.7 % | 48.8 % | 0.086 |
| Combined | 426 | 55 | 371 | 12.9 % | 65.5 % | 0.216 |

### 4.4 Risk-tier and investigation measures (Page 3)

```DAX
High-Tier Precision =
DIVIDE(
    CALCULATE(COUNTROWS(Txn), Txn[risk_level] = "High", Txn[is_fraud] = 1),
    CALCULATE(COUNTROWS(Txn), Txn[risk_level] = "High"),
    0
)

Alerts per Confirmed Fraud =
DIVIDE([Flagged Count], CALCULATE([Flagged Count], Txn[is_fraud] = 1), 0)

Alert Rows (Rule Hits) = COUNTROWS(FACT_FRAUD_ALERTS)

Card Velocity (max 10-min count) = MAX(Txn[txn_count_10m])

Avg Seconds Between Txns =
AVERAGEX(FILTER(Txn, NOT ISBLANK(Txn[gap_seconds])), Txn[gap_seconds])
```

---

## 5. Page 1: Executive Fraud Overview

**Purpose:** a one-minute answer to "how bad is it, and where?"

| Position | Visual | Fields / measures |
|----------|--------|-------------------|
| Top row | Six KPI cards | Total Volume (INR), Total Fraud Loss (INR), Labelled Fraud Count, Fraud Rate % (count), Fraud Value Share %, Avg Fraud Ticket (INR) |
| Row 2 left | Line chart: daily fraud loss | X: `Calendar[Date]`; Y: `VW_FRAUD_SUMMARY[fraud_loss_inr]` |
| Row 2 right | Clustered bar: fraud loss by category | Y: `Txn[merchant_category]`; X: Total Fraud Loss (INR); sort descending |
| Row 3 left | Matrix heat-map: fraud rate by hour × category | Rows: `DIM_TIME[txn_hour]`; Columns: `Txn[merchant_category]`; Values: Fraud Rate %; conditional background colour |
| Row 3 middle | Donut: fraud count by Time Band | Legend: `Txn[Time Band]`; Values: Labelled Fraud Count |
| Row 3 right | Card: Night vs Day Multiple | Night Fraud Rate %, Day Fraud Rate % |
| Left rail | Slicers | `Calendar[Date]` (between), `Txn[merchant_category]` (dropdown), `Txn[risk_level]` (tiles), `DIM_TIME[txn_hour]` (between 0 and 23), `Txn[Amount Band]` |

**Drill-down:** on the bar chart, enable drill mode and drill from `merchant_category` to
`merchant_name` (requires the merchant hierarchy from section 2).

**Expected headline values:** Labelled Fraud Count 84, Total Fraud Loss ₹51,94,910.79, Fraud Rate
0.168 %, Fraud Value Share 2.59 %, Avg Fraud Ticket ₹61,844.18, Night vs Day Multiple about 3.3.

---

## 6. Page 2: Rule Performance & Precision/Recall Analysis

**Purpose:** show the trade-off between rules and justify the combined engine.

| Position | Visual | Fields / measures |
|----------|--------|-------------------|
| Top left | Slicer (single select, tiles) | `Rule Selector[rule_label]` |
| Top row | Four KPI cards | Sel Precision, Sel Recall, Sel F1, Sel Flagged |
| Middle left | Confusion matrix (matrix visual, 2×2) | Rows: `Txn[is_fraud]` (0 / 1); Columns: a flag, from a helper (see note); Values: COUNTROWS |
| Middle right | Table from `VW_RULE_PRECISION_RECALL` | All columns: rule_name, tp, fp, fn, tn, flagged, precision_rate, recall_rate, f1_score, false_positive_rate |
| Bottom left | Scatter: precision (Y) vs recall (X) per rule | Details: `VW_RULE_PRECISION_RECALL[rule_name]`; X: recall_rate; Y: precision_rate; bubble size: flagged |
| Bottom right | Clustered bar: FP vs TP per rule | Axis: rule_name; Values: tp, fp |
| Footer | Text box | "R2 is the precise rule (≈67 % precision, 0.02 % FPR). R1 has the broadest recall. The combined engine trades precision for recall." |

**Note on the confusion matrix:** the matrix needs the combined flag as columns. Create one more
measure and use it in a matrix with `Txn[is_fraud]` on rows:

```DAX
Flag Status = IF(MAX(Txn[combined_flag]) = 1, "Flagged", "Not flagged")
```

Put `Flag Status` on columns and `Txn[is_fraud]` on rows, then use Labelled Fraud Count as the
value. The four cells are TN, FP, FN and TP.

**Reconciliation card:** add a card with the text measure
`"Python = SQL = Power BI: " & IF([TP] = 55 && [FP] = 371, "MATCH", "MISMATCH")`. It turns red if a
data refresh changes the counts.

---

## 7. Page 3: Flagged-Transaction Investigation & Drill-Down

**Purpose:** let an analyst work through alerts and see the card's context.

### 7.1 Build the investigation page

| Position | Visual | Fields / measures |
|----------|--------|-------------------|
| Top row | KPI cards | Flagged Count, High-Tier Precision, Alerts per Confirmed Fraud, TP, FP |
| Left | Slicers | `Txn[risk_level]`, `Txn[merchant_category]`, `Txn[Outcome]`, `Txn[card_tier]` (via DIM_CUSTOMER), `Calendar[Date]` |
| Main | Table (conditional formatting) | `VW_FLAGGED_TRANSACTIONS`: transaction_id, card_id, txn_ts, amount, merchant_name, txn_city, risk_level, risk_score, r1_high_amount, r2_velocity, r3_odd_hour_or_shift, txn_count_10m, gap_seconds, outcome |
| Bottom | Line/scatter: amount over time for the selected card | X: txn_ts; Y: amount; Legend: risk_level |

**Conditional formatting:** on `risk_level`, set background to red (High), amber (Medium) and grey
(Low). On `gap_seconds`, red for values under 120 s, which makes bursts stand out.

**Sort the table** by `risk_score` descending, then `amount` descending, so the riskiest large
transactions are at the top.

### 7.2 Drill-through page (the card timeline)

1. Create a new page named **Card Timeline**.
2. In the **Drill-through** well, add `Txn[card_id]`.
3. Add these visuals to the page:
   * **Table** of every transaction for the card: `txn_ts`, `amount`, `merchant_category`,
     `txn_city`, `gap_seconds`, `txn_count_10m`, `risk_level`, `is_fraud`.
   * **Line chart**: X `txn_ts`, Y `amount`, markers coloured by `risk_level`.
   * **Card**: Max 10-minute count (`Card Velocity (max 10-min count)`).
   * **Card**: Avg Seconds Between Txns.
4. On the **Investigation** page, right-click any row → **Drill through → Card Timeline**.

### 7.3 Navigation and interaction

* Add a **button** on the investigation page labelled "Reset filters" with the action
  **Bookmark: Default view**. Create the bookmark after setting the slicers to All.
* Add a **tooltip page** showing the rule breakdown (R1, R2, R3 hits) for any bar or point.
* Set **Edit interactions** so that the rule slicer does not filter the KPI cards on Page 1.

---

## 8. Refresh and publishing

1. Refresh the model after each Python run and each SQL load. A check: `Labelled Fraud Count` must
   still read 84 for the seed-42 data.
2. Publish to the Power BI service. Schedule an import refresh that follows the ETL job.
3. Restrict access: the investigation page shows card identifiers, so limit it to fraud analysts.

---

## 9. Verification checklist

- [ ] Total Transactions = 50,065
- [ ] Labelled Fraud Count = 84, Total Fraud Loss = ₹51,94,910.79
- [ ] Rule Selector shows the four expected precision and recall values in section 4.3
- [ ] `VW_RULE_PRECISION_RECALL` totals match `outputs/rule_performance_metrics.csv`
- [ ] The High-Tier Precision card reads 100 %
- [ ] The drill-through from the investigation table opens the Card Timeline page
- [ ] The reconciliation card reads MATCH
