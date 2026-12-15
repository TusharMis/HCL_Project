-- ============================================================================
-- RetailPulse FY 2025 Retail Sales & Profit Analytics
-- File: sql/02_load_and_reconciliation.sql
-- Purpose: Data load verification and C1-C8 control total reconciliation
-- ============================================================================

-- C1: Row count check (Expected: 600 orders)
SELECT 'C1_ROW_COUNT' AS check_id,
       COUNT(*) AS observed_rows,
       CASE WHEN COUNT(*) = 600 THEN 'PASS' ELSE 'FAIL' END AS status
FROM fact_orders;

-- C2: Primary key uniqueness (Expected: 600 distinct order_id)
SELECT 'C2_UNIQUE_ORDER_ID' AS check_id,
       COUNT(DISTINCT order_id) AS distinct_orders,
       CASE WHEN COUNT(*) = COUNT(DISTINCT order_id) THEN 'PASS' ELSE 'FAIL' END AS status
FROM fact_orders;

-- C3: Arithmetic integrity (Sales = Quantity * Unit_Price)
SELECT 'C3_SALES_FORMULA' AS check_id,
       SUM(CASE WHEN ABS(sales - (quantity * unit_price)) > 0.01 THEN 1 ELSE 0 END) AS mismatches,
       CASE WHEN SUM(CASE WHEN ABS(sales - (quantity * unit_price)) > 0.01 THEN 1 ELSE 0 END) = 0
            THEN 'PASS' ELSE 'FAIL' END AS status
FROM fact_orders;

-- C4: Referential integrity (0 orphan keys across all 3 dimensions)
SELECT 'C4_ORPHAN_KEYS' AS check_id,
       (SELECT COUNT(*) FROM fact_orders f LEFT JOIN dim_date d ON f.date_key = d.date_key WHERE d.date_key IS NULL)
     + (SELECT COUNT(*) FROM fact_orders f LEFT JOIN dim_region r ON f.region_key = r.region_key WHERE r.region_key IS NULL)
     + (SELECT COUNT(*) FROM fact_orders f LEFT JOIN dim_product p ON f.product_key = p.product_key WHERE p.product_key IS NULL) AS orphan_count;

-- C5: Financial Control Totals (Expected: Sales = 51602029.00, Profit = 10505825.53, Units = 2521)
SELECT 'C5_CONTROL_TOTALS' AS check_id,
       SUM(quantity) AS total_units,
       ROUND(SUM(sales), 2) AS total_sales,
       ROUND(SUM(cost), 2) AS total_cost,
       ROUND(SUM(profit), 2) AS total_profit,
       ROUND(SUM(profit) * 100.0 / SUM(sales), 2) AS overall_margin_pct
FROM fact_orders;
