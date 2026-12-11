# 04. Insights and Recommendations

All figures come from `outputs/scored_transactions.csv` and `outputs/rule_performance_metrics.csv`
(seed 42, 50,065 cleaned transactions, 84 labelled fraud rows).

## 1. Executive summary

* **Fraud is rare but expensive.** It is 0.17 % of transactions by count but 2.59 % of value.
  The average fraud ticket is **₹61,844**, about 15 times the average transaction of ₹4,003.
* **Night and midnight are the danger zones.** 00:00–03:59 holds 17 % of transactions but 40 % of
  fraud. The fraud rate there is **3.3 times** the daytime rate (0.396 % against 0.121 %).
* **Velocity catches the bursts, but only after the second probe.** Card-testing bursts were
  caught on the third and fourth transaction, never on the first two.
* **The combined engine catches 65.5 % of fraud, with 12.9 % precision.** Most alerts are false
  positives, which is the usual trade-off for rules. The High tier is different: it is **100 %
  precise**.

## 2. Fraud patterns discovered

### 2.1 Where the money goes

| Merchant category | Fraud txns | Fraud loss (₹) | Share of fraud loss |
|-------------------|-----------:|---------------:|--------------------:|
| Electronics | 20 | 22,07,288 | 42.5 % |
| Jewellery | 6 | 12,41,491 | 23.9 % |
| Money Transfer | 25 | 10,44,722 | 20.1 % |
| Travel | 7 | 5,64,327 | 10.9 % |
| Apparel | 9 | 96,823 | 1.9 % |
| Online Gaming | 17 | 40,260 | 0.8 % |

Money Transfer has the most fraud by count (25), which fits its role as a plausible cash-out route. Electronics and Jewellery have the biggest losses, because they have the largest tickets.
Fraud in the Online Gaming and Apparel categories is frequent but small.

### 2.2 When it happens

* **Hour of day.** Fraud peaks at 00:00 and 23:00 (16 each) and in the 00:00–03:59 window (34 in
  total). Daytime fraud is spread thinly across the other hours.
* **Midnight window.** 23:50–00:10 holds 2 % of all transactions and **33 % of fraud (28 of 84)**.
  This is the card-testing signature: small probe charges just before midnight, and high-value
  cash-out just after.
* **Month.** Fraud is lumpy. March (24) and May (23) are the peaks, and the other months range from
  7 to 12. A monitoring threshold should use a rolling baseline, not a fixed monthly number.

### 2.3 How fraud behaves on a card

Of the 11 injected card-testing bursts (44 transactions), the velocity rule caught **22**. Each of
those 22 had three or four card transactions in its trailing 10-minute window, which is the point
where the rule fires. Burst openers, which have fewer than three transactions in the window, are
invisible to velocity. Thirteen of the 29 frauds the engine missed fall in hour 23, where bursts
that start just before midnight are common.

## 3. Rule performance and the trade-offs

Ground truth = `is_fraud`. Thresholds are unsupervised; see `docs/01` §4 for definitions.

| Rule | Flagged | TP | FP | FN | TN | Precision | Recall | F1 | FPR |
|------|--------:|---:|---:|---:|---:|----------:|-------:|---:|----:|
| R1 High amount (card P95 and category fence) | 404 | 44 | 360 | 40 | 49,621 | 10.9 % | 52.4 % | 0.180 | 0.72 % |
| R2 Velocity (≥3 in 10 min) | 33 | 22 | 11 | 62 | 49,970 | **66.7 %** | 26.2 % | 0.376 | **0.02 %** |
| R3 Odd hour or shift | 865 | 41 | 824 | 43 | 49,157 | 4.7 % | 48.8 % | 0.086 | 1.65 % |
| **Combined engine** | **426** | **55** | 371 | 29 | 49,610 | 12.9 % | **65.5 %** | 0.216 | 0.74 % |

Baseline (v1, global IQR fence instead of category fences): combined precision was 1.8 %, with
3,101 false positives and an FPR of 6.2 %. Making the amount rules category-aware cut false
positives by 88 % while keeping recall about the same. That was the single most useful change in
the project.

### What each rule is good for

* **R2 Velocity is the precise rule.** Two-thirds of its alerts are real fraud, and it almost never
  fires on legitimate traffic (FPR 0.02 %). It is the right rule for automatic action such as a
  temporary block or step-up authentication. Its weakness is recall: it only sees fraud after the
  burst has started.
* **R1 High amount is the broad rule.** It catches half of all fraud, but 9 in 10 of its alerts are
  legitimate. Electronics, Travel, Money Transfer and Jewellery purchases are the main false
  positives, because those categories legitimately have large tickets.
* **R3 Odd hour or shift is the weakest on its own.** Night-time purchases are common (8,596 rows in
  the 00:00–03:59 window), so the rule fires on many legitimate high-value night transactions.
  Its value is as a multiplier: on its own it scores 0.2, which is below the alert threshold.

### The High tier

| Risk level | Alerts | Confirmed fraud | Precision |
|------------|-------:|----------------:|----------:|
| High (R1 and R2 both fire) | 11 | 11 | **100 %** |
| Medium (one major rule) | 415 | 44 | 10.6 % |
| Low (R3 only) | 767 | 7 | 0.9 % |

Requiring two independent rules to agree produces a set of alerts that are all fraud. This is the
strongest result in the project, and it is a candidate for automatic action with no analyst in
the loop.

### Workload

The combined engine raises about **2.35 alerts a day** across 50,000 transactions in 181 days,
and each confirmed fraud costs about **7.7 alerts** to find. Medium-tier alerts are the analyst
queue. The High tier is the automation candidate.

## 4. Recommendations

1. **Auto-action the High tier.** Temporary block or step-up OTP for any transaction where R1 and R2
   both fire. On this data it is 11 of 11 correct, and it needs no analyst time.
2. **Close the first-two-transactions gap.** Add a rule for a new merchant category, or a new
   merchant, on a card within 2 minutes of a card-not-present transaction. The first two probes are
   where most of the velocity misses sit, and a probe charge is cheap to stop.
3. **Treat the midnight window as a control point.** Apply tighter velocity limits between 23:45 and
   00:15, and send night high-value transactions in Electronics, Jewellery, Money Transfer and Travel
   for step-up authentication.
4. **Use category-aware thresholds everywhere.** The v1 to v2 change proved it. Any future rule should
   compare a transaction with its own category, not with the whole book.
5. **Re-tune R3 before deploying it.** As a standalone rule it fires 865 times for 41 fraud cases.
   Require R3 to be combined with R1 or R2, or raise the night-time value threshold to the
   category P95.
6. **Build a feedback loop.** Analyst decisions on Medium alerts should flow back into
   `FACT_FRAUD_ALERTS.is_confirmed_fraud`. That gives an honest, growing labelled set for a later
   supervised model, and it lets precision be tracked by week.
7. **Monitor drift.** Re-run `02_fraud_rules_and_evaluation.py` on each new batch and compare
   `rule_performance_metrics.csv` with the previous run. A recall drop of more than 5 points, or a
   precision drop of more than 3 points, should trigger a threshold review.

## 5. Limitations

* Synthetic data. The rates and ticket sizes are modelled, so the numbers illustrate the method
  rather than predicting a real portfolio's performance.
* Precision is low for every single rule. That is realistic for simple rule engines, and it is the
  reason a supervised model, scored against the same confusion matrix, is the natural next step.
* A small number of frauds (84) gives wide confidence intervals. Precision and recall should be
  read as indicative, not exact.
