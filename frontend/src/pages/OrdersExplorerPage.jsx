import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDashboard } from '../hooks/useDashboardContext';
import { Panel } from '../components/Panel';
import { LoadingState, ErrorState } from '../components/States';
import { formatINRExact, formatPct } from '../utils/formatters';

export default function OrdersExplorerPage() {
  const { dateRange, regionFilter, categoryFilter } = useDashboard();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('order_date');
  const [sortDir, setSortDir] = useState('desc');

  const queryParams = {
    start_date: dateRange.startDate,
    end_date: dateRange.endDate,
    region: regionFilter,
    category: categoryFilter,
    search: search.trim() || undefined,
    sort_by: sortBy,
    sort_dir: sortDir,
    page,
    page_size: 20,
  };

  const { data, loading, error, refetch } = useApiQuery(
    () => api.getOrders(queryParams),
    [dateRange.startDate, dateRange.endDate, regionFilter, categoryFilter, search, sortBy, sortDir, page]
  );

  if (loading && !data) return <LoadingState message="Loading orders table..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const orders = data?.orders || [];
  const totalPages = data?.total_pages || 1;
  const total = data?.total || 0;

  return (
    <div className="space-y-4">
      <Panel
        title={`FY 2025 Order Explorer (${total} matching orders)`}
        subtitle="Filter, sort, and export order-level economics"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Order ID, product..."
                className="h-8 w-44 rounded-lg border border-slate-800 bg-[#0B0F17] pl-8 pr-3 text-xs text-slate-200 outline-none focus:border-blue-500/60"
              />
            </div>
            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [col, dir] = e.target.value.split(':');
                setSortBy(col);
                setSortDir(dir);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none"
            >
              <option value="order_date:desc">Newest Date</option>
              <option value="sales:desc">Highest Revenue</option>
              <option value="profit:desc">Highest Profit</option>
              <option value="profit_margin_pct:asc">Lowest Margin %</option>
              <option value="profit_margin_pct:desc">Highest Margin %</option>
            </select>
            <a
              href={api.getOrdersExportUrl(queryParams)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3 text-xs font-medium text-blue-300 hover:bg-blue-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">Order ID</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3 text-right">Qty</th>
                <th className="py-2 pr-3 text-right">Unit Price</th>
                <th className="py-2 pr-3 text-right">Sales</th>
                <th className="py-2 pr-3 text-right">Profit</th>
                <th className="py-2 pr-3 text-right">Margin</th>
                <th className="py-2">Segment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {orders.map((o) => (
                <tr key={o.order_id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono text-blue-300">{o.order_id}</td>
                  <td className="py-2 pr-3 tabular-nums text-slate-300">{o.order_date}</td>
                  <td className="py-2 pr-3 text-slate-200">{o.region}</td>
                  <td className="py-2 pr-3 text-slate-400">{o.category}</td>
                  <td className="py-2 pr-3 font-medium text-slate-100">{o.product}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-300">{o.quantity}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-300">{formatINRExact(o.unit_price, 0)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-100">{formatINRExact(o.sales, 0)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-emerald-400">{formatINRExact(o.profit, 2)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-amber-300">{formatPct(o.profit_margin_pct)}</td>
                  <td className="py-2 text-slate-400">{o.segment_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
