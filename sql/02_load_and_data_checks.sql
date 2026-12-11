-- =============================================================================
-- 02_load_and_data_checks.sql
-- Load pipeline (SQL*Loader -> staging -> dimensions -> fact -> alerts)
-- followed by reconciliation checks against control_totals.csv.
--
-- PART A : SQL*Loader control files (save each block as the named .ctl file)
-- PART B : Post-load transformations (run in SQL*Plus / SQL Developer)
-- PART C : Data-quality and reconciliation queries
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART A  SQL*Loader control files
-- Run from the data/processed folder, for example:
--   sqlldr userid=fraud_dw/*****@ORCLPDB1 control=load_fact.ctl log=load_fact.log bad=load_fact.bad
-- -----------------------------------------------------------------------------
/*
---- load_dim_customer.ctl ------------------------------------------------------
OPTIONS (SKIP=1)
LOAD DATA
INFILE 'dim_customer.csv'
APPEND INTO TABLE DIM_CUSTOMER
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' TRAILING NULLCOLS
(card_id, home_city, card_tier)

---- load_dim_merchant.ctl ------------------------------------------------------
OPTIONS (SKIP=1)
LOAD DATA
INFILE 'dim_merchant.csv'
APPEND INTO TABLE DIM_MERCHANT
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' TRAILING NULLCOLS
(merchant_id, merchant_name, merchant_category)

---- load_dim_time.ctl ----------------------------------------------------------
OPTIONS (SKIP=1)
LOAD DATA
INFILE 'dim_time.csv'
APPEND INTO TABLE DIM_TIME
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' TRAILING NULLCOLS
(time_key INTEGER EXTERNAL,
 full_hour_ts CHAR(19) "TO_TIMESTAMP(:full_hour_ts,'YYYY-MM-DD HH24:MI:SS')",
 txn_date     CHAR(10) "TO_DATE(:txn_date,'YYYY-MM-DD')",
 txn_hour     INTEGER EXTERNAL,
 day_name, month_name,
 is_night     INTEGER EXTERNAL)

---- load_fact.ctl --------------------------------------------------------------
OPTIONS (SKIP=1, ERRORS=50, ROWS=5000, DIRECT=FALSE)
LOAD DATA
INFILE 'fact_transactions.csv'
APPEND INTO TABLE STG_TRANSACTIONS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' TRAILING NULLCOLS
(transaction_id   CHAR(20),
 card_id          CHAR(10),
 merchant_id      CHAR(10),
 time_key         INTEGER EXTERNAL,
 txn_ts           CHAR(19),
 amount           DECIMAL EXTERNAL,
 city             CHAR(50),
 is_fraud         INTEGER EXTERNAL,
 is_rapid_repeat  INTEGER EXTERNAL,
 seconds_since_prev_card_txn INTEGER EXTERNAL NULLIF seconds_since_prev_card_txn = BLANKS,
 amount_outlier_iqr INTEGER EXTERNAL,
 is_night         INTEGER EXTERNAL)

---- load_alerts.ctl ------------------------------------------------------------
OPTIONS (SKIP=1)
LOAD DATA
INFILE 'fraud_alerts_long.csv'
APPEND INTO TABLE FACT_FRAUD_ALERTS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' TRAILING NULLCOLS
(transaction_id CHAR(20),
 rule_name      CHAR(40),
 rule_weight    DECIMAL EXTERNAL,
 flagged_at     CHAR(19) "TO_TIMESTAMP(:flagged_at,'YYYY-MM-DD HH24:MI:SS')",
 risk_level     CHAR(10),
 is_confirmed_fraud INTEGER EXTERNAL)
*/

-- -----------------------------------------------------------------------------
-- PART B  Post-load transformations
-- -----------------------------------------------------------------------------
SET SERVEROUTPUT ON;

-- B1. Move staged transactions into the fact table, converting text timestamps.
--     Idempotent: rows already present are skipped by NOT EXISTS.
INSERT INTO FACT_TRANSACTIONS (
    transaction_id, card_id, merchant_id, time_key, txn_ts, amount, city,
    is_fraud, is_rapid_repeat, seconds_since_prev_card_txn, amount_outlier_iqr, is_night)
SELECT s.transaction_id,
       s.card_id,
       s.merchant_id,
       s.time_key,
       TO_TIMESTAMP(s.txn_ts, 'YYYY-MM-DD HH24:MI:SS'),
       s.amount,
       s.city,
       s.is_fraud,
       s.is_rapid_repeat,
       s.seconds_since_prev_card_txn,
       s.amount_outlier_iqr,
       s.is_night
FROM   STG_TRANSACTIONS s
WHERE  NOT EXISTS (SELECT 1 FROM FACT_TRANSACTIONS f WHERE f.transaction_id = s.transaction_id);

-- B2. Load the alert table from the staged-rule export if needed. The sequence
--     supplies alert_id. (The fraud_alerts_long.csv is loaded via load_alerts.ctl.)

-- B3. Record the run in the audit log and commit.
INSERT INTO ETL_RUN_LOG (step_name, row_count, status)
SELECT 'LOAD_FACT_TRANSACTIONS', COUNT(*), 'OK' FROM FACT_TRANSACTIONS;
COMMIT;

-- B4. Refresh optimizer statistics so the window-function plans are costed correctly.
BEGIN
  DBMS_STATS.GATHER_TABLE_STATS(USER, 'FACT_TRANSACTIONS', cascade => TRUE);
  DBMS_STATS.GATHER_TABLE_STATS(USER, 'FACT_FRAUD_ALERTS', cascade => TRUE);
END;
/

-- -----------------------------------------------------------------------------
-- PART C  Data-quality and reconciliation checks
-- Each check returns a PASS/FAIL line. Expected values come from control_totals.csv,
-- loaded into CTL_CONTROL_TOTALS for this purpose.
-- -----------------------------------------------------------------------------
CREATE TABLE CTL_CONTROL_TOTALS (
    table_name           VARCHAR2(40) PRIMARY KEY,
    expected_rows        NUMBER(12) NOT NULL,
    expected_fraud_rows  NUMBER(12),
    expected_amount_sum  NUMBER(16,2)
);
-- Load with SQL*Loader using control_totals.csv (skip header, comma-delimited),
-- or insert the four rows reported by the Python run:
-- INSERT INTO CTL_CONTROL_TOTALS VALUES ('FACT_TRANSACTIONS', 50065, 84, 200420299.14);
-- INSERT INTO CTL_CONTROL_TOTALS VALUES ('DIM_CUSTOMER', 2000, NULL, NULL);
-- INSERT INTO CTL_CONTROL_TOTALS VALUES ('DIM_MERCHANT', 36, NULL, NULL);
-- INSERT INTO CTL_CONTROL_TOTALS VALUES ('DIM_TIME', 4368, NULL, NULL);

-- C1. Row counts and control totals (FACT_TRANSACTIONS)
SELECT 'C1 ROW COUNT FACT' AS check_name,
       CASE WHEN f.cnt = c.expected_rows THEN 'PASS' ELSE 'FAIL' END AS status,
       f.cnt AS actual_value, c.expected_rows AS expected_value
FROM  (SELECT COUNT(*) AS cnt FROM FACT_TRANSACTIONS) f
CROSS JOIN CTL_CONTROL_TOTALS c
WHERE c.table_name = 'FACT_TRANSACTIONS';

-- C2. Labelled fraud count reconciles with source CSV
SELECT 'C2 FRAUD COUNT' AS check_name,
       CASE WHEN f.cnt = c.expected_fraud_rows THEN 'PASS' ELSE 'FAIL' END AS status,
       f.cnt AS actual_value, c.expected_fraud_rows AS expected_value
FROM  (SELECT SUM(is_fraud) AS cnt FROM FACT_TRANSACTIONS) f
CROSS JOIN CTL_CONTROL_TOTALS c
WHERE c.table_name = 'FACT_TRANSACTIONS';

-- C3. Total amount reconciles to the cent
SELECT 'C3 AMOUNT SUM' AS check_name,
       CASE WHEN ROUND(f.amt, 2) = c.expected_amount_sum THEN 'PASS' ELSE 'FAIL' END AS status,
       ROUND(f.amt, 2) AS actual_value, c.expected_amount_sum AS expected_value
FROM  (SELECT SUM(amount) AS amt FROM FACT_TRANSACTIONS) f
CROSS JOIN CTL_CONTROL_TOTALS c
WHERE c.table_name = 'FACT_TRANSACTIONS';

-- C4. Dimension row counts
SELECT 'C4 ' || c.table_name || ' ROWS' AS check_name,
       CASE WHEN x.cnt = c.expected_rows THEN 'PASS' ELSE 'FAIL' END AS status,
       x.cnt AS actual_value, c.expected_rows AS expected_value
FROM  CTL_CONTROL_TOTALS c
JOIN  (SELECT 'DIM_CUSTOMER' AS tn, COUNT(*) AS cnt FROM DIM_CUSTOMER
       UNION ALL SELECT 'DIM_MERCHANT', COUNT(*) FROM DIM_MERCHANT
       UNION ALL SELECT 'DIM_TIME', COUNT(*) FROM DIM_TIME) x
  ON x.tn = c.table_name
WHERE c.table_name <> 'FACT_TRANSACTIONS';

-- C5. Referential integrity: orphan keys (expect 0 rows from each query)
SELECT 'C5 ORPHAN CARD_ID' AS check_name, COUNT(*) AS orphan_rows
FROM   FACT_TRANSACTIONS f LEFT JOIN DIM_CUSTOMER c ON c.card_id = f.card_id
WHERE  c.card_id IS NULL;

SELECT 'C5 ORPHAN MERCHANT_ID' AS check_name, COUNT(*) AS orphan_rows
FROM   FACT_TRANSACTIONS f LEFT JOIN DIM_MERCHANT m ON m.merchant_id = f.merchant_id
WHERE  m.merchant_id IS NULL;

SELECT 'C5 ORPHAN TIME_KEY' AS check_name, COUNT(*) AS orphan_rows
FROM   FACT_TRANSACTIONS f LEFT JOIN DIM_TIME t ON t.time_key = f.time_key
WHERE  t.time_key IS NULL;

-- C6. Null and domain checks on mandatory columns (expect 0)
SELECT 'C6 NULL MANDATORY' AS check_name, COUNT(*) AS bad_rows
FROM   FACT_TRANSACTIONS
WHERE  txn_ts IS NULL OR amount IS NULL OR card_id IS NULL OR merchant_id IS NULL;

SELECT 'C6 NON-POSITIVE AMOUNT' AS check_name, COUNT(*) AS bad_rows
FROM   FACT_TRANSACTIONS WHERE amount <= 0;

-- C7. Duplicate detection after load (expect 0)
SELECT 'C7 DUPLICATE TXN IDS' AS check_name, COUNT(*) AS dup_groups
FROM  (SELECT transaction_id FROM FACT_TRANSACTIONS GROUP BY transaction_id HAVING COUNT(*) > 1);

-- C8. Rapid repeats are retained, not dropped (count should be 80 from the Python run)
SELECT 'C8 RAPID REPEATS RETAINED' AS check_name, COUNT(*) AS actual_rows
FROM   FACT_TRANSACTIONS WHERE is_rapid_repeat = 1;

-- C9. Midnight verification: same-card pairs <= 600 s that straddle 00:00:00
--     (expect 57 from the Python run)
WITH seq AS (
    SELECT card_id, txn_ts,
           LAG(txn_ts) OVER (PARTITION BY card_id ORDER BY txn_ts, transaction_id) AS prev_ts
    FROM   FACT_TRANSACTIONS
)
SELECT 'C9 MIDNIGHT PAIRS <=10 MIN' AS check_name,
       COUNT(*) AS actual_rows
FROM   seq
WHERE  prev_ts IS NOT NULL
  AND  TRUNC(txn_ts) <> TRUNC(prev_ts)
  AND  (CAST(txn_ts AS DATE) - CAST(prev_ts AS DATE)) * 86400 BETWEEN 0 AND 600;

-- C10. Fraud label preservation: every label in staging exists in the fact table
SELECT 'C10 FRAUD LABELS PRESERVED' AS check_name,
       COUNT(*) AS staged_fraud_missing_from_fact
FROM   STG_TRANSACTIONS s
WHERE  s.is_fraud = 1
  AND  NOT EXISTS (SELECT 1 FROM FACT_TRANSACTIONS f WHERE f.transaction_id = s.transaction_id);

-- C11. Alert table reconciles with the Python rule output (expect 1,302 rows in total)
SELECT 'C11 ALERT ROWS' AS check_name, COUNT(*) AS actual_rows,
       COUNT(DISTINCT transaction_id) AS distinct_txns
FROM   FACT_FRAUD_ALERTS;
