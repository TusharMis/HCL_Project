# 02. Star Schema

The warehouse uses a star schema with one fact table of transactions, one fact table of rule
alerts, and three conformed dimensions. Every fact row joins to dimensions through surrogate-style
natural keys that are stable across loads.

```mermaid
erDiagram
    DIM_CUSTOMER ||--o{ FACT_TRANSACTIONS : "card_id"
    DIM_MERCHANT ||--o{ FACT_TRANSACTIONS : "merchant_id"
    DIM_TIME     ||--o{ FACT_TRANSACTIONS : "time_key"
    FACT_TRANSACTIONS ||--o{ FACT_FRAUD_ALERTS : "transaction_id"

    DIM_CUSTOMER {
        VARCHAR2_10 card_id PK
        VARCHAR2_50 home_city
        VARCHAR2_20 card_tier "Standard | Gold | Platinum"
    }

    DIM_MERCHANT {
        VARCHAR2_10 merchant_id PK
        VARCHAR2_100 merchant_name
        VARCHAR2_50 merchant_category
    }

    DIM_TIME {
        NUMBER_10 time_key PK "YYYYMMDDHH, hourly grain"
        TIMESTAMP full_hour_ts UK
        DATE txn_date
        NUMBER_2 txn_hour "0-23"
        VARCHAR2_10 day_name
        VARCHAR2_10 month_name
        NUMBER_1 is_night "1 = 00:00-03:59"
    }

    FACT_TRANSACTIONS {
        VARCHAR2_20 transaction_id PK
        VARCHAR2_10 card_id FK
        VARCHAR2_10 merchant_id FK
        NUMBER_10 time_key FK
        TIMESTAMP txn_ts "second precision"
        NUMBER_12_2 amount "INR, > 0"
        VARCHAR2_50 city
        NUMBER_1 is_fraud "label 0/1"
        NUMBER_1 is_rapid_repeat
        NUMBER_12 seconds_since_prev_card_txn "NULL on first txn"
        NUMBER_1 amount_outlier_iqr
        NUMBER_1 is_night
        TIMESTAMP load_ts
    }

    FACT_FRAUD_ALERTS {
        NUMBER_12 alert_id PK "SEQ_FRAUD_ALERT_ID"
        VARCHAR2_20 transaction_id FK
        VARCHAR2_40 rule_name "R1 | R2 | R3"
        NUMBER_3_2 rule_weight
        TIMESTAMP flagged_at
        VARCHAR2_10 risk_level "Low | Medium | High"
        NUMBER_1 is_confirmed_fraud
    }
```

## Keys and constraints

| Table | Primary key | Foreign keys | Other constraints |
|-------|-------------|--------------|-------------------|
| DIM_CUSTOMER | `card_id` | none | `card_tier` in (Standard, Gold, Platinum) |
| DIM_MERCHANT | `merchant_id` | none | `merchant_category` NOT NULL |
| DIM_TIME | `time_key` | none | `full_hour_ts` unique; `txn_hour` 0–23; `is_night` 0/1 |
| FACT_TRANSACTIONS | `transaction_id` | `card_id`→DIM_CUSTOMER, `merchant_id`→DIM_MERCHANT, `time_key`→DIM_TIME | `amount > 0`; flags 0/1 |
| FACT_FRAUD_ALERTS | `alert_id` (sequence) | `transaction_id`→FACT_TRANSACTIONS | unique (`transaction_id`, `rule_name`); `rule_name` in R1/R2/R3 |

## Grain

* **FACT_TRANSACTIONS:** one row per card authorisation. Labelled fraud stays in this table, so
  rule performance can be measured at the source grain.
* **FACT_FRAUD_ALERTS:** one row per (transaction, rule) hit. A transaction flagged by two rules
  appears twice. This long format lets Power BI slice alerts by rule without unpivoting.
* **DIM_TIME:** one row per hour. Day-level slicing comes from `txn_date`, and a separate calendar
  table is used in Power BI for date-intelligence functions (see the build guide).

## Why `time_key` is an integer

`YYYYMMDDHH` gives a sortable, index-friendly key that the Python layer can produce without a
lookup, and it avoids a timestamp join on 50,000 rows.
