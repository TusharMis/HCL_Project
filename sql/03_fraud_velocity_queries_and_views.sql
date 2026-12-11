-- =============================================================================
-- 03_fraud_velocity_queries_and_views.sql
-- Analytical queries (window functions) and Power BI reporting views.
--
-- Mirrors src/02_fraud_rules_and_evaluation.py one-for-one:
--   R1 HIGH_AMOUNT          amount > GREATEST(card P95 [>=5 txns], category IQR fence)
--   R2 VELOCITY             >= 3 txns on card in RANGE 10 MINUTE PRECEDING (inclusive)
--   R3 ODD_HOUR_OR_SHIFT    amount >= category P90 AND (00:00-03:59 OR category/city
--                           shift within 60 min of the card's previous txn)
--   Combined                0.4*R1 + 0.4*R2 + 0.2*R3, flag when >= 0.4
--
-- Midnight handling: every window and gap is computed on full TIMESTAMP values,
-- never on TRUNC(txn_ts) or time-of-day, so 23:59:59 -> 00:00:01 is continuous.
-- =============================================================================
SET DEFINE OFF;

-- -----------------------------------------------------------------------------
-- PART 1  Stand-alone analytical queries (run individually)
-- -----------------------------------------------------------------------------

-- Q1. Rolling 10-minute velocity per transaction (RANGE window on TIMESTAMP).
--     Includes the current row. Bursts crossing midnight are counted correctly.
SELECT f.transaction_id,
       f.card_id,
       f.txn_ts,
       f.amount,
       f.is_fraud,
       COUNT(*)    OVER (PARTITION BY f.card_id ORDER BY f.txn_ts
                         RANGE BETWEEN INTERVAL '10' MINUTE PRECEDING AND CURRENT ROW) AS txn_count_10m,
       SUM(f.amount) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts
                         RANGE BETWEEN INTERVAL '10' MINUTE PRECEDING AND CURRENT ROW) AS amount_sum_10m
FROM   FACT_TRANSACTIONS f
WHERE  f.card_id IN (SELECT card_id FROM FACT_TRANSACTIONS
                     WHERE  is_fraud = 1 FETCH FIRST 5 ROWS ONLY)
ORDER  BY f.card_id, f.txn_ts;

-- Q2. Time delta to the previous card transaction, with midnight-crossover flag.
--     DATE subtraction gives days; * 86400 gives whole seconds (second precision).
SELECT x.transaction_id,
       x.card_id,
       x.txn_ts,
       x.prev_ts,
       x.gap_seconds,
       CASE WHEN TRUNC(x.txn_ts) <> TRUNC(x.prev_ts) THEN 'Y' ELSE 'N' END AS crosses_midnight
FROM (
    SELECT f.transaction_id,
           f.card_id,
           f.txn_ts,
           LAG(f.txn_ts) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS prev_ts,
           ROUND((CAST(f.txn_ts AS DATE)
                  - CAST(LAG(f.txn_ts) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS DATE))
                 * 86400) AS gap_seconds
    FROM   FACT_TRANSACTIONS f
) x
WHERE x.gap_seconds BETWEEN 0 AND 600
  AND TRUNC(x.txn_ts) <> TRUNC(x.prev_ts)           -- only pairs that straddle 00:00
ORDER  BY x.gap_seconds;

-- Q3. Card-testing burst detector: next transaction on the same card within 10 min.
--     LEAD gives the look-ahead; a burst start is a txn followed by >= 2 more in 10 min.
SELECT y.card_id,
       y.transaction_id,
       y.txn_ts,
       y.amount,
       y.next_ts,
       ROUND((CAST(y.next_ts AS DATE) - CAST(y.txn_ts AS DATE)) * 86400) AS secs_to_next
FROM (
    SELECT f.card_id, f.transaction_id, f.txn_ts, f.amount,
           LEAD(f.txn_ts) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS next_ts
    FROM   FACT_TRANSACTIONS f
) y
WHERE y.next_ts IS NOT NULL
  AND (CAST(y.next_ts AS DATE) - CAST(y.txn_ts AS DATE)) * 86400 <= 600
ORDER  BY y.card_id, y.txn_ts;

-- Q4. Night-time profile by hour (00:00-03:59 flagged in DIM_TIME.is_night).
SELECT t.txn_hour,
       COUNT(*)                                     AS total_txns,
       SUM(f.is_fraud)                              AS fraud_txns,
       ROUND(100 * SUM(f.is_fraud) / COUNT(*), 3)   AS fraud_rate_pct,
       ROUND(SUM(CASE WHEN f.is_fraud = 1 THEN f.amount ELSE 0 END), 2) AS fraud_loss_inr
FROM   FACT_TRANSACTIONS f
JOIN   DIM_TIME t ON t.time_key = f.time_key
GROUP  BY t.txn_hour
ORDER  BY t.txn_hour;

-- Q5. Top-N highest-value transactions per merchant category (RANK analytic).
SELECT *
FROM (
    SELECT m.merchant_category,
           f.transaction_id,
           f.amount,
           f.is_fraud,
           RANK() OVER (PARTITION BY m.merchant_category ORDER BY f.amount DESC) AS amount_rank
    FROM   FACT_TRANSACTIONS f
    JOIN   DIM_MERCHANT m ON m.merchant_id = f.merchant_id
)
WHERE amount_rank <= 3
ORDER  BY merchant_category, amount_rank;

-- -----------------------------------------------------------------------------
-- PART 2  Feature view: one row per transaction with all window features
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW VW_TXN_FEATURES AS
SELECT b.*,
       CASE WHEN b.prev_ts IS NULL THEN NULL
            ELSE ROUND((CAST(b.txn_ts AS DATE) - CAST(b.prev_ts AS DATE)) * 86400)
       END AS gap_seconds,
       GREATEST(CASE WHEN b.card_txn_count >= 5 THEN b.card_p95 ELSE 0 END,
                b.cat_q3 + 1.5 * (b.cat_q3 - b.cat_q1)) AS r1_threshold_inr
FROM (
    SELECT f.transaction_id,
           f.card_id,
           f.merchant_id,
           m.merchant_category,
           f.city,
           f.time_key,
           f.txn_ts,
           f.amount,
           f.is_fraud,
           f.is_rapid_repeat,
           f.amount_outlier_iqr,
           EXTRACT(HOUR FROM f.txn_ts) AS txn_hour,
           LAG(f.txn_ts)            OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS prev_ts,
           LAG(m.merchant_category) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS prev_category,
           LAG(f.city)              OVER (PARTITION BY f.card_id ORDER BY f.txn_ts, f.transaction_id) AS prev_city,
           COUNT(*) OVER (PARTITION BY f.card_id)                                   AS card_txn_count,
           PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY f.amount)
               OVER (PARTITION BY f.card_id)                                        AS card_p95,
           PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY f.amount)
               OVER (PARTITION BY m.merchant_category)                              AS cat_q1,
           PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY f.amount)
               OVER (PARTITION BY m.merchant_category)                              AS cat_q3,
           PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY f.amount)
               OVER (PARTITION BY m.merchant_category)                              AS cat_p90,
           COUNT(*) OVER (PARTITION BY f.card_id ORDER BY f.txn_ts
                          RANGE BETWEEN INTERVAL '10' MINUTE PRECEDING AND CURRENT ROW) AS txn_count_10m
    FROM   FACT_TRANSACTIONS f
    JOIN   DIM_MERCHANT m ON m.merchant_id = f.merchant_id
) b;

-- -----------------------------------------------------------------------------
-- PART 3  Rule flags, combined score and risk level
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW VW_RULE_FLAGS_BASE AS
SELECT f.transaction_id,
       f.card_id,
       f.merchant_id,
       f.merchant_category,
       f.city,
       f.time_key,
       f.txn_ts,
       f.txn_hour,
       f.amount,
       f.is_fraud,
       f.is_rapid_repeat,
       f.amount_outlier_iqr,
       f.gap_seconds,
       f.txn_count_10m,
       f.r1_threshold_inr,
       CASE WHEN f.amount > f.r1_threshold_inr THEN 1 ELSE 0 END AS r1_high_amount,
       CASE WHEN f.txn_count_10m >= 3 THEN 1 ELSE 0 END          AS r2_velocity,
       CASE WHEN f.amount >= f.cat_p90
             AND (   f.txn_hour BETWEEN 0 AND 3
                  OR (    f.gap_seconds BETWEEN 0 AND 3600
                      AND (   f.merchant_category <> f.prev_category
                           OR (    f.city <> f.prev_city
                               AND f.city <> 'Unknown'
                               AND f.prev_city <> 'Unknown'))))
            THEN 1 ELSE 0 END                                      AS r3_odd_hour_or_shift
FROM VW_TXN_FEATURES f;

CREATE OR REPLACE VIEW VW_RULE_SCORED AS
SELECT x.*,
       CASE WHEN x.risk_score >= 0.8 THEN 'High'
            WHEN x.risk_score >= 0.4 THEN 'Medium'
            WHEN x.risk_score >  0   THEN 'Low'
            ELSE 'None' END                                        AS risk_level,
       CASE WHEN x.risk_score >= 0.4 THEN 1 ELSE 0 END             AS combined_flag
FROM (
    SELECT r.*,
           ROUND(0.4 * r.r1_high_amount
               + 0.4 * r.r2_velocity
               + 0.2 * r.r3_odd_hour_or_shift, 2)                  AS risk_score
    FROM VW_RULE_FLAGS_BASE r
) x;

-- -----------------------------------------------------------------------------
-- PART 4  Reporting views for Power BI
-- -----------------------------------------------------------------------------

-- 4a. Executive summary by day and category (KPI cards, trend lines).
CREATE OR REPLACE VIEW VW_FRAUD_SUMMARY AS
SELECT TRUNC(f.txn_ts)                                     AS txn_date,
       m.merchant_category,
       COUNT(*)                                            AS total_txns,
       SUM(f.is_fraud)                                     AS fraud_txns,
       ROUND(100 * SUM(f.is_fraud) / COUNT(*), 4)          AS fraud_rate_pct,
       ROUND(SUM(f.amount), 2)                             AS total_volume_inr,
       ROUND(SUM(CASE WHEN f.is_fraud = 1 THEN f.amount ELSE 0 END), 2) AS fraud_loss_inr,
       ROUND(AVG(CASE WHEN f.is_fraud = 1 THEN f.amount END), 2)        AS avg_fraud_ticket_inr
FROM   FACT_TRANSACTIONS f
JOIN   DIM_MERCHANT m ON m.merchant_id = f.merchant_id
GROUP  BY TRUNC(f.txn_ts), m.merchant_category;

-- 4b. Flagged-transaction investigation list (drill-through target in Power BI).
CREATE OR REPLACE VIEW VW_FLAGGED_TRANSACTIONS AS
SELECT s.transaction_id,
       s.card_id,
       c.card_tier,
       c.home_city,
       s.city                                     AS txn_city,
       s.merchant_id,
       mm.merchant_name,
       s.merchant_category,
       s.txn_ts,
       s.txn_hour,
       s.amount,
       s.gap_seconds,
       s.txn_count_10m,
       s.r1_high_amount,
       s.r2_velocity,
       s.r3_odd_hour_or_shift,
       s.risk_score,
       s.risk_level,
       s.is_fraud,
       CASE WHEN s.is_fraud = 1 THEN 'TRUE POSITIVE' ELSE 'FALSE POSITIVE' END AS outcome
FROM   VW_RULE_SCORED s
JOIN   DIM_CUSTOMER c  ON c.card_id     = s.card_id
JOIN   DIM_MERCHANT mm ON mm.merchant_id = s.merchant_id
WHERE  s.combined_flag = 1;

-- 4c. Rule precision / recall / confusion counts (one row per rule and the combined engine).
CREATE OR REPLACE VIEW VW_RULE_PRECISION_RECALL AS
WITH rule_counts AS (
    SELECT 'R1_HIGH_AMOUNT' AS rule_name,
           SUM(CASE WHEN r1_high_amount = 1 AND is_fraud = 1 THEN 1 ELSE 0 END) AS tp,
           SUM(CASE WHEN r1_high_amount = 1 AND is_fraud = 0 THEN 1 ELSE 0 END) AS fp,
           SUM(CASE WHEN r1_high_amount = 0 AND is_fraud = 1 THEN 1 ELSE 0 END) AS fn,
           SUM(CASE WHEN r1_high_amount = 0 AND is_fraud = 0 THEN 1 ELSE 0 END) AS tn
    FROM   VW_RULE_SCORED
    UNION ALL
    SELECT 'R2_VELOCITY',
           SUM(CASE WHEN r2_velocity = 1 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r2_velocity = 1 AND is_fraud = 0 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r2_velocity = 0 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r2_velocity = 0 AND is_fraud = 0 THEN 1 ELSE 0 END)
    FROM   VW_RULE_SCORED
    UNION ALL
    SELECT 'R3_ODD_HOUR_OR_SHIFT',
           SUM(CASE WHEN r3_odd_hour_or_shift = 1 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r3_odd_hour_or_shift = 1 AND is_fraud = 0 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r3_odd_hour_or_shift = 0 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN r3_odd_hour_or_shift = 0 AND is_fraud = 0 THEN 1 ELSE 0 END)
    FROM   VW_RULE_SCORED
    UNION ALL
    SELECT 'COMBINED_ENGINE',
           SUM(CASE WHEN combined_flag = 1 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN combined_flag = 1 AND is_fraud = 0 THEN 1 ELSE 0 END),
           SUM(CASE WHEN combined_flag = 0 AND is_fraud = 1 THEN 1 ELSE 0 END),
           SUM(CASE WHEN combined_flag = 0 AND is_fraud = 0 THEN 1 ELSE 0 END)
    FROM   VW_RULE_SCORED
)
SELECT rule_name,
       tp, fp, fn, tn,
       tp + fp                                              AS flagged,
       NVL(ROUND(tp / NULLIF(tp + fp, 0), 4), 0)            AS precision_rate,
       NVL(ROUND(tp / NULLIF(tp + fn, 0), 4), 0)            AS recall_rate,
       NVL(ROUND(2 * tp / NULLIF(2 * tp + fp + fn, 0), 4), 0) AS f1_score,
       NVL(ROUND(fp / NULLIF(fp + tn, 0), 6), 0)            AS false_positive_rate
FROM   rule_counts;

-- 4d. Hour-of-day fraud profile (heat-map source for the night-time story).
CREATE OR REPLACE VIEW VW_HOURLY_FRAUD_PROFILE AS
SELECT t.txn_hour,
       t.is_night,
       COUNT(*)                                             AS total_txns,
       SUM(f.is_fraud)                                      AS fraud_txns,
       ROUND(100 * SUM(f.is_fraud) / COUNT(*), 4)           AS fraud_rate_pct,
       ROUND(SUM(CASE WHEN f.is_fraud = 1 THEN f.amount ELSE 0 END), 2) AS fraud_loss_inr
FROM   FACT_TRANSACTIONS f
JOIN   DIM_TIME t ON t.time_key = f.time_key
GROUP  BY t.txn_hour, t.is_night;

-- -----------------------------------------------------------------------------
-- PART 5  Reconciliation of SQL rule output against the Python run
--         Expected values come from outputs/rule_performance_metrics.csv
-- -----------------------------------------------------------------------------
SELECT p.rule_name,
       p.flagged                                  AS sql_flagged,
       p.tp, p.fp, p.fn, p.tn,
       p.precision_rate, p.recall_rate, p.f1_score
FROM   VW_RULE_PRECISION_RECALL p
ORDER  BY CASE p.rule_name WHEN 'R1_HIGH_AMOUNT' THEN 1 WHEN 'R2_VELOCITY' THEN 2
                           WHEN 'R3_ODD_HOUR_OR_SHIFT' THEN 3 ELSE 4 END;
-- Expected (Python, seed 42):
--   R1_HIGH_AMOUNT        flagged 404  TP 44 FP 360 FN 40 TN 49621
--   R2_VELOCITY           flagged  33  TP 22 FP  11 FN 62 TN 49970
--   R3_ODD_HOUR_OR_SHIFT  flagged 865  TP 41 FP 824 FN 43 TN 49157
--   COMBINED_ENGINE       flagged 426  TP 55 FP 371 FN 29 TN 49610

-- -----------------------------------------------------------------------------
-- PART 6  Investigation drill-down example (one flagged card, full timeline)
-- -----------------------------------------------------------------------------
SELECT v.card_id,
       v.txn_ts,
       v.amount,
       v.merchant_category,
       v.city,
       v.gap_seconds,
       v.txn_count_10m,
       v.r1_high_amount, v.r2_velocity, v.r3_odd_hour_or_shift,
       v.risk_level,
       v.is_fraud
FROM   VW_RULE_SCORED v
WHERE  v.card_id = (SELECT card_id FROM FACT_TRANSACTIONS WHERE is_fraud = 1
                    AND ROWNUM = 1)
ORDER  BY v.txn_ts;
