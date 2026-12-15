# Power BI Build Guide — RetailPulse FY 2025 Analytics

## 1. Data Model & Star Schema Relationships

Import the four CSVs from `data/processed/` into Power BI Desktop:

| Table | Role | Primary Key | Foreign Keys |
|---|---|---|---|
| `fact_orders` | Fact (600 order lines) | `order_id` | `date_key`, `region_key`, `product_key` |
| `dim_date` | Date Dimension (319 active days) | `date_key` | — |
| `dim_region` | Region Dimension (4 regions) | `region_key` | — |
| `dim_product` | Product Dimension (16 SKUs / 4 Categories) | `product_key` | — |

Configure **Many-to-One (`*:1`, Single-direction)** relationships from `fact_orders` to each dimension on `date_key`, `region_key`, and `product_key`. Mark `dim_date` as the Date Table on `order_date`.

## 2. Core DAX Measures

```dax
Total Sales = SUM(fact_orders[sales])
Total Profit = SUM(fact_orders[profit])
Total Cost = SUM(fact_orders[cost])
Total Orders = DISTINCTCOUNT(fact_orders[order_id])
Total Units = SUM(fact_orders[quantity])

Profit Margin % = DIVIDE([Total Profit], [Total Sales], 0)
Avg Order Value = DIVIDE([Total Sales], [Total Orders], 0)
Avg Profit per Unit = DIVIDE([Total Profit], [Total Units], 0)

MoM Sales Growth % =
VAR PrevMonth = CALCULATE([Total Sales], DATEADD(dim_date[order_date], -1, MONTH))
RETURN DIVIDE([Total Sales] - PrevMonth, PrevMonth, BLANK())

Cumulative Product Share % =
VAR CurrentSales = [Total Sales]
VAR TotalAllSales = CALCULATE([Total Sales], ALL(dim_product))
VAR CumSales =
    CALCULATE(
        [Total Sales],
        FILTER(ALL(dim_product[product_name]), [Total Sales] >= CurrentSales)
    )
RETURN DIVIDE(CumSales, TotalAllSales, 0)
```

## 3. Report Page Blueprint

1. **Page 1 — Executive Commercial Overview**: KPI cards (Total Sales, Total Profit, Margin %, Orders, AOV), Monthly Sales & Profit combo line/bar chart, Category Donut, and Regional Leaderboard.
2. **Page 2 — Region × Category & Product Pareto**: Matrix heatmap (`Region` × `Category` with conditional formatting on `Profit Margin %`), 16-product Pareto bar+cumulative line chart, and Unit Price vs Margin scatter plot.
3. **Page 3 — Order Segmentation & Exception Monitoring**: Slicers (`Region`, `Category`, `Order Size Tier`, `Month`), High-Value IQR Outliers & Bottom-Decile Margin Compression table, and drill-through to order-level economics.
