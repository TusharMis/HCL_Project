"""Step 3: Generate 6 high-DPI publication charts for the PDF report and docs."""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.ticker as mtick
import numpy as np
import pandas as pd
import seaborn as sns

ROOT_DIR = Path(__file__).resolve().parents[1]
OUTPUTS_DIR = ROOT_DIR / "outputs"
CHARTS_DIR = OUTPUTS_DIR / "charts"

plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "axes.edgecolor": "#CBD5E1",
        "axes.linewidth": 0.8,
        "axes.grid": True,
        "grid.color": "#E2E8F0",
        "grid.linestyle": "--",
        "grid.alpha": 0.7,
        "figure.facecolor": "white",
        "axes.facecolor": "white",
    }
)


def fmt_millions(x, _pos=None):
    return f"₹{x / 1e6:.1f}M"


def generate_all_charts() -> list[Path]:
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(OUTPUTS_DIR / "enriched_orders.csv")
    monthly = pd.read_csv(OUTPUTS_DIR / "monthly_performance.csv")
    quarterly = pd.read_csv(OUTPUTS_DIR / "quarterly_performance.csv")
    prod = pd.read_csv(OUTPUTS_DIR / "product_performance.csv")
    reg_cat = pd.read_csv(OUTPUTS_DIR / "region_category_summary.csv")
    segments = pd.read_csv(OUTPUTS_DIR / "order_segments.csv")
    stats = json.loads((OUTPUTS_DIR / "statistical_tests.json").read_text(encoding="utf-8"))

    saved: list[Path] = []

    # ------------------------------------------------------------------
    # Chart 1: Monthly Sales, Profit & Margin % Trend
    # ------------------------------------------------------------------
    fig, ax1 = plt.subplots(figsize=(10.5, 4.6), dpi=300)
    x = np.arange(len(monthly))
    w = 0.38
    b1 = ax1.bar(x - w / 2, monthly["sales"], width=w, color="#2563EB", label="Gross Sales (INR)", zorder=3)
    b2 = ax1.bar(x + w / 2, monthly["profit"], width=w, color="#10B981", label="Net Profit (INR)", zorder=3)
    ax1.plot(x, monthly["rolling_3m_sales"], color="#1E293B", linestyle="--", linewidth=1.6, marker="s", markersize=4, label="3-Month Rolling Avg Sales", zorder=4)

    ax1.set_xticks(x)
    ax1.set_xticklabels(monthly["month_name"], fontsize=9.5)
    ax1.yaxis.set_major_formatter(mtick.FuncFormatter(fmt_millions))
    ax1.set_ylabel("Amount (INR Millions)", fontsize=10, fontweight="bold", color="#1E293B")
    ax1.set_ylim(0, monthly["sales"].max() * 1.18)

    ax2 = ax1.twinx()
    ax2.grid(False)
    ax2.plot(x, monthly["margin_pct"], color="#F59E0B", linewidth=2.4, marker="o", markersize=5.5, label="Profit Margin (%)", zorder=5)
    ax2.set_ylabel("Profit Margin (%)", fontsize=10, fontweight="bold", color="#B45309")
    ax2.set_ylim(10, 27)
    for xi, mp in zip(x, monthly["margin_pct"]):
        ax2.annotate(f"{mp:.1f}%", (xi, mp), textcoords="offset points", xytext=(0, 7), ha="center", fontsize=7.5, color="#92400E", fontweight="bold")

    ax1.set_title("FY 2025 Monthly Revenue, Net Profit & Margin % Trajectory (March Peak ₹6.13M)", fontsize=12, fontweight="bold", pad=12, color="#0F172A")
    lines1, labels1 = ax1.get_legend_handles_labels()
    lines2, labels2 = ax2.get_legend_handles_labels()
    ax1.legend(lines1 + lines2, labels1 + labels2, loc="upper right", ncol=2, fontsize=8.5, frameon=True, facecolor="white")
    fig.tight_layout()
    p1 = CHARTS_DIR / "01_monthly_sales_profit_trend.png"
    fig.savefig(p1, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p1)

    # ------------------------------------------------------------------
    # Chart 2: Category Contribution & 16-Product ABC Pareto
    # ------------------------------------------------------------------
    fig, (ax_l, ax_r) = plt.subplots(1, 2, figsize=(11.5, 4.6), dpi=300, gridspec_kw={"width_ratios": [1, 1.55]})

    cat_df = df.groupby("category", as_index=False).agg(sales=("sales", "sum"), profit=("profit", "sum")).sort_values("sales", ascending=True)
    cat_df["margin_pct"] = cat_df["profit"] / cat_df["sales"] * 100
    y_c = np.arange(len(cat_df))
    ax_l.barh(y_c, cat_df["sales"], color=["#64748B", "#8B5CF6", "#10B981", "#2563EB"], height=0.55, zorder=3)
    ax_l.set_yticks(y_c)
    ax_l.set_yticklabels(cat_df["category"], fontsize=9.5, fontweight="bold")
    ax_l.xaxis.set_major_formatter(mtick.FuncFormatter(fmt_millions))
    ax_l.set_xlim(0, cat_df["sales"].max() * 1.28)
    ax_l.set_title("Category Revenue & Margin %", fontsize=11, fontweight="bold", color="#0F172A")
    for yi, row in zip(y_c, cat_df.itertuples()):
        share = row.sales / cat_df["sales"].sum() * 100
        ax_l.text(row.sales + 6e5, yi, f"₹{row.sales/1e6:.2f}M ({share:.1f}%)\nMargin {row.margin_pct:.1f}%", va="center", fontsize=8, color="#1E293B")

    # Right: 16-SKU Pareto
    px = np.arange(len(prod))
    colors_abc = ["#2563EB" if c.startswith("A") else ("#10B981" if c.startswith("B") else "#94A3B8") for c in prod["abc_class"]]
    ax_r.bar(px, prod["sales"], color=colors_abc, zorder=3)
    ax_r.set_xticks(px)
    ax_r.set_xticklabels(prod["product"], rotation=38, ha="right", fontsize=8)
    ax_r.yaxis.set_major_formatter(mtick.FuncFormatter(fmt_millions))
    ax_r.set_title("16-SKU ABC Pareto Curve (Top 4 = 73.3% Sales)", fontsize=11, fontweight="bold", color="#0F172A")
    ax_r2 = ax_r.twinx()
    ax_r2.grid(False)
    ax_r2.plot(px, prod["cum_sales_share_pct"], color="#EA580C", marker="o", markersize=4, linewidth=2, label="Cumulative %")
    ax_r2.axhline(80, color="#DC2626", linestyle=":", linewidth=1.2)
    ax_r2.text(10.5, 82, "80% Pareto Threshold", fontsize=7.5, color="#DC2626", fontweight="bold")
    ax_r2.set_ylim(0, 108)
    ax_r2.set_ylabel("Cumulative Sales Share (%)", fontsize=9, color="#EA580C")

    fig.tight_layout()
    p2 = CHARTS_DIR / "02_category_pareto_margin.png"
    fig.savefig(p2, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p2)

    # ------------------------------------------------------------------
    # Chart 3: Region x Category Dual Heatmap (Revenue & Margin %)
    # ------------------------------------------------------------------
    piv_sales = reg_cat.pivot(index="region", columns="category", values="sales") / 1e6
    piv_margin = reg_cat.pivot(index="region", columns="category", values="margin_pct")
    order_reg = ["West", "North", "South", "East"]
    order_cat = ["Electronics", "Furniture", "Clothing", "Accessories"]
    piv_sales = piv_sales.loc[order_reg, order_cat]
    piv_margin = piv_margin.loc[order_reg, order_cat]

    fig, (ax_h1, ax_h2) = plt.subplots(1, 2, figsize=(11.2, 4.2), dpi=300)
    sns.heatmap(piv_sales, annot=True, fmt=".2f", cmap="Blues", linewidths=0.8, ax=ax_h1, cbar_kws={"label": "Sales (INR Millions)"})
    ax_h1.set_title("Region × Category Revenue (INR Millions)", fontsize=11, fontweight="bold", color="#0F172A")
    ax_h1.set_xlabel("")
    ax_h1.set_ylabel("Region", fontsize=9.5, fontweight="bold")

    sns.heatmap(piv_margin, annot=True, fmt=".2f", cmap="RdYlGn", center=20.0, linewidths=0.8, ax=ax_h2, cbar_kws={"label": "Profit Margin (%)"})
    ax_h2.set_title("Region × Category Profit Margin (%)", fontsize=11, fontweight="bold", color="#0F172A")
    ax_h2.set_xlabel("")
    ax_h2.set_ylabel("")

    fig.tight_layout()
    p3 = CHARTS_DIR / "03_region_category_heatmap.png"
    fig.savefig(p3, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p3)

    # ------------------------------------------------------------------
    # Chart 4: Product Portfolio Quadrant (Sales vs Margin %, Bubble = Orders)
    # ------------------------------------------------------------------
    fig, ax = plt.subplots(figsize=(10.2, 4.8), dpi=300)
    cat_palette = {"Electronics": "#2563EB", "Furniture": "#10B981", "Clothing": "#F59E0B", "Accessories": "#8B5CF6"}
    for cat, grp in prod.groupby("category"):
        ax.scatter(
            grp["sales"] / 1e6,
            grp["margin_pct"],
            s=grp["orders"] * 12,
            color=cat_palette[cat],
            alpha=0.82,
            edgecolors="#0F172A",
            linewidth=0.9,
            label=cat,
            zorder=4,
        )
    label_offsets = {
        "Monitor": (0, 8),
        "Laptop": (0, 8),
        "Tablet": (0, 8),
        "Smartphone": (0, 8),
        "Office Chair": (12, 8),
        "Desk": (14, -3),
        "Sofa": (-10, 8),
        "Bookshelf": (0, 8),
        "Jacket": (18, 6),
        "Sneakers": (-22, -4),
        "Jeans": (18, -4),
        "T-Shirt": (18, 2),
        "Mouse": (18, -7),
        "Headphones": (22, 2),
        "Keyboard": (22, -4),
        "Backpack": (22, -8),
    }
    for row in prod.itertuples():
        ox, oy = label_offsets.get(row.product, (0, 7))
        ax.annotate(row.product, (row.sales / 1e6, row.margin_pct), textcoords="offset points", xytext=(ox, oy), ha="center", fontsize=7.8, color="#1E293B")

    ax.axvline(prod["sales"].mean() / 1e6, color="#94A3B8", linestyle="--", linewidth=1)
    ax.axhline(20.36, color="#94A3B8", linestyle="--", linewidth=1)
    ax.text(prod["sales"].mean() / 1e6 + 0.15, 22.35, "Portfolio Avg Margin (20.36%)", fontsize=8, color="#475569")
    ax.set_xlabel("Total Product Revenue (INR Millions)", fontsize=10, fontweight="bold")
    ax.set_ylabel("Net Profit Margin (%)", fontsize=10, fontweight="bold")
    ax.set_ylim(15.8, 22.8)
    ax.set_title("Product Portfolio Matrix: Revenue Scale vs. Margin % (Bubble Size = Order Count)", fontsize=11.5, fontweight="bold", color="#0F172A")
    ax.legend(title="Category", loc="lower right", frameon=True, facecolor="white", fontsize=8.5)
    fig.tight_layout()
    p4 = CHARTS_DIR / "04_product_portfolio_matrix.png"
    fig.savefig(p4, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p4)

    # ------------------------------------------------------------------
    # Chart 5: K-Means Order Segmentation & Sales vs Profit Regression
    # ------------------------------------------------------------------
    fig, (ax_s1, ax_s2) = plt.subplots(1, 2, figsize=(11.2, 4.5), dpi=300)
    seg_palette = {
        "Enterprise Electronics": "#2563EB",
        "High-Margin Mid-Ticket": "#10B981",
        "Core Mid-Market": "#F59E0B",
        "High-Frequency Retail": "#8B5CF6",
    }
    for seg_name, grp in df.groupby("segment_name"):
        ax_s1.scatter(grp["sales"] / 1e3, grp["profit"] / 1e3, s=26, alpha=0.72, color=seg_palette.get(seg_name, "#64748B"), label=seg_name, zorder=3)
    # Regression line
    z = np.polyfit(df["sales"] / 1e3, df["profit"] / 1e3, 1)
    xs = np.linspace(0, df["sales"].max() / 1e3, 100)
    ax_s1.plot(xs, np.polyval(z, xs), color="#0F172A", linestyle="--", linewidth=1.4, label=f"Linear Fit (r={stats['corr_sales_profit']['r']})")
    ax_s1.set_xlabel("Order Revenue (INR Thousands)", fontsize=9.5, fontweight="bold")
    ax_s1.set_ylabel("Order Profit (INR Thousands)", fontsize=9.5, fontweight="bold")
    ax_s1.set_title("K-Means Order Clusters (k=4, 600 Orders)", fontsize=11, fontweight="bold")
    ax_s1.legend(fontsize=7.8, loc="upper left", frameon=True, facecolor="white")

    # Right: Segment share stacked comparison
    seg_sorted = segments.sort_values("total_sales", ascending=True)
    ys = np.arange(len(seg_sorted))
    ax_s2.barh(ys - 0.18, seg_sorted["sales_share_pct"], height=0.34, color="#2563EB", label="Revenue Share %", zorder=3)
    ax_s2.barh(ys + 0.18, seg_sorted["profit_share_pct"], height=0.34, color="#10B981", label="Profit Share %", zorder=3)
    ax_s2.set_yticks(ys)
    ax_s2.set_yticklabels(seg_sorted["segment_name"], fontsize=8.8, fontweight="bold")
    ax_s2.set_xlabel("Share of FY 2025 Total (%)", fontsize=9.5, fontweight="bold")
    ax_s2.set_xlim(0, 68)
    ax_s2.set_title("Segment Revenue vs. Profit Share & Avg Margin", fontsize=11, fontweight="bold")
    for yi, row in zip(ys, seg_sorted.itertuples()):
        ax_s2.text(max(row.sales_share_pct, row.profit_share_pct) + 1.0, yi, f"n={row.orders} | Margin {row.avg_margin_pct:.1f}%", va="center", fontsize=8, color="#1E293B")
    ax_s2.legend(loc="lower right", fontsize=8.5, frameon=True, facecolor="white")

    fig.tight_layout()
    p5 = CHARTS_DIR / "05_order_segmentation_clusters.png"
    fig.savefig(p5, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p5)

    # ------------------------------------------------------------------
    # Chart 6: Quarterly Performance + Q1 2026 Forecast & Margin Alerts
    # ------------------------------------------------------------------
    fig, (ax_q, ax_m) = plt.subplots(1, 2, figsize=(11.2, 4.4), dpi=300)

    q_labels = list(quarterly["quarter"]) + ["Q1-26 (Fcst)"]
    fcst_total = sum(item["seasonally_adjusted_sales"] for item in stats["q1_2026_forecast"])
    q_sales = list(quarterly["sales"] / 1e6) + [fcst_total / 1e6]
    q_colors = ["#2563EB", "#2563EB", "#2563EB", "#2563EB", "#0EA5E9"]
    qx = np.arange(len(q_labels))
    bars = ax_q.bar(qx, q_sales, color=q_colors, width=0.52, zorder=3)
    bars[-1].set_hatch("//")
    bars[-1].set_edgecolor("#0369A1")
    ax_q.set_xticks(qx)
    ax_q.set_xticklabels(q_labels, fontsize=9, fontweight="bold")
    ax_q.set_ylabel("Revenue (INR Millions)", fontsize=9.5, fontweight="bold")
    ax_q.set_ylim(0, max(q_sales) * 1.18)
    ax_q.set_title("Quarterly Revenue & Seasonally Adjusted Q1 2026 Forecast", fontsize=10.5, fontweight="bold")
    for xi, val in zip(qx, q_sales):
        ax_q.text(xi, val + 0.3, f"₹{val:.2f}M", ha="center", fontsize=8.5, fontweight="bold", color="#0F172A")

    # Right: Profit Margin Distribution with P10 compression threshold
    ax_m.hist(df["profit_margin_pct"], bins=24, color="#3B82F6", edgecolor="white", alpha=0.85, zorder=3)
    p10 = stats["margin_p10_threshold"]
    ax_m.axvline(p10, color="#DC2626", linestyle="--", linewidth=1.8, zorder=4)
    ax_m.axvline(df["profit_margin_pct"].mean(), color="#10B981", linestyle="-", linewidth=1.8, zorder=4)
    ax_m.text(p10 + 0.3, ax_m.get_ylim()[1] * 0.86, f"P10 Alert: {p10:.2f}%\n(60 orders)", color="#DC2626", fontsize=8, fontweight="bold")
    ax_m.text(df["profit_margin_pct"].mean() + 0.3, ax_m.get_ylim()[1] * 0.72, f"Mean: {df['profit_margin_pct'].mean():.2f}%", color="#047857", fontsize=8, fontweight="bold")
    ax_m.set_xlabel("Order Profit Margin (%)", fontsize=9.5, fontweight="bold")
    ax_m.set_ylabel("Order Count", fontsize=9.5, fontweight="bold")
    ax_m.set_title("Order Margin Distribution & Bottom-Decile Risk Threshold", fontsize=10.5, fontweight="bold")

    fig.tight_layout()
    p6 = CHARTS_DIR / "06_quarterly_forecast_and_outliers.png"
    fig.savefig(p6, dpi=300, bbox_inches="tight")
    plt.close(fig)
    saved.append(p6)

    return saved


if __name__ == "__main__":
    paths = generate_all_charts()
    for p in paths:
        print("Generated:", p)
