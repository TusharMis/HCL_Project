"""Step 4: Build an executive multi-page PDF project report using embedded charts and Chrome/Edge headless."""
from __future__ import annotations

import base64
import json
import subprocess
from pathlib import Path

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parents[1]
OUTPUTS_DIR = ROOT_DIR / "outputs"
CHARTS_DIR = OUTPUTS_DIR / "charts"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
LOGS_DIR = ROOT_DIR / "logs"
SUBMISSION_DIR = ROOT_DIR / "submission"

GITHUB_URL = "https://github.com/TusharMis/HCL_Project"


def img_to_data_uri(path: Path) -> str:
    raw = path.read_bytes()
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:image/png;base64,{b64}"


def fmt_inr(val: float, decimals: int = 2) -> str:
    return f"₹{val:,.{decimals}f}"


def find_browser_exe() -> str:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for c in candidates:
        if Path(c).is_file():
            return c
    raise FileNotFoundError("Neither Microsoft Edge nor Google Chrome executable was found.")


def build_report() -> Path:
    SUBMISSION_DIR.mkdir(parents=True, exist_ok=True)

    dq = json.loads((LOGS_DIR / "data_quality_summary.json").read_text(encoding="utf-8"))
    stats = json.loads((OUTPUTS_DIR / "statistical_tests.json").read_text(encoding="utf-8"))
    monthly = pd.read_csv(OUTPUTS_DIR / "monthly_performance.csv")
    quarterly = pd.read_csv(OUTPUTS_DIR / "quarterly_performance.csv")
    prod = pd.read_csv(OUTPUTS_DIR / "product_performance.csv")
    dim_region = pd.read_csv(PROCESSED_DIR / "dim_region.csv")
    segments = pd.read_csv(OUTPUTS_DIR / "order_segments.csv")
    alerts = pd.read_csv(OUTPUTS_DIR / "outlier_and_margin_alerts.csv")
    df = pd.read_csv(OUTPUTS_DIR / "enriched_orders.csv")

    cat_summary = (
        df.groupby("category", as_index=False)
        .agg(orders=("order_id", "count"), units=("quantity", "sum"), sales=("sales", "sum"), profit=("profit", "sum"))
        .sort_values("sales", ascending=False)
    )
    cat_summary["margin_pct"] = (cat_summary["profit"] / cat_summary["sales"] * 100).round(2)
    cat_summary["share_pct"] = (cat_summary["sales"] / cat_summary["sales"].sum() * 100).round(2)

    charts = {
        "c1": img_to_data_uri(CHARTS_DIR / "01_monthly_sales_profit_trend.png"),
        "c2": img_to_data_uri(CHARTS_DIR / "02_category_pareto_margin.png"),
        "c3": img_to_data_uri(CHARTS_DIR / "03_region_category_heatmap.png"),
        "c4": img_to_data_uri(CHARTS_DIR / "04_product_portfolio_matrix.png"),
        "c5": img_to_data_uri(CHARTS_DIR / "05_order_segmentation_clusters.png"),
        "c6": img_to_data_uri(CHARTS_DIR / "06_quarterly_forecast_and_outliers.png"),
    }

    region_rows_html = "\n".join(
        f"<tr><td><strong>{r.region_name}</strong></td><td class='num'>{r.order_count}</td>"
        f"<td class='num'>{r.total_units:,}</td><td class='num'>{fmt_inr(r.total_sales, 0)}</td>"
        f"<td class='num'>{fmt_inr(r.total_profit, 2)}</td><td class='num'>{r.avg_margin_pct:.2f}%</td></tr>"
        for r in dim_region.sort_values("total_sales", ascending=False).itertuples()
    )

    cat_rows_html = "\n".join(
        f"<tr><td><strong>{c.category}</strong></td><td class='num'>{c.orders}</td>"
        f"<td class='num'>{c.units:,}</td><td class='num'>{fmt_inr(c.sales, 0)}</td>"
        f"<td class='num'>{c.share_pct:.2f}%</td><td class='num'>{fmt_inr(c.profit, 2)}</td>"
        f"<td class='num'>{c.margin_pct:.2f}%</td></tr>"
        for c in cat_summary.itertuples()
    )

    prod_rows_html = "\n".join(
        f"<tr><td><strong>{p.product}</strong></td><td>{p.category}</td><td>{p.abc_class}</td>"
        f"<td class='num'>{p.orders}</td><td class='num'>{p.units:,}</td>"
        f"<td class='num'>{fmt_inr(p.avg_unit_price, 0)}</td><td class='num'>{fmt_inr(p.sales, 0)}</td>"
        f"<td class='num'>{fmt_inr(p.profit, 2)}</td><td class='num'>{p.margin_pct:.2f}%</td>"
        f"<td class='num'>{p.cum_sales_share_pct:.2f}%</td></tr>"
        for p in prod.itertuples()
    )

    monthly_rows_html = "\n".join(
        f"<tr><td>{m.month_period} ({m.month_name})</td><td>{m.quarter}</td><td class='num'>{m.orders}</td>"
        f"<td class='num'>{m.units:,}</td><td class='num'>{fmt_inr(m.sales, 0)}</td>"
        f"<td class='num'>{fmt_inr(m.profit, 2)}</td><td class='num'>{m.margin_pct:.2f}%</td>"
        f"<td class='num'>{'—' if pd.isna(m.mom_sales_growth_pct) else f'{m.mom_sales_growth_pct:+.1f}%'}</td></tr>"
        for m in monthly.itertuples()
    )

    seg_rows_html = "\n".join(
        f"<tr><td><strong>{s.segment_name}</strong></td><td class='num'>{s.orders}</td>"
        f"<td class='num'>{fmt_inr(s.total_sales, 0)}</td><td class='num'>{s.sales_share_pct:.2f}%</td>"
        f"<td class='num'>{fmt_inr(s.total_profit, 0)}</td><td class='num'>{fmt_inr(s.avg_sales, 0)}</td>"
        f"<td class='num'>{s.avg_margin_pct:.2f}%</td></tr>"
        for s in segments.itertuples()
    )

    top_alerts_html = "\n".join(
        f"<tr><td class='nowrap'><code>{a.order_id}</code></td><td class='nowrap'>{a.order_date}</td><td>{a.region}</td>"
        f"<td>{a.product}</td><td class='num nowrap'>{fmt_inr(a.sales, 0)}</td>"
        f"<td class='num nowrap'>{a.profit_margin_pct:.2f}%</td><td>{a.alert_severity}</td><td>{a.alert_flag}</td></tr>"
        for a in alerts.head(10).itertuples()
    )

    fcst_rows_html = "\n".join(
        f"<tr><td><strong>{f['month']}</strong></td><td class='num'>{fmt_inr(f['trend_baseline_sales'], 0)}</td>"
        f"<td class='num'>{fmt_inr(f['seasonally_adjusted_sales'], 0)}</td></tr>"
        for f in stats["q1_2026_forecast"]
    )
    q1_2026_total = sum(f["seasonally_adjusted_sales"] for f in stats["q1_2026_forecast"])

    dq_rows_html = "\n".join(
        f"<tr><td><code>{c['code']}</code></td><td>{c['name']}</td><td><span class='badge-pass'>{c['status']}</span></td><td>{c['detail']}</td></tr>"
        for c in dq["checks_passed"]
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>RetailPulse FY 2025 Project Report</title>
<style>
  @page {{
    size: A4;
    margin: 13mm 14mm 14mm 14mm;
    @bottom-left {{
      content: "RetailPulse — FY 2025 Retail Sales & Profit Analytics | GitHub: github.com/TusharMis/HCL_Project";
      font-size: 7.5pt;
      color: #64748B;
      font-family: 'Segoe UI', Arial, sans-serif;
    }}
    @bottom-right {{
      content: "Page " counter(page) " of " counter(pages);
      font-size: 7.5pt;
      color: #64748B;
      font-family: 'Segoe UI', Arial, sans-serif;
    }}
  }}
  @page :first {{
    @bottom-left {{ content: none; }}
    @bottom-right {{ content: none; }}
  }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #0F172A;
    font-size: 9.5pt;
    line-height: 1.48;
    margin: 0;
    padding: 0;
  }}
  .cover {{
    min-height: 252mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: linear-gradient(160deg, #0B1220 0%, #16233B 55%, #1E3A5F 100%);
    color: #F8FAFC;
    padding: 28mm 20mm 20mm 20mm;
    border-radius: 6px;
    page-break-after: always;
  }}
  .cover-tag {{
    display: inline-block;
    background: rgba(59, 130, 246, 0.2);
    border: 1px solid rgba(96, 165, 250, 0.45);
    color: #93C5FD;
    padding: 4px 12px;
    border-radius: 20px;
    font-size: 8.5pt;
    font-weight: 600;
    letter-spacing: 0.6px;
    text-transform: uppercase;
  }}
  .cover h1 {{
    font-size: 26pt;
    line-height: 1.15;
    margin: 16px 0 10px 0;
    font-weight: 700;
    color: #FFFFFF;
  }}
  .cover-sub {{
    font-size: 11.5pt;
    color: #CBD5E1;
    max-width: 92%;
    margin-bottom: 24px;
  }}
  .github-box {{
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid #3B82F6;
    border-left: 5px solid #3B82F6;
    border-radius: 6px;
    padding: 12px 16px;
    margin: 14px 0 22px 0;
  }}
  .github-box .lbl {{
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    color: #93C5FD;
    font-weight: 700;
  }}
  .github-box a {{
    color: #FFFFFF;
    font-size: 11.5pt;
    font-weight: 700;
    text-decoration: underline;
    word-break: break-all;
  }}
  .cover-kpis {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-top: 12px;
  }}
  .cover-kpi {{
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 6px;
    padding: 10px 12px;
  }}
  .cover-kpi .k {{ font-size: 7.5pt; color: #94A3B8; text-transform: uppercase; }}
  .cover-kpi .v {{ font-size: 14pt; font-weight: 700; color: #FFFFFF; margin-top: 3px; }}
  .cover-kpi .s {{ font-size: 7.8pt; color: #CBD5E1; margin-top: 2px; }}
  .cover-footer {{
    border-top: 1px solid rgba(255, 255, 255, 0.16);
    padding-top: 12px;
    display: flex;
    justify-content: space-between;
    font-size: 8.5pt;
    color: #CBD5E1;
  }}
  h2 {{
    font-size: 13.5pt;
    color: #0F172A;
    border-bottom: 2px solid #2563EB;
    padding-bottom: 4px;
    margin: 14px 0 10px 0;
    page-break-after: avoid;
  }}
  h3 {{
    font-size: 10.5pt;
    color: #1E3A8A;
    margin: 11px 0 6px 0;
    page-break-after: avoid;
  }}
  p {{ margin: 0 0 6px 0; }}
  ul, ol {{ margin: 4px 0 8px 18px; padding: 0; }}
  li {{ margin-bottom: 3px; }}
  .kpi-strip {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin: 10px 0 14px 0;
    break-inside: avoid;
  }}
  .kpi-card {{
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-top: 3px solid #2563EB;
    border-radius: 5px;
    padding: 8px 10px;
  }}
  .kpi-card .k {{ font-size: 7.5pt; color: #64748B; font-weight: 600; text-transform: uppercase; }}
  .kpi-card .v {{ font-size: 12pt; font-weight: 700; color: #0F172A; margin-top: 2px; }}
  .kpi-card .s {{ font-size: 7.5pt; color: #475569; margin-top: 2px; }}
  table {{
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 12px 0;
    font-size: 8.2pt;
    break-inside: avoid;
  }}
  th {{
    background: #0F172A;
    color: #F8FAFC;
    text-align: left;
    padding: 5.5px 7px;
    font-weight: 600;
  }}
  th.num, td.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
  td {{
    border-bottom: 1px solid #E2E8F0;
    padding: 5px 7px;
  }}
  tr:nth-child(even) td {{ background: #F8FAFC; }}
  .fig {{
    margin: 10px 0 12px 0;
    text-align: center;
    break-inside: avoid;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    padding: 6px;
    background: #FFFFFF;
  }}
  .fig img {{
    width: 100%;
    height: auto;
    display: block;
  }}
  .fig-cap {{
    font-size: 7.8pt;
    color: #475569;
    margin-top: 5px;
    font-style: italic;
  }}
  .callout {{
    background: #EFF6FF;
    border-left: 4px solid #2563EB;
    padding: 9px 12px;
    border-radius: 4px;
    margin: 8px 0 12px 0;
    font-size: 8.8pt;
    break-inside: avoid;
  }}
  .badge-pass {{
    background: #DCFCE7;
    color: #166534;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 10px;
    font-size: 7.5pt;
  }}
  .page-break {{ page-break-before: always; }}
  .nowrap {{ white-space: nowrap; }}
  code {{
    background: #F1F5F9;
    padding: 1px 4px;
    border-radius: 3px;
    font-family: Consolas, monospace;
    font-size: 8pt;
  }}
</style>
</head>
<body>

<!-- ==================== COVER PAGE ==================== -->
<div class="cover">
  <div>
    <span class="cover-tag">Data Analytics &amp; Business Intelligence Project Report</span>
    <h1>RetailPulse: FY 2025 Retail Sales, Margin &amp; Regional Intelligence</h1>
    <p class="cover-sub">
      End-to-end commercial analytics engineering, Star Schema data warehousing, ABC Pareto concentration,
      K-Means order segmentation, statistical hypothesis testing, and full-stack FastAPI + React dashboard
      built on 600 verified FY 2025 retail order records.
    </p>

    <div class="github-box">
      <div class="lbl">Official GitHub Source Code Repository</div>
      <a href="{GITHUB_URL}">{GITHUB_URL}</a>
    </div>

    <div class="cover-kpis">
      <div class="cover-kpi">
        <div class="k">Total Revenue (FY 2025)</div>
        <div class="v">{fmt_inr(dq['total_sales'], 0)}</div>
        <div class="s">600 orders · 2,521 units sold</div>
      </div>
      <div class="cover-kpi">
        <div class="k">Total Net Profit</div>
        <div class="v">{fmt_inr(dq['total_profit'], 2)}</div>
        <div class="s">{dq['overall_margin_pct']:.2f}% portfolio margin</div>
      </div>
      <div class="cover-kpi">
        <div class="k">Avg Order Value</div>
        <div class="v">{fmt_inr(dq['avg_order_value'], 0)}</div>
        <div class="s">Median: {fmt_inr(dq['median_order_value'], 0)}</div>
      </div>
      <div class="cover-kpi">
        <div class="k">Dominant Category</div>
        <div class="v">Electronics</div>
        <div class="s">73.28% of total revenue</div>
      </div>
      <div class="cover-kpi">
        <div class="k">Top Region (Rev / Margin)</div>
        <div class="v">West / East</div>
        <div class="s">₹14.64M West · 21.31% East</div>
      </div>
      <div class="cover-kpi">
        <div class="k">ML Order Segments</div>
        <div class="v">k = 4 Clusters</div>
        <div class="s">Silhouette Score: {stats['kmeans_silhouette_score']}</div>
      </div>
    </div>
  </div>

  <div class="cover-footer">
    <span><strong>Dataset Period:</strong> 2025-01-01 to 2025-12-31 (319 active days)</span>
    <span><strong>Stack:</strong> Python · Scikit-Learn · SQL · FastAPI · React</span>
  </div>
</div>

<!-- ==================== SECTION 1: EXECUTIVE SUMMARY ==================== -->
<h2>1. Executive Summary &amp; Repository Overview</h2>
<p>
  <strong>RetailPulse</strong> transforms raw FY 2025 order-level transaction logs into an auditable Star Schema data warehouse,
  predictive/diagnostic analytics layer, and live web intelligence dashboard. Across all <strong>600 unique orders</strong>
  (<code>ORD-0001</code> through <code>ORD-0600</code>), the business generated <strong>{fmt_inr(dq['total_sales'], 2)}</strong>
  in gross sales, <strong>{fmt_inr(dq['total_cost'], 2)}</strong> in implied cost, and <strong>{fmt_inr(dq['total_profit'], 2)}</strong>
  in net profit (<strong>{dq['overall_margin_pct']:.2f}%</strong> net margin).
</p>

<div class="callout">
  <strong>Project GitHub Repository:</strong> All Python ETL &amp; ML scripts, SQL warehouse DDL/views, Power BI DAX guide,
  FastAPI backend, React frontend, and raw/processed CSV datasets are published at
  <a href="{GITHUB_URL}"><strong>{GITHUB_URL}</strong></a>.
</div>

<div class="kpi-strip">
  <div class="kpi-card">
    <div class="k">Data Retention</div>
    <div class="v">100.0%</div>
    <div class="s">600 / 600 rows validated</div>
  </div>
  <div class="kpi-card">
    <div class="k">Peak Month</div>
    <div class="v">Mar 2025</div>
    <div class="s">₹6,132,277 sales (21.18%)</div>
  </div>
  <div class="kpi-card">
    <div class="k">Core A-Class SKUs</div>
    <div class="v">4 Products</div>
    <div class="s">73.28% revenue concentration</div>
  </div>
  <div class="kpi-card">
    <div class="k">Q1 2026 Forecast</div>
    <div class="v">{fmt_inr(q1_2026_total, 0)}</div>
    <div class="s">Seasonally adjusted target</div>
  </div>
</div>

<h3>End-to-End Solution Architecture</h3>
<ul>
  <li><strong>Stage 1 — Ingestion &amp; Star Schema ETL (<code>src/01_etl_and_star_schema.py</code>):</strong> Enforces 6 automated data quality gates and exports <code>fact_orders</code>, <code>dim_date</code>, <code>dim_region</code>, <code>dim_product</code>, and <code>control_totals</code>.</li>
  <li><strong>Stage 2 — Analytics &amp; ML Modeling (<code>src/02_analytics_and_modeling.py</code>):</strong> Runs ABC Pareto classification, K-Means clustering (<code>k = 4</code>), IQR &amp; bottom-decile alert flagging, ANOVA/Pearson tests, and Q1 2026 seasonal forecasting.</li>
  <li><strong>Stage 3 — SQL Warehouse &amp; BI Layer (<code>sql/</code> &amp; <code>powerbi/</code>):</strong> Provides ANSI/Oracle-compatible DDL, reconciliation queries (C1–C5), window-function views, and Power BI DAX specifications.</li>
  <li><strong>Stage 4 — Full-Stack Web App (<code>backend/</code> &amp; <code>frontend/</code>):</strong> FastAPI REST service + React 19 / Tailwind / Recharts multi-page interactive analytics workspace.</li>
</ul>

<!-- ==================== SECTION 2: DATA QUALITY & STAR SCHEMA ==================== -->
<h2>2. Data Quality Audit &amp; Star Schema Design</h2>
<p>
  Every cell in <code>data/raw/retail_sales_raw.csv</code> (600 rows × 9 columns = 5,400 cells) passed automated schema,
  uniqueness, range, and arithmetic reconciliation checks prior to Star Schema normalization.
</p>
<table>
  <thead>
    <tr><th>Check ID</th><th>Validation Gate</th><th>Status</th><th>Audit Result</th></tr>
  </thead>
  <tbody>
    {dq_rows_html}
  </tbody>
</table>

<h3>Star Schema Tables Exported (<code>data/processed/</code>)</h3>
<table>
  <thead>
    <tr><th>Table</th><th>Type</th><th>Rows</th><th>Primary / Foreign Keys &amp; Grain</th></tr>
  </thead>
  <tbody>
    <tr><td><code>fact_orders.csv</code></td><td>Fact</td><td class="num">600</td><td>PK: <code>order_id</code> | FKs: <code>date_key</code>, <code>region_key</code>, <code>product_key</code> (1 row per order)</td></tr>
    <tr><td><code>dim_date.csv</code></td><td>Dimension</td><td class="num">319</td><td>PK: <code>date_key</code> | Calendar hierarchy (Year, Quarter, Month, Week, Weekend flag)</td></tr>
    <tr><td><code>dim_region.csv</code></td><td>Dimension</td><td class="num">4</td><td>PK: <code>region_key</code> | North, South, East, West summary attributes</td></tr>
    <tr><td><code>dim_product.csv</code></td><td>Dimension</td><td class="num">16</td><td>PK: <code>product_key</code> | 16 SKUs across 4 Categories with price bands</td></tr>
  </tbody>
</table>

<!-- ==================== SECTION 3: TEMPORAL & SEASONAL PERFORMANCE ==================== -->
<h2>3. Temporal &amp; Seasonal Revenue Performance (FY 2025)</h2>
<p>
  Monthly revenue averaged <strong>₹4.30M</strong> across FY 2025, peaking in <strong>March 2025 (₹6,132,277)</strong>
  during a strong Q1 surge (<strong>₹15,736,012</strong>, 30.5% of annual sales). Although April saw the lowest top-line
  volume (₹3,133,568), it achieved the highest monthly net margin (<strong>22.15%</strong>), whereas <strong>May (17.78%)</strong>
  and <strong>July (17.20%)</strong> experienced notable margin compression.
</p>

<div class="fig">
  <img src="{charts['c1']}" alt="Monthly Sales, Profit and Margin Trend" />
  <div class="fig-cap">Figure 1: Monthly gross sales, net profit, 3-month rolling average, and margin % across FY 2025.</div>
</div>

<table>
  <thead>
    <tr><th>Month</th><th>Qtr</th><th class="num">Orders</th><th class="num">Units</th><th class="num">Sales (INR)</th><th class="num">Profit (INR)</th><th class="num">Margin %</th><th class="num">MoM Growth</th></tr>
  </thead>
  <tbody>
    {monthly_rows_html}
  </tbody>
</table>

<!-- ==================== SECTION 4: CATEGORY & PARETO ANALYSIS ==================== -->
<div class="page-break"></div>
<h2>4. Category Economics &amp; 16-SKU ABC Pareto Concentration</h2>
<p>
  Revenue concentration is highly skewed toward big-ticket hardware: <strong>Electronics</strong> generates
  <strong>73.28%</strong> of total revenue and <strong>73.79%</strong> of profit from 213 orders, while <strong>Clothing</strong>
  accounts for 27.7% of order volume (166 orders) but only 4.70% of sales due to lower unit prices.
</p>

<table>
  <thead>
    <tr><th>Category</th><th class="num">Orders</th><th class="num">Units</th><th class="num">Sales (INR)</th><th class="num">Rev Share</th><th class="num">Profit (INR)</th><th class="num">Margin %</th></tr>
  </thead>
  <tbody>
    {cat_rows_html}
  </tbody>
</table>

<div class="fig">
  <img src="{charts['c2']}" alt="Category Contribution and SKU Pareto Curve" />
  <div class="fig-cap">Figure 2: Category revenue &amp; margin comparison (left) and 16-SKU ABC Pareto cumulative curve (right).</div>
</div>

<div class="fig">
  <img src="{charts['c4']}" alt="Product Portfolio Matrix" />
  <div class="fig-cap">Figure 3: Product Portfolio Quadrant plotting total SKU sales against net margin % (bubble size = order count).</div>
</div>

<h3>Complete 16-Product Leaderboard &amp; ABC Classification</h3>
<table>
  <thead>
    <tr><th>Product</th><th>Category</th><th>ABC Class</th><th class="num">Orders</th><th class="num">Units</th><th class="num">Avg Price</th><th class="num">Sales (INR)</th><th class="num">Profit (INR)</th><th class="num">Margin %</th><th class="num">Cum %</th></tr>
  </thead>
  <tbody>
    {prod_rows_html}
  </tbody>
</table>

<!-- ==================== SECTION 5: REGIONAL & STATISTICAL ANALYSIS ==================== -->
<div class="page-break"></div>
<h2>5. Regional × Category Matrix &amp; Statistical Hypothesis Testing</h2>
<p>
  <strong>West</strong> leads total revenue (<strong>₹14,635,325</strong>, 28.36% share) and profit (<strong>₹3,027,156.54</strong>),
  powered by West Electronics (₹11.43M at ₹215,596 AOV). Conversely, <strong>South</strong> handles the highest order volume
  (<strong>163 orders</strong>) yet records the lowest aggregate margin (<strong>18.93%</strong>), trailing <strong>East (21.31%)</strong>
  by 238 basis points.
</p>

<table>
  <thead>
    <tr><th>Region</th><th class="num">Orders</th><th class="num">Units</th><th class="num">Sales (INR)</th><th class="num">Profit (INR)</th><th class="num">Margin %</th></tr>
  </thead>
  <tbody>
    {region_rows_html}
  </tbody>
</table>

<div class="fig">
  <img src="{charts['c3']}" alt="Region x Category Heatmaps" />
  <div class="fig-cap">Figure 4: Region × Category gross sales in INR millions (left) and net margin % heatmap (right).</div>
</div>

<div class="callout">
  <strong>Statistical Insight (One-Way ANOVA &amp; Pearson Correlation):</strong>
  <ul>
    <li><strong>Regional Margin ANOVA:</strong> <code>F = {stats['anova_region_margin']['f_stat']}</code>, <code>p = {stats['anova_region_margin']['p_value']}</code> — Order-level margins do <em>not</em> differ significantly across regions. South's lower aggregate margin is caused by large-ticket low-margin Electronics orders (<code>South Electronics: 18.26%</code> vs <code>East Electronics: 21.64%</code>), not uniform regional discounting.</li>
    <li><strong>Category Margin ANOVA:</strong> <code>F = {stats['anova_category_margin']['f_stat']}</code>, <code>p = {stats['anova_category_margin']['p_value']}</code> — Statistically significant margin gap between Accessories (17.49%) and Electronics (20.50%).</li>
    <li><strong>Sales–Profit Coupling:</strong> Pearson <code>r = {stats['corr_sales_profit']['r']}</code> (<code>p = {stats['corr_sales_profit']['p_value']:.2e}</code>), confirming strong linear profit scaling with order size.</li>
  </ul>
</div>

<!-- ==================== SECTION 6: ML SEGMENTATION, FORECAST & OUTLIERS ==================== -->
<div class="page-break"></div>
<h2>6. K-Means Order Segmentation, Q1 2026 Forecast &amp; Exception Queue</h2>
<p>
  Standardized K-Means clustering (<code>k = 4</code>, Silhouette Score = <strong>{stats['kmeans_silhouette_score']}</strong>) on
  <code>Quantity</code>, <code>Unit_Price</code>, <code>Sales</code>, and <code>Profit_Margin_Pct</code> reveals four distinct commercial cohorts:
</p>

<table>
  <thead>
    <tr><th>ML Segment</th><th class="num">Orders</th><th class="num">Total Sales (INR)</th><th class="num">Sales Share</th><th class="num">Total Profit</th><th class="num">Avg Order</th><th class="num">Avg Margin</th></tr>
  </thead>
  <tbody>
    {seg_rows_html}
  </tbody>
</table>

<div class="fig">
  <img src="{charts['c5']}" alt="K-Means Clusters and Segment Shares" />
  <div class="fig-cap">Figure 5: K-Means order clusters with linear profit fit (left) and segment revenue vs. profit share (right).</div>
</div>

<div class="fig">
  <img src="{charts['c6']}" alt="Quarterly Forecast and Margin Distribution" />
  <div class="fig-cap">Figure 6: Quarterly FY 2025 revenue &amp; Q1 2026 forecast (left) and order margin distribution with P10 alert line (right).</div>
</div>

<h3>Seasonally Adjusted Q1 2026 Revenue Forecast</h3>
<table>
  <thead>
    <tr><th>Forecast Month</th><th class="num">OLS Linear Baseline (INR)</th><th class="num">Seasonally Adjusted Projection (INR)</th></tr>
  </thead>
  <tbody>
    {fcst_rows_html}
    <tr><td><strong>Q1 2026 Total Projected</strong></td><td class="num"><strong>{fmt_inr(sum(f['trend_baseline_sales'] for f in stats['q1_2026_forecast']), 0)}</strong></td><td class="num"><strong>{fmt_inr(q1_2026_total, 0)}</strong></td></tr>
  </tbody>
</table>

<!-- ==================== SECTION 7: EXCEPTION QUEUE & RECOMMENDATIONS ==================== -->
<h2>7. High-Value Outlier &amp; Margin-Compression Exception Queue</h2>
<p>
  Using Tukey's upper IQR fence (<strong>{fmt_inr(stats['iqr_sales_upper_fence'], 0)}</strong>) and the bottom-decile margin
  threshold (<strong>P10 = {stats['margin_p10_threshold']:.2f}%</strong>), the monitoring engine flagged
  <strong>{stats['total_alert_orders']} orders</strong> ({stats['high_value_outlier_count']} high-value outliers and
  {stats['low_margin_alert_count']} margin-compressed orders). Top 10 high-exposure orders are listed below:
</p>

<table>
  <thead>
    <tr><th>Order ID</th><th>Date</th><th>Region</th><th>Product</th><th class="num">Sales</th><th class="num">Margin %</th><th>Severity</th><th>Trigger Rule</th></tr>
  </thead>
  <tbody>
    {top_alerts_html}
  </tbody>
</table>

<h2>8. Strategic Recommendations &amp; Implementation Roadmap</h2>
<ol>
  <li><strong>Enforce Margin Floors on South Enterprise Electronics:</strong> South Electronics records an 18.26% aggregate margin (vs. 21.64% in East). Implementing a 15% approval floor on orders above ₹2.38L protects ~₹300K+ in annualized gross profit.</li>
  <li><strong>Bundle Low-Margin Accessories with Core Class-A Hardware:</strong> Accessories average 17.49% margin across 88 standalone orders. Cross-selling Headphones, Keyboards, and Mice alongside Laptops and Monitors increases AOV while diluting per-order fulfillment cost.</li>
  <li><strong>Scale High-Margin Mid-Ticket Cohort &amp; Office Chairs:</strong> The 154 orders in <em>High-Margin Mid-Ticket</em> deliver a 26.87% average margin, and <code>Office Chair</code> leads all 16 SKUs at 21.98% margin. Prioritize corporate ergonomic workspace campaigns in East and South.</li>
  <li><strong>Pre-Position Q1 2026 Inventory Before February Surge:</strong> Seasonally adjusted forecasting projects <strong>{fmt_inr(q1_2026_total, 0)}</strong> across Q1 2026, peaking in March (₹5.51M). Lock supplier capacity for Monitors and Laptops across West and North by mid-January.</li>
</ol>

<div class="callout">
  <strong>Interactive Dashboard &amp; Source Repository:</strong><br/>
  Explore the full codebase, Star Schema SQL scripts, FastAPI + React web app, and reproducible pipeline at:<br/>
  <a href="{GITHUB_URL}"><strong>{GITHUB_URL}</strong></a>
</div>

</body>
</html>
"""

    html_path = SUBMISSION_DIR / "_report_source.html"
    pdf_path = SUBMISSION_DIR / "Retail_Sales_Analytics_Project_Report.pdf"
    html_path.write_text(html, encoding="utf-8")

    browser_exe = find_browser_exe()
    cmd = [
        browser_exe,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_path.resolve()}",
        html_path.resolve().as_uri(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=True)
    if proc.returncode != 0 or not pdf_path.exists():
        raise RuntimeError(f"PDF generation failed: {proc.stderr}")

    # Remove intermediate HTML file so submission/ stays clean
    html_path.unlink(missing_ok=True)
    return pdf_path


if __name__ == "__main__":
    out = build_report()
    print(f"PDF generated: {out} ({out.stat().st_size:,} bytes)")
