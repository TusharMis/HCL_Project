# 02 — Star Schema Architecture

## Entity-Relationship Diagram

```mermaid
erDiagram
    FACT_ORDERS }o--|| DIM_DATE : "date_key"
    FACT_ORDERS }o--|| DIM_REGION : "region_key"
    FACT_ORDERS }o--|| DIM_PRODUCT : "product_key"

    FACT_ORDERS {
        string order_id PK
        int date_key FK
        int region_key FK
        int product_key FK
        date order_date
        string region
        string category
        string product
        int quantity
        float unit_price
        float sales
        float cost
        float profit
        float profit_margin_pct
        float profit_per_unit
        string order_size_tier
        string value_tier
    }

    DIM_DATE {
        int date_key PK
        date order_date
        int year
        int quarter_num
        string quarter
        int month_num
        string month_name
        string month_period
        int week_of_year
        string day_of_week
        int is_weekend
    }

    DIM_REGION {
        int region_key PK
        string region_name
        int order_count
        int total_units
        float total_sales
        float total_profit
        float avg_margin_pct
    }

    DIM_PRODUCT {
        int product_key PK
        string product_name
        string category
        int order_count
        int total_units
        float avg_unit_price
        float min_unit_price
        float max_unit_price
        float total_sales
        float total_profit
        float avg_margin_pct
    }
```

## Grain & Integrity Guarantees

* **Fact Grain**: One row per customer order line (`order_id`), spanning 600 unique orders across 319 active order days in FY 2025.
* **Referential Integrity**: Enforced in both Python (`01_etl_and_star_schema.py`) and SQL (`sql/02_load_and_reconciliation.sql`) with zero orphan foreign keys.
