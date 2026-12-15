-- ============================================================================
-- RetailPulse FY 2025 Retail Sales & Profit Analytics
-- File: sql/03_analytical_views_and_kpis.sql
-- Purpose: Executive SQL views using CTEs and Window Functions
-- ============================================================================

-- View 1: Monthly Sales, Profit, MoM Growth, and 3-Month Rolling Average
CREATE OR REPLACE VIEW vw_monthly_performance AS
WITH monthly_agg AS (
    SELECT
        d.month_num,
        d.month_period,
        d.month_name,
        d.quarter,
        COUNT(f.order_id) AS orders,
        SUM(f.quantity) AS units,
        ROUND(SUM(f.sales), 2) AS sales,
        ROUND(SUM(f.profit), 2) AS profit,
        ROUND(SUM(f.profit) * 100.0 / NULLIF(SUM(f.sales), 0), 2) AS margin_pct
    FROM fact_orders f
    JOIN dim_date d ON f.date_key = d.date_key
    GROUP BY d.month_num, d.month_period, d.month_name, d.quarter
)
SELECT
    month_num,
    month_period,
    month_name,
    quarter,
    orders,
    units,
    sales,
    profit,
    margin_pct,
    ROUND((sales - LAG(sales) OVER (ORDER BY month_num)) * 100.0 /
          NULLIF(LAG(sales) OVER (ORDER BY month_num), 0), 2) AS mom_sales_growth_pct,
    ROUND(AVG(sales) OVER (ORDER BY month_num ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS rolling_3m_sales,
    ROUND(SUM(sales) OVER (ORDER BY month_num), 2) AS cumulative_sales
FROM monthly_agg
ORDER BY month_num;

-- View 2: Product Pareto (ABC) Classification
CREATE OR REPLACE VIEW vw_product_pareto AS
WITH prod_agg AS (
    SELECT
        p.category,
        p.product_name,
        COUNT(f.order_id) AS orders,
        SUM(f.quantity) AS units,
        ROUND(SUM(f.sales), 2) AS sales,
        ROUND(SUM(f.profit), 2) AS profit,
        ROUND(SUM(f.profit) * 100.0 / NULLIF(SUM(f.sales), 0), 2) AS margin_pct
    FROM fact_orders f
    JOIN dim_product p ON f.product_key = p.product_key
    GROUP BY p.category, p.product_name
),
pareto AS (
    SELECT
        *,
        ROUND(sales * 100.0 / SUM(sales) OVER (), 2) AS sales_share_pct,
        ROUND(SUM(sales) OVER (ORDER BY sales DESC) * 100.0 / SUM(sales) OVER (), 2) AS cum_sales_share_pct
    FROM prod_agg
)
SELECT
    *,
    CASE
        WHEN cum_sales_share_pct <= 80.0 THEN 'A (Core 80%)'
        WHEN cum_sales_share_pct <= 95.0 THEN 'B (Growth 15%)'
        ELSE 'C (Long-Tail 5%)'
    END AS abc_class
FROM pareto
ORDER BY sales DESC;

-- View 3: Region x Category Margin Matrix with Regional Ranking
CREATE OR REPLACE VIEW vw_region_category_matrix AS
SELECT
    r.region_name,
    p.category,
    COUNT(f.order_id) AS orders,
    SUM(f.quantity) AS units,
    ROUND(SUM(f.sales), 2) AS sales,
    ROUND(SUM(f.profit), 2) AS profit,
    ROUND(SUM(f.profit) * 100.0 / NULLIF(SUM(f.sales), 0), 2) AS margin_pct,
    RANK() OVER (PARTITION BY r.region_name ORDER BY SUM(f.sales) DESC) AS category_rank_in_region
FROM fact_orders f
JOIN dim_region r ON f.region_key = r.region_key
JOIN dim_product p ON f.product_key = p.product_key
GROUP BY r.region_name, p.category;
