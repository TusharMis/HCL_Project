# 01 — Problem Statement, Business Objectives & KPI Definitions

## Business Context

Multi-region retail and omnichannel commerce teams require unified visibility into revenue velocity, category concentration, regional profit margins, and order-level unit economics across Fiscal Year 2025 (`2025-01-01` to `2025-12-31`). Without structured segmentation and margin diagnostics, high-volume regions can mask silent margin compression, and long-tail SKUs can consume working capital without proportionate profit contribution.

## Objectives

1. **Audit & Model the FY 2025 Order Dataset**: Validate 100% of the 600 order records (`ORD-0001` to `ORD-0600`) for arithmetic consistency (`Sales = Quantity × Unit_Price`), key uniqueness, and completeness, and transform them into an analytical Star Schema.
2. **Quantify Revenue & Margin Drivers**: Measure revenue, cost, profit, and margin across 4 Regions (`North`, `South`, `East`, `West`), 4 Categories (`Electronics`, `Furniture`, `Clothing`, `Accessories`), and 16 Products.
3. **Apply Statistical & ML Modeling**: Perform ABC Pareto concentration analysis, K-Means order segmentation, ANOVA/Pearson hypothesis testing, IQR/P10 exception flagging, and seasonally adjusted Q1 2026 forecasting.
4. **Deliver an Interactive Full-Stack Platform & Executive Report**: Serve live insights via FastAPI + React (`RetailPulse`) and publish a comprehensive PDF project report linked to [`https://github.com/TusharMis/HCL_Project`](https://github.com/TusharMis/HCL_Project).

## Core KPI Definitions

| KPI | Formula | Purpose |
|---|---|---|
| **Total Revenue (Sales)** | `SUM(Quantity * Unit_Price)` | Top-line gross commercial volume |
| **Total Profit** | `SUM(Profit)` | Net gross margin contribution |
| **Implied Cost** | `SUM(Sales - Profit)` | Direct COGS & fulfillment cost proxy |
| **Profit Margin %** | `SUM(Profit) / SUM(Sales) * 100` | Unit profitability efficiency |
| **Average Order Value (AOV)** | `SUM(Sales) / COUNT(Order_ID)` | Mean ticket size per transaction |
| **MoM Growth %** | `(Sales_t - Sales_{t-1}) / Sales_{t-1} * 100` | Month-over-month revenue momentum |
| **Pareto Cumulative Share** | `RunningSum(Sales DESC) / Total Sales` | ABC SKU concentration classification |
| **IQR Outlier Fence** | `Q3 + 1.5 * (Q3 - Q1)` | Statistical high-value transaction threshold |
