"""Step 2: Commercial analytics, statistical modeling, K-Means segmentation, and outlier detection.

Reads normalized Star Schema CSVs from `data/processed/` and writes rich analytical
outputs to `outputs/` and execution metrics to `logs/analytics_modeling_log.txt`.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.cluster import KMeans
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, silhouette_score
from sklearn.preprocessing import StandardScaler

ROOT_DIR = Path(__file__).resolve().parents[1]
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
OUTPUTS_DIR = ROOT_DIR / "outputs"
LOGS_DIR = ROOT_DIR / "logs"


def run_analytics() -> dict:
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    LOGS_DIR.mkdir(parents=True, exist_ok=True)

    fact = pd.read_csv(PROCESSED_DIR / "fact_orders.csv")
    dim_date = pd.read_csv(PROCESSED_DIR / "dim_date.csv")

    df = fact.merge(
        dim_date[["date_key", "quarter", "month_num", "month_name", "month_period", "week_of_year", "day_of_week", "is_weekend"]],
        on="date_key",
        how="left",
    )

    # 1. Monthly Performance + MoM growth + 3-month rolling + Linear Trend Forecast (Q1 2026)
    monthly = (
        df.groupby(["month_num", "month_period", "month_name", "quarter"], as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            cost=("cost", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values("month_num")
        .reset_index(drop=True)
    )
    monthly["margin_pct"] = (monthly["profit"] / monthly["sales"] * 100).round(2)
    monthly["mom_sales_growth_pct"] = (monthly["sales"].pct_change() * 100).round(2)
    monthly["mom_profit_growth_pct"] = (monthly["profit"].pct_change() * 100).round(2)
    monthly["rolling_3m_sales"] = monthly["sales"].rolling(3, min_periods=1).mean().round(2)
    monthly["cumulative_sales"] = monthly["sales"].cumsum().round(2)
    monthly["cumulative_profit"] = monthly["profit"].cumsum().round(2)

    # Linear regression trend on monthly sales (t = 1..12)
    X_m = monthly["month_num"].values.reshape(-1, 1)
    y_m = monthly["sales"].values
    reg = LinearRegression().fit(X_m, y_m)
    monthly["trend_sales"] = reg.predict(X_m).round(2)
    trend_r2 = float(r2_score(y_m, monthly["trend_sales"]))
    trend_mae = float(mean_absolute_error(y_m, monthly["trend_sales"]))
    trend_slope = float(reg.coef_[0])

    # Quarterly Performance
    quarterly = (
        df.groupby("quarter", as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values("quarter")
        .reset_index(drop=True)
    )
    quarterly["margin_pct"] = (quarterly["profit"] / quarterly["sales"] * 100).round(2)
    quarterly["sales_share_pct"] = (quarterly["sales"] / quarterly["sales"].sum() * 100).round(2)
    quarterly["profit_share_pct"] = (quarterly["profit"] / quarterly["profit"].sum() * 100).round(2)

    # 2. Product Performance & Pareto (ABC) Classification
    prod = (
        df.groupby(["category", "product"], as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            avg_unit_price=("unit_price", "mean"),
            sales=("sales", "sum"),
            cost=("cost", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values("sales", ascending=False)
        .reset_index(drop=True)
    )
    prod["margin_pct"] = (prod["profit"] / prod["sales"] * 100).round(2)
    prod["sales_share_pct"] = (prod["sales"] / prod["sales"].sum() * 100).round(2)
    prod["profit_share_pct"] = (prod["profit"] / prod["profit"].sum() * 100).round(2)
    prod["cum_sales_share_pct"] = prod["sales_share_pct"].cumsum().round(2)
    prod["abc_class"] = np.where(
        prod["cum_sales_share_pct"] <= 80.0,
        "A (Core 80%)",
        np.where(prod["cum_sales_share_pct"] <= 95.0, "B (Growth 15%)", "C (Long-Tail 5%)"),
    )
    prod["avg_unit_price"] = prod["avg_unit_price"].round(2)
    prod["avg_order_value"] = prod["avg_order_value"].round(2)

    # 3. Region x Category Matrix
    reg_cat = (
        df.groupby(["region", "category"], as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values(["region", "sales"], ascending=[True, False])
        .reset_index(drop=True)
    )
    reg_cat["margin_pct"] = (reg_cat["profit"] / reg_cat["sales"] * 100).round(2)
    reg_totals = df.groupby("region")["sales"].sum().to_dict()
    reg_cat["region_sales_share_pct"] = (
        reg_cat["sales"] / reg_cat["region"].map(reg_totals) * 100
    ).round(2)
    reg_cat["avg_order_value"] = reg_cat["avg_order_value"].round(2)

    # 4. K-Means Order Segmentation (k=4, deterministic random_state=42)
    feat_cols = ["quantity", "unit_price", "sales", "profit_margin_pct"]
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(df[feat_cols])
    kmeans = KMeans(n_clusters=4, random_state=42, n_init=20)
    raw_labels = kmeans.fit_predict(X_scaled)
    sil_score = float(silhouette_score(X_scaled, raw_labels))

    df["cluster_raw"] = raw_labels
    # Map cluster IDs deterministically by mean sales & margin so names are meaningful
    cluster_stats = (
        df.groupby("cluster_raw")
        .agg(
            mean_sales=("sales", "mean"),
            mean_qty=("quantity", "mean"),
            mean_margin=("profit_margin_pct", "mean"),
            count=("order_id", "count"),
        )
        .sort_values("mean_sales", ascending=False)
    )

    ordered_ids = list(cluster_stats.index)
    # Assign human-readable segment labels based on ordered mean_sales & properties
    remaining = ordered_ids[1:]
    # Highest mean_sales is Enterprise High-Ticket
    name_map = {ordered_ids[0]: "Enterprise Electronics"}
    # Among remaining 3, split by mean_margin and mean_qty
    rem_df = cluster_stats.loc[remaining]
    # Highest margin among remaining -> High-Margin Mid-Market; highest qty -> High-Volume Essentials; lowest margin -> Value Bulk Orders
    high_margin_id = rem_df["mean_margin"].idxmax()
    name_map[high_margin_id] = "High-Margin Mid-Ticket"
    left_ids = [i for i in remaining if i != high_margin_id]
    left_df = cluster_stats.loc[left_ids].sort_values("mean_sales", ascending=False)
    name_map[left_df.index[0]] = "Core Mid-Market"
    name_map[left_df.index[1]] = "High-Frequency Retail"

    df["segment_name"] = df["cluster_raw"].map(name_map)
    df = df.drop(columns=["cluster_raw"])

    segments = (
        df.groupby("segment_name", as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            total_sales=("sales", "sum"),
            total_profit=("profit", "sum"),
            avg_sales=("sales", "mean"),
            avg_unit_price=("unit_price", "mean"),
            avg_quantity=("quantity", "mean"),
            avg_margin_pct=("profit_margin_pct", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .reset_index(drop=True)
    )
    segments["sales_share_pct"] = (segments["total_sales"] / segments["total_sales"].sum() * 100).round(2)
    segments["profit_share_pct"] = (segments["total_profit"] / segments["total_profit"].sum() * 100).round(2)
    for col in ["avg_sales", "avg_unit_price", "avg_quantity", "avg_margin_pct"]:
        segments[col] = segments[col].round(2)

    # 5. Outlier & Margin-Risk Alert Rules
    q1_sales, q3_sales = df["sales"].quantile([0.25, 0.75])
    iqr_sales = q3_sales - q1_sales
    sales_upper_fence = float(q3_sales + 1.5 * iqr_sales)
    margin_p10 = float(df["profit_margin_pct"].quantile(0.10))

    df["is_high_value_outlier"] = (df["sales"] > sales_upper_fence).astype(int)
    df["is_low_margin_alert"] = (df["profit_margin_pct"] <= margin_p10).astype(int)
    df["is_mega_bulk_order"] = ((df["quantity"] >= 6) & (df["sales"] >= 200000)).astype(int)

    def build_alert_reason(row: pd.Series) -> str:
        reasons = []
        if row["is_high_value_outlier"]:
            reasons.append("High-Value IQR Outlier")
        if row["is_low_margin_alert"]:
            reasons.append("Bottom-Decile Margin Compression")
        if row["is_mega_bulk_order"]:
            reasons.append("Enterprise Bulk Order")
        return " | ".join(reasons) if reasons else "Normal"

    df["alert_flag"] = df.apply(build_alert_reason, axis=1)
    df["alert_severity"] = np.where(
        (df["is_high_value_outlier"] == 1) & (df["is_low_margin_alert"] == 1),
        "Critical",
        np.where(
            df["is_high_value_outlier"] == 1,
            "High",
            np.where(df["is_low_margin_alert"] == 1, "Medium", "Normal"),
        ),
    )

    alerts_df = df[df["alert_flag"] != "Normal"].sort_values(["sales"], ascending=False).reset_index(drop=True)

    # 6. Statistical Hypothesis Tests
    # ANOVA of Profit Margin across Regions
    region_groups = [g["profit_margin_pct"].values for _, g in df.groupby("region")]
    f_reg_margin, p_reg_margin = stats.f_oneway(*region_groups)
    # ANOVA of Sales across Categories
    cat_groups = [g["sales"].values for _, g in df.groupby("category")]
    f_cat_sales, p_cat_sales = stats.f_oneway(*cat_groups)
    # ANOVA of Margin across Categories
    cat_margin_groups = [g["profit_margin_pct"].values for _, g in df.groupby("category")]
    f_cat_margin, p_cat_margin = stats.f_oneway(*cat_margin_groups)
    # Pearson correlations
    r_sales_profit, p_sales_profit = stats.pearsonr(df["sales"], df["profit"])
    r_price_margin, p_price_margin = stats.pearsonr(df["unit_price"], df["profit_margin_pct"])
    r_qty_margin, p_qty_margin = stats.pearsonr(df["quantity"], df["profit_margin_pct"])

    # Forecast Q1 2026 based on linear trend + seasonal index from 2025
    avg_monthly_sales = float(monthly["sales"].mean())
    monthly["seasonal_index"] = (monthly["sales"] / avg_monthly_sales).round(4)
    q1_2026_forecast = []
    for m_offset, m_label, idx_row in [(13, "2026-01 (Est.)", 0), (14, "2026-02 (Est.)", 1), (15, "2026-03 (Est.)", 2)]:
        base_trend = float(reg.predict([[m_offset]])[0])
        seasonal_adj = base_trend * float(monthly.loc[idx_row, "seasonal_index"])
        q1_2026_forecast.append({
            "month": m_label,
            "trend_baseline_sales": round(base_trend, 2),
            "seasonally_adjusted_sales": round(seasonal_adj, 2),
        })

    stats_summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "iqr_sales_upper_fence": round(sales_upper_fence, 2),
        "margin_p10_threshold": round(margin_p10, 2),
        "high_value_outlier_count": int(df["is_high_value_outlier"].sum()),
        "low_margin_alert_count": int(df["is_low_margin_alert"].sum()),
        "total_alert_orders": int(len(alerts_df)),
        "kmeans_clusters": 4,
        "kmeans_silhouette_score": round(sil_score, 4),
        "monthly_trend_slope_inr": round(trend_slope, 2),
        "monthly_trend_r2": round(trend_r2, 4),
        "monthly_trend_mae": round(trend_mae, 2),
        "anova_region_margin": {"f_stat": round(float(f_reg_margin), 4), "p_value": round(float(p_reg_margin), 6)},
        "anova_category_sales": {"f_stat": round(float(f_cat_sales), 4), "p_value": float(p_cat_sales)},
        "anova_category_margin": {"f_stat": round(float(f_cat_margin), 4), "p_value": round(float(p_cat_margin), 6)},
        "corr_sales_profit": {"r": round(float(r_sales_profit), 4), "p_value": float(p_sales_profit)},
        "corr_price_margin": {"r": round(float(r_price_margin), 4), "p_value": round(float(p_price_margin), 6)},
        "corr_qty_margin": {"r": round(float(r_qty_margin), 4), "p_value": round(float(p_qty_margin), 6)},
        "q1_2026_forecast": q1_2026_forecast,
    }

    # Export CSVs & JSON
    df.to_csv(OUTPUTS_DIR / "enriched_orders.csv", index=False)
    monthly.to_csv(OUTPUTS_DIR / "monthly_performance.csv", index=False)
    quarterly.to_csv(OUTPUTS_DIR / "quarterly_performance.csv", index=False)
    prod.to_csv(OUTPUTS_DIR / "product_performance.csv", index=False)
    reg_cat.to_csv(OUTPUTS_DIR / "region_category_summary.csv", index=False)
    segments.to_csv(OUTPUTS_DIR / "order_segments.csv", index=False)
    alerts_df.to_csv(OUTPUTS_DIR / "outlier_and_margin_alerts.csv", index=False)

    with open(OUTPUTS_DIR / "statistical_tests.json", "w", encoding="utf-8") as f:
        json.dump(stats_summary, f, indent=2)

    log_lines = [
        "=" * 72,
        "RETAILPULSE ANALYTICS & MODELING LOG",
        f"Run Timestamp (UTC): {stats_summary['generated_at_utc']}",
        "=" * 72,
        f"K-Means Segmentation : k={stats_summary['kmeans_clusters']}, Silhouette={stats_summary['kmeans_silhouette_score']}",
        f"Sales IQR Upper Fence: INR {stats_summary['iqr_sales_upper_fence']:,.2f} ({stats_summary['high_value_outlier_count']} outlier orders)",
        f"Margin P10 Threshold : {stats_summary['margin_p10_threshold']:.2f}% ({stats_summary['low_margin_alert_count']} compressed-margin orders)",
        f"Total Alert Orders   : {stats_summary['total_alert_orders']}",
        f"Pearson r(Sales, Profit) : {stats_summary['corr_sales_profit']['r']} (p={stats_summary['corr_sales_profit']['p_value']:.2e})",
        f"ANOVA Region Margin  : F={stats_summary['anova_region_margin']['f_stat']}, p={stats_summary['anova_region_margin']['p_value']}",
        f"ANOVA Category Sales : F={stats_summary['anova_category_sales']['f_stat']}, p={stats_summary['anova_category_sales']['p_value']:.2e}",
        f"ANOVA Category Margin: F={stats_summary['anova_category_margin']['f_stat']}, p={stats_summary['anova_category_margin']['p_value']}",
        f"Monthly Trend Slope  : INR {stats_summary['monthly_trend_slope_inr']:,.2f}/month",
    ]
    (LOGS_DIR / "analytics_modeling_log.txt").write_text("\n".join(log_lines), encoding="utf-8")

    return stats_summary


if __name__ == "__main__":
    summary = run_analytics()
    print(json.dumps(summary, indent=2))
