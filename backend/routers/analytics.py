"""Regional, product Pareto, and ML segmentation analytics endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Query

from backend.services.data_store import store

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/regional")
def get_regional_analytics(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
):
    df = store.filtered_orders(start_date=start_date, end_date=end_date)
    if df.empty:
        return {"matrix": [], "regions": [], "order_size_tiers": []}

    matrix = (
        df.groupby(["region", "category"], as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values(["region", "sales"], ascending=[True, False])
    )
    matrix["margin_pct"] = (matrix["profit"] / matrix["sales"] * 100).round(2)
    matrix["avg_order_value"] = matrix["avg_order_value"].round(2)

    reg = (
        df.groupby("region", as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            profit=("profit", "sum"),
            avg_order_value=("sales", "mean"),
        )
        .sort_values("sales", ascending=False)
    )
    reg["margin_pct"] = (reg["profit"] / reg["sales"] * 100).round(2)
    reg["avg_order_value"] = reg["avg_order_value"].round(2)

    size_tiers = (
        df.groupby("order_size_tier", as_index=False)
        .agg(
            orders=("order_id", "count"),
            units=("quantity", "sum"),
            sales=("sales", "sum"),
            profit=("profit", "sum"),
        )
    )
    size_tiers["margin_pct"] = (size_tiers["profit"] / size_tiers["sales"] * 100).round(2)

    return {
        "matrix": matrix.to_dict(orient="records"),
        "regions": reg.to_dict(orient="records"),
        "order_size_tiers": size_tiers.to_dict(orient="records"),
    }


@router.get("/products")
def get_product_analytics(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    region: str | None = Query(None),
    category: str | None = Query(None),
):
    df = store.filtered_orders(start_date=start_date, end_date=end_date, region=region, category=category)
    if df.empty:
        return {"products": []}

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
    total_sales = float(prod["sales"].sum())
    total_profit = float(prod["profit"].sum())
    prod["margin_pct"] = (prod["profit"] / prod["sales"] * 100).round(2)
    prod["sales_share_pct"] = (prod["sales"] / total_sales * 100).round(2)
    prod["profit_share_pct"] = (prod["profit"] / total_profit * 100).round(2)
    prod["cum_sales_share_pct"] = prod["sales_share_pct"].cumsum().round(2)
    prod["abc_class"] = prod["cum_sales_share_pct"].apply(
        lambda c: "A (Core 80%)" if c <= 80.0 else ("B (Growth 15%)" if c <= 95.0 else "C (Long-Tail 5%)")
    )
    prod["avg_unit_price"] = prod["avg_unit_price"].round(2)
    prod["avg_order_value"] = prod["avg_order_value"].round(2)
    return {"products": prod.to_dict(orient="records")}


@router.get("/segments")
def get_segments_and_forecast():
    store.ensure_loaded()
    segments = store.df("order_segments")
    monthly = store.df("monthly_performance").fillna(0)
    quarterly = store.df("quarterly_performance")
    stats = store.json_data.get("statistical_tests", {})
    return {
        "segments": segments.to_dict(orient="records"),
        "monthly": monthly.to_dict(orient="records"),
        "quarterly": quarterly.to_dict(orient="records"),
        "statistical_tests": stats,
    }
