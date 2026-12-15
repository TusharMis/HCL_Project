"""Executive overview KPI and summary series endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Query

from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["overview"])


@router.get("/overview")
def get_overview(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    region: str | None = Query(None),
    category: str | None = Query(None),
):
    df = store.filtered_orders(start_date=start_date, end_date=end_date, region=region, category=category)
    total_orders = int(len(df))
    total_units = int(df["quantity"].sum()) if total_orders else 0
    total_sales = round(float(df["sales"].sum()), 2) if total_orders else 0.0
    total_profit = round(float(df["profit"].sum()), 2) if total_orders else 0.0
    total_cost = round(float(df["cost"].sum()), 2) if total_orders else 0.0
    margin_pct = round((total_profit / total_sales * 100.0), 2) if total_sales else 0.0
    aov = round(total_sales / total_orders, 2) if total_orders else 0.0
    median_aov = round(float(df["sales"].median()), 2) if total_orders else 0.0

    # Monthly trend
    if total_orders:
        monthly = (
            df.groupby(["month_num", "month_period", "month_name", "quarter"], as_index=False)
            .agg(
                orders=("order_id", "count"),
                units=("quantity", "sum"),
                sales=("sales", "sum"),
                profit=("profit", "sum"),
            )
            .sort_values("month_num")
        )
        monthly["margin_pct"] = (monthly["profit"] / monthly["sales"] * 100).round(2)
        monthly_records = monthly.to_dict(orient="records")

        by_region = (
            df.groupby("region", as_index=False)
            .agg(orders=("order_id", "count"), units=("quantity", "sum"), sales=("sales", "sum"), profit=("profit", "sum"))
            .sort_values("sales", ascending=False)
        )
        by_region["margin_pct"] = (by_region["profit"] / by_region["sales"] * 100).round(2)
        by_region["sales_share_pct"] = (by_region["sales"] / total_sales * 100).round(2)
        region_records = by_region.to_dict(orient="records")

        by_category = (
            df.groupby("category", as_index=False)
            .agg(orders=("order_id", "count"), units=("quantity", "sum"), sales=("sales", "sum"), profit=("profit", "sum"))
            .sort_values("sales", ascending=False)
        )
        by_category["margin_pct"] = (by_category["profit"] / by_category["sales"] * 100).round(2)
        by_category["sales_share_pct"] = (by_category["sales"] / total_sales * 100).round(2)
        category_records = by_category.to_dict(orient="records")

        top_products = (
            df.groupby(["product", "category"], as_index=False)
            .agg(orders=("order_id", "count"), units=("quantity", "sum"), sales=("sales", "sum"), profit=("profit", "sum"))
            .sort_values("sales", ascending=False)
            .head(8)
        )
        top_products["margin_pct"] = (top_products["profit"] / top_products["sales"] * 100).round(2)
        top_product_records = top_products.to_dict(orient="records")
    else:
        monthly_records, region_records, category_records, top_product_records = [], [], [], []

    return {
        "kpis": {
            "total_orders": total_orders,
            "total_units": total_units,
            "total_sales": total_sales,
            "total_cost": total_cost,
            "total_profit": total_profit,
            "margin_pct": margin_pct,
            "avg_order_value": aov,
            "median_order_value": median_aov,
        },
        "monthly_trend": monthly_records,
        "by_region": region_records,
        "by_category": category_records,
        "top_products": top_product_records,
    }
