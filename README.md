# RetailPulse — FY 2025 Retail Sales, Margin & Regional Intelligence

An end-to-end commercial analytics, Star Schema data warehouse, machine-learning segmentation, and interactive FastAPI + React dashboard project built on a 600-order FY 2025 retail transaction dataset (`2025-01-01` to `2025-12-31`).

* **GitHub Repository**: [https://github.com/TusharMis/HCL_Project](https://github.com/TusharMis/HCL_Project)
* **PDF Project Report**: [`submission/Retail_Sales_Analytics_Project_Report.pdf`](submission/Retail_Sales_Analytics_Project_Report.pdf)

## Highlights (FY 2025 Dataset)

| Metric | Observed Value |
|---|---|
| Total Orders | **600** (`ORD-0001` – `ORD-0600`, 0 missing, 0 duplicates) |
| Total Units Sold | **2,521** across 4 Regions, 4 Categories, 16 Products |
| Gross Revenue (Sales) | **₹51,602,029.00** (₹5.16 Cr) |
| Net Profit | **₹10,505,825.53** (**20.36%** overall margin) |
| Average / Median Order Value | **₹86,003.38** / **₹33,407.00** |
| Top Category | **Electronics** — 73.28% of revenue (₹37.82M), 20.50% margin |
| Top Region (Revenue / Margin) | **West** (₹14.64M, 20.68% margin) / **East** (**21.31%** margin) |
| Peak Month / Quarter | **March 2025** (₹6.13M) / **Q1 2025** (₹15.74M, 21.46% margin) |
| K-Means Segmentation (`k = 4`) | Silhouette `0.3101` — Enterprise Electronics drives 56.10% of revenue |

## Repository Layout

```text
├── data/
│   ├── raw/retail_sales_raw.csv             # Source 600-order FY 2025 dataset
│   └── processed/                           # Star Schema CSVs (fact_orders, dim_date, dim_region, dim_product)
├── src/
│   ├── 01_etl_and_star_schema.py            # Data quality gates + Star Schema export
│   ├── 02_analytics_and_modeling.py         # Pareto ABC, K-Means, ANOVA, outliers & Q1 2026 forecast
│   ├── 03_generate_charts.py                # 6 high-DPI publication charts -> outputs/charts/
│   └── 04_build_pdf_report.py               # Generates PDF project report with GitHub link
├── sql/
│   ├── 01_ddl_star_schema.sql               # Star Schema DDL & analytical indexes
│   ├── 02_load_and_reconciliation.sql       # Control total & integrity checks C1–C5
│   └── 03_analytical_views_and_kpis.sql     # Window-function views (MoM, Pareto, Region×Category)
├── powerbi/POWERBI_BUILD_GUIDE.md           # Star schema model, DAX measures & 3-page guide
├── docs/                                    # Problem statement, ER diagram, DQ report, insights
├── backend/                                 # FastAPI analytics API
├── frontend/                                # React + Vite + Tailwind + Recharts UI
├── outputs/                                 # Enriched CSVs, statistical_tests.json, 300-DPI charts
└── submission/
    └── Retail_Sales_Analytics_Project_Report.pdf
```

## Quick Start

```powershell
# 1. Activate environment & run Python ETL + Analytics + Charts + PDF Report
.\.venv\Scripts\Activate.ps1
python src/01_etl_and_star_schema.py
python src/02_analytics_and_modeling.py
python src/03_generate_charts.py
python src/04_build_pdf_report.py

# 2. Start FastAPI backend
python -m uvicorn backend.main:app --reload --port 8000

# 3. In a second terminal, start React frontend
cd frontend
npm run dev
```
