"""Paginated order explorer and CSV export endpoints."""
from __future__ import annotations

import io
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from backend.services.data_store import store

router = APIRouter(prefix="/api", tags=["orders"])


@router.get("/orders")
def list_orders(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    region: str | None = Query(None),
    category: str | None = Query(None),
    product: str | None = Query(None),
    segment: str | None = Query(None),
    search: str | None = Query(None),
    sort_by: str = Query("order_date"),
    sort_dir: str = Query("desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=200),
):
    df = store.filtered_orders(
        start_date=start_date,
        end_date=end_date,
        region=region,
        category=category,
        product=product,
        segment=segment,
    )
    if search:
        q = search.strip().lower()
        df = df[
            df["order_id"].str.lower().str.contains(q, na=False)
            | df["product"].str.lower().str.contains(q, na=False)
            | df["region"].str.lower().str.contains(q, na=False)
            | df["category"].str.lower().str.contains(q, na=False)
        ]

    valid_sort_cols = {"order_id", "order_date", "sales", "profit", "profit_margin_pct", "quantity", "unit_price"}
    col = sort_by if sort_by in valid_sort_cols else "order_date"
    ascending = sort_dir.lower() == "asc"
    df = df.sort_values([col, "order_id"], ascending=[ascending, True])

    total = int(len(df))
    start = (page - 1) * page_size
    end = start + page_size
    rows = df.iloc[start:end].to_dict(orient="records")

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "orders": rows,
    }


@router.get("/orders/{order_id}")
def get_order_detail(order_id: str):
    df = store.df("enriched_orders")
    match = df[df["order_id"] == order_id]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Order {order_id} not found.")
    return match.iloc[0].to_dict()


@router.get("/export/orders")
def export_orders_csv(
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    region: str | None = Query(None),
    category: str | None = Query(None),
):
    df = store.filtered_orders(start_date=start_date, end_date=end_date, region=region, category=category)
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=retailpulse_filtered_orders.csv"},
    )
