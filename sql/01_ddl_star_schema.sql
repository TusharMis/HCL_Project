-- =============================================================================
-- 01_ddl_star_schema.sql
-- Star schema for Credit Card Transaction & Fraud Pattern Analysis
-- Target: Oracle 19c or later. Run as the schema owner (e.g. FRAUD_DW).
--
-- Object list
--   Sequences : SEQ_FRAUD_ALERT_ID, SEQ_ETL_RUN_ID
--   Dimensions: DIM_CUSTOMER, DIM_MERCHANT, DIM_TIME
--   Facts     : FACT_TRANSACTIONS, FACT_FRAUD_ALERTS
--   Staging   : STG_TRANSACTIONS (SQL*Loader landing table)
--   Audit     : ETL_RUN_LOG
-- =============================================================================
SET DEFINE OFF;

-- -----------------------------------------------------------------------------
-- 1. Clean-up (safe to re-run; children are dropped before parents)
-- -----------------------------------------------------------------------------
BEGIN
  FOR t IN (SELECT table_name FROM user_tables
            WHERE table_name IN ('FACT_FRAUD_ALERTS', 'FACT_TRANSACTIONS', 'DIM_TIME',
                                 'DIM_MERCHANT', 'DIM_CUSTOMER', 'STG_TRANSACTIONS', 'ETL_RUN_LOG')) LOOP
    EXECUTE IMMEDIATE 'DROP TABLE ' || t.table_name || ' CASCADE CONSTRAINTS PURGE';
  END LOOP;
END;
/

BEGIN
  EXECUTE IMMEDIATE 'DROP SEQUENCE SEQ_FRAUD_ALERT_ID';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLCODE != -2289 THEN RAISE; END IF;   -- -2289: sequence does not exist
END;
/
BEGIN
  EXECUTE IMMEDIATE 'DROP SEQUENCE SEQ_ETL_RUN_ID';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLCODE != -2289 THEN RAISE; END IF;
END;
/

-- -----------------------------------------------------------------------------
-- 2. Sequences
-- -----------------------------------------------------------------------------
CREATE SEQUENCE SEQ_FRAUD_ALERT_ID START WITH 1 INCREMENT BY 1 CACHE 100 NOCYCLE;
CREATE SEQUENCE SEQ_ETL_RUN_ID   START WITH 1 INCREMENT BY 1 CACHE 20  NOCYCLE;

-- -----------------------------------------------------------------------------
-- 3. Dimensions
-- -----------------------------------------------------------------------------
CREATE TABLE DIM_CUSTOMER (
    card_id     VARCHAR2(10)  NOT NULL,
    home_city   VARCHAR2(50)  NOT NULL,
    card_tier   VARCHAR2(20)  NOT NULL,
    CONSTRAINT PK_DIM_CUSTOMER      PRIMARY KEY (card_id),
    CONSTRAINT CK_DIM_CUST_TIER     CHECK (card_tier IN ('Standard', 'Gold', 'Platinum'))
);
COMMENT ON TABLE DIM_CUSTOMER IS 'One row per credit card (cardholder-level attributes).';

CREATE TABLE DIM_MERCHANT (
    merchant_id        VARCHAR2(10)  NOT NULL,
    merchant_name      VARCHAR2(100) NOT NULL,
    merchant_category  VARCHAR2(50)  NOT NULL,
    CONSTRAINT PK_DIM_MERCHANT PRIMARY KEY (merchant_id)
);
COMMENT ON TABLE DIM_MERCHANT IS 'Merchant master data with category (MCC-style grouping).';

CREATE TABLE DIM_TIME (
    time_key        NUMBER(10)    NOT NULL,    -- YYYYMMDDHH, hourly grain
    full_hour_ts    TIMESTAMP     NOT NULL,
    txn_date        DATE          NOT NULL,
    txn_hour        NUMBER(2)     NOT NULL,
    day_name        VARCHAR2(10)  NOT NULL,
    month_name      VARCHAR2(10)  NOT NULL,
    is_night        NUMBER(1)     NOT NULL,    -- 1 = 00:00-03:59
    CONSTRAINT PK_DIM_TIME       PRIMARY KEY (time_key),
    CONSTRAINT UQ_DIM_TIME_TS    UNIQUE (full_hour_ts),
    CONSTRAINT CK_DIM_TIME_HOUR  CHECK (txn_hour BETWEEN 0 AND 23),
    CONSTRAINT CK_DIM_TIME_NIGHT CHECK (is_night IN (0, 1))
);
COMMENT ON TABLE DIM_TIME IS 'Hourly calendar dimension. Drives hour-of-day and night-time analysis.';

-- -----------------------------------------------------------------------------
-- 4. Fact: transactions (grain = one card authorisation)
-- -----------------------------------------------------------------------------
CREATE TABLE FACT_TRANSACTIONS (
    transaction_id              VARCHAR2(20)  NOT NULL,
    card_id                     VARCHAR2(10)  NOT NULL,
    merchant_id                 VARCHAR2(10)  NOT NULL,
    time_key                    NUMBER(10)    NOT NULL,
    txn_ts                      TIMESTAMP(0)  NOT NULL,   -- second precision
    amount                      NUMBER(12,2)  NOT NULL,
    city                        VARCHAR2(50)  NOT NULL,
    is_fraud                    NUMBER(1)     NOT NULL,   -- ground-truth label
    is_rapid_repeat             NUMBER(1)     NOT NULL,
    seconds_since_prev_card_txn NUMBER(12)    NULL,       -- NULL for a card's first txn
    amount_outlier_iqr          NUMBER(1)     NOT NULL,
    is_night                    NUMBER(1)     NOT NULL,
    load_ts                     TIMESTAMP     DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT PK_FACT_TRANSACTIONS  PRIMARY KEY (transaction_id),
    CONSTRAINT FK_FACT_CARD          FOREIGN KEY (card_id)     REFERENCES DIM_CUSTOMER (card_id),
    CONSTRAINT FK_FACT_MERCHANT      FOREIGN KEY (merchant_id) REFERENCES DIM_MERCHANT (merchant_id),
    CONSTRAINT FK_FACT_TIME          FOREIGN KEY (time_key)    REFERENCES DIM_TIME (time_key),
    CONSTRAINT CK_FACT_AMOUNT_POS    CHECK (amount > 0),
    CONSTRAINT CK_FACT_FRAUD_BIN     CHECK (is_fraud IN (0, 1)),
    CONSTRAINT CK_FACT_REPEAT_BIN    CHECK (is_rapid_repeat IN (0, 1)),
    CONSTRAINT CK_FACT_OUTLIER_BIN   CHECK (amount_outlier_iqr IN (0, 1)),
    CONSTRAINT CK_FACT_NIGHT_BIN     CHECK (is_night IN (0, 1))
);
COMMENT ON TABLE FACT_TRANSACTIONS IS 'Cleaned card transactions. Fraud labels are kept as-is; no labelled fraud is removed.';
COMMENT ON COLUMN FACT_TRANSACTIONS.is_rapid_repeat IS 'Same card, same amount and category, within 60 s of previous txn. Kept, flagged.';

-- -----------------------------------------------------------------------------
-- 5. Fact: fraud alerts (grain = one rule hit on one transaction)
-- -----------------------------------------------------------------------------
CREATE TABLE FACT_FRAUD_ALERTS (
    alert_id            NUMBER(12)    DEFAULT SEQ_FRAUD_ALERT_ID.NEXTVAL NOT NULL,
    transaction_id      VARCHAR2(20)  NOT NULL,
    rule_name           VARCHAR2(40)  NOT NULL,
    rule_weight         NUMBER(3,2)   NOT NULL,
    flagged_at          TIMESTAMP(0)  NOT NULL,
    risk_level          VARCHAR2(10)  NOT NULL,
    is_confirmed_fraud  NUMBER(1)     NOT NULL,
    CONSTRAINT PK_FACT_FRAUD_ALERTS  PRIMARY KEY (alert_id),
    CONSTRAINT FK_ALERT_TXN          FOREIGN KEY (transaction_id) REFERENCES FACT_TRANSACTIONS (transaction_id),
    CONSTRAINT UQ_ALERT_TXN_RULE     UNIQUE (transaction_id, rule_name),
    CONSTRAINT CK_ALERT_RULE         CHECK (rule_name IN ('R1_HIGH_AMOUNT', 'R2_VELOCITY', 'R3_ODD_HOUR_OR_SHIFT')),
    CONSTRAINT CK_ALERT_RISK         CHECK (risk_level IN ('Low', 'Medium', 'High')),
    CONSTRAINT CK_ALERT_CONFIRMED    CHECK (is_confirmed_fraud IN (0, 1))
);
COMMENT ON TABLE FACT_FRAUD_ALERTS IS 'Rule-engine output in long format (one row per rule that fired).';

-- -----------------------------------------------------------------------------
-- 6. Staging and audit tables
-- -----------------------------------------------------------------------------
CREATE TABLE STG_TRANSACTIONS (
    transaction_id              VARCHAR2(20),
    card_id                     VARCHAR2(10),
    merchant_id                 VARCHAR2(10),
    time_key                    NUMBER(10),
    txn_ts                      VARCHAR2(19),      -- raw text, converted in 02_load
    amount                      NUMBER(12,2),
    city                        VARCHAR2(50),
    is_fraud                    NUMBER(1),
    is_rapid_repeat             NUMBER(1),
    seconds_since_prev_card_txn NUMBER(12),
    amount_outlier_iqr          NUMBER(1),
    is_night                    NUMBER(1)
);

CREATE TABLE ETL_RUN_LOG (
    run_id       NUMBER(10)    DEFAULT SEQ_ETL_RUN_ID.NEXTVAL NOT NULL,
    step_name    VARCHAR2(100) NOT NULL,
    row_count    NUMBER(12),
    run_ts       TIMESTAMP     DEFAULT SYSTIMESTAMP NOT NULL,
    status       VARCHAR2(10)  NOT NULL,
    CONSTRAINT PK_ETL_RUN_LOG PRIMARY KEY (run_id)
);

-- -----------------------------------------------------------------------------
-- 7. Indexes
--    IX_FACT_CARD_TS supports the per-card velocity windows (PARTITION BY card_id
--    ORDER BY txn_ts RANGE ...) and LAG() over the same ordering.
-- -----------------------------------------------------------------------------
CREATE INDEX IX_FACT_CARD_TS      ON FACT_TRANSACTIONS (card_id, txn_ts);
CREATE INDEX IX_FACT_TIME_KEY     ON FACT_TRANSACTIONS (time_key);
CREATE INDEX IX_FACT_MERCHANT     ON FACT_TRANSACTIONS (merchant_id);
CREATE INDEX IX_FACT_FRAUD_FLAG   ON FACT_TRANSACTIONS (is_fraud, amount_outlier_iqr);
CREATE INDEX IX_ALERT_RULE_CONF   ON FACT_FRAUD_ALERTS (rule_name, is_confirmed_fraud);
CREATE INDEX IX_ALERT_FLAGGED_AT  ON FACT_FRAUD_ALERTS (flagged_at);
CREATE INDEX IX_STG_TXN           ON STG_TRANSACTIONS (transaction_id);

-- Gather optimizer statistics after the load (see 02_load_and_data_checks.sql).
