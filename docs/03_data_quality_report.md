# 03 — Data Quality & Reconciliation Report

## Audit Summary

* **Source Dataset**: `data/raw/retail_sales_raw.csv`
* **Period Covered**: `2025-01-01` to `2025-12-31` (319 active order days across FY 2025)
* **Record Retention**: **600 / 600 rows (100.0%)** passed every quality gate with **0 drops** and **0 imputations required**.

## Verification Matrix

| Check ID | Validation Rule | Result | Observed Value |
|---|---|---|---|
| `DQ-01` | Schema Completeness | **PASS** | 9 / 9 required columns present |
| `DQ-02` | Null & Missing Value Scan | **PASS** | 0 missing cells across 5,400 cells |
| `DQ-03` | Primary Key Uniqueness | **PASS** | 600 distinct `Order_ID` (`ORD-0001`–`ORD-0600`) |
| `DQ-04` | Arithmetic Formula (`Sales = Quantity × Unit_Price`) | **PASS** | 600 / 600 exact matches (0 discrepancies) |
| `DQ-05` | Domain & Positivity Bounds | **PASS** | `Quantity` ∈ [1, 7], `Unit_Price` ∈ [₹323, ₹89,824], `Profit` > 0 |
| `DQ-06` | Star Schema Referential Integrity | **PASS** | 0 orphan keys across `dim_date`, `dim_region`, `dim_product` |

## Control Totals Reconciliation

| Metric | Value |
|---|---|
| Total Orders | 600 |
| Total Units Sold | 2,521 |
| Total Gross Revenue (Sales) | ₹51,602,029.00 |
| Total Implied Cost | ₹41,096,203.47 |
| Total Net Profit | ₹10,505,825.53 |
| Overall Profit Margin | 20.36% |
| Average Order Value (AOV) | ₹86,003.38 |
| Median Order Value | ₹33,407.00 |
