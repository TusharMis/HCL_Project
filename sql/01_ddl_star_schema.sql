-- ============================================================================
-- RetailPulse FY 2025 Retail Sales & Profit Analytics
-- File: sql/01_ddl_star_schema.sql
-- Purpose: Star Schema DDL (ANSI / PostgreSQL / Oracle-adaptable)
-- ============================================================================

-- Dimension: Region
CREATE TABLE dim_region (
    region_key      INTEGER PRIMARY KEY,
    region_name     VARCHAR(32) NOT NULL UNIQUE,
    order_count     INTEGER NOT NULL,
    total_units     INTEGER NOT NULL,
    total_sales     NUMERIC(14, 2) NOT NULL,
    total_profit    NUMERIC(14, 2) NOT NULL,
    avg_margin_pct  NUMERIC(6, 2) NOT NULL
);

-- Dimension: Product
CREATE TABLE dim_product (
    product_key     INTEGER PRIMARY KEY,
    product_name    VARCHAR(64) NOT NULL UNIQUE,
    category        VARCHAR(32) NOT NULL,
    order_count     INTEGER NOT NULL,
    total_units     INTEGER NOT NULL,
    avg_unit_price  NUMERIC(12, 2) NOT NULL,
    min_unit_price  NUMERIC(12, 2) NOT NULL,
    max_unit_price  NUMERIC(12, 2) NOT NULL,
    total_sales     NUMERIC(14, 2) NOT NULL,
    total_profit    NUMERIC(14, 2) NOT NULL,
    avg_margin_pct  NUMERIC(6, 2) NOT NULL
);

-- Dimension: Date
CREATE TABLE dim_date (
    date_key        INTEGER PRIMARY KEY,
    order_date      DATE NOT NULL UNIQUE,
    year            INTEGER NOT NULL,
    quarter_num     INTEGER NOT NULL,
    quarter         VARCHAR(4) NOT NULL,
    month_num       INTEGER NOT NULL,
    month_name      VARCHAR(8) NOT NULL,
    month_period    VARCHAR(7) NOT NULL,
    week_of_year    INTEGER NOT NULL,
    day_of_week_num INTEGER NOT NULL,
    day_of_week     VARCHAR(16) NOT NULL,
    is_weekend      INTEGER NOT NULL CHECK (is_weekend IN (0, 1))
);

-- Fact: Orders
CREATE TABLE fact_orders (
    order_id           VARCHAR(16) PRIMARY KEY,
    date_key           INTEGER NOT NULL REFERENCES dim_date(date_key),
    region_key         INTEGER NOT NULL REFERENCES dim_region(region_key),
    product_key        INTEGER NOT NULL REFERENCES dim_product(product_key),
    order_date         DATE NOT NULL,
    region             VARCHAR(32) NOT NULL,
    category           VARCHAR(32) NOT NULL,
    product            VARCHAR(64) NOT NULL,
    quantity           INTEGER NOT NULL CHECK (quantity > 0),
    unit_price         NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
    sales              NUMERIC(14, 2) NOT NULL CHECK (sales > 0),
    cost               NUMERIC(14, 2) NOT NULL CHECK (cost >= 0),
    profit             NUMERIC(14, 2) NOT NULL,
    profit_margin_pct  NUMERIC(8, 4) NOT NULL,
    profit_per_unit    NUMERIC(12, 2) NOT NULL,
    order_size_tier    VARCHAR(24) NOT NULL,
    value_tier         VARCHAR(32) NOT NULL
);

-- Analytical Indexes
CREATE INDEX idx_fact_orders_date     ON fact_orders(date_key);
CREATE INDEX idx_fact_orders_region   ON fact_orders(region_key);
CREATE INDEX idx_fact_orders_product  ON fact_orders(product_key);
CREATE INDEX idx_fact_orders_category ON fact_orders(category);
