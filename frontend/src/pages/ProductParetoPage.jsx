import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDashboard } from '../hooks/useDashboardContext';
import { Panel } from '../components/Panel';
import { LoadingState, ErrorState } from '../components/States';
import { formatINRCompact, formatINRExact, formatPct } from '../utils/formatters';

export default function ProductParetoPage() {
  const { dateRange, regionFilter, categoryFilter } = useDashboard();
  const { data, loading, error, refetch } = useApiQuery(
    () =>
      api.getProductAnalytics({
        start_date: dateRange.startDate,
        end_date: dateRange.endDate,
        region: regionFilter,
        category: categoryFilter,
      }),
    [dateRange.startDate, dateRange.endDate, regionFilter, categoryFilter]
  );

  if (loading && !data) return <LoadingState message="Loading product Pareto analysis..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const products = data?.products || [];

  return (
    <div className="space-y-6">
      <Panel
        title="16-SKU ABC Pareto Curve"
        subtitle="Top 4 Electronics SKUs (Class A) drive 73.28% of FY 2025 gross sales"
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={products} margin={{ bottom: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="product" stroke="#94A3B8" fontSize={11} angle={-25} textAnchor="end" interval={0} />
              <YAxis
                yAxisId="left"
                stroke="#64748B"
                fontSize={11}
                tickFormatter={(v) => `₹${(v / 1e6).toFixed(1)}M`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#F59E0B"
                fontSize={11}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                formatter={(v, name) => (name === 'Cumulative Share %' ? `${v}%` : formatINRExact(v, 0))}
              />
              <Bar yAxisId="left" dataKey="sales" name="Revenue" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cum_sales_share_pct"
                name="Cumulative Share %"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Full SKU Economics & ABC Classification" subtitle="All 16 products sorted by revenue">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3">Product</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">ABC Class</th>
                <th className="py-2.5 pr-3 text-right">Orders</th>
                <th className="py-2.5 pr-3 text-right">Units</th>
                <th className="py-2.5 pr-3 text-right">Avg Price</th>
                <th className="py-2.5 pr-3 text-right">Revenue</th>
                <th className="py-2.5 pr-3 text-right">Profit</th>
                <th className="py-2.5 pr-3 text-right">Margin %</th>
                <th className="py-2.5 text-right">Cum. Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {products.map((p) => (
                <tr key={p.product} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-medium text-slate-100">{p.product}</td>
                  <td className="py-2.5 pr-3 text-slate-400">{p.category}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        p.abc_class.startsWith('A')
                          ? 'bg-blue-500/15 text-blue-300'
                          : p.abc_class.startsWith('B')
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-700/60 text-slate-300'
                      }`}
                    >
                      {p.abc_class}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{p.orders}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{p.units}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{formatINRCompact(p.avg_unit_price)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-200">{formatINRCompact(p.sales)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-400">{formatINRCompact(p.profit)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-amber-300">{formatPct(p.margin_pct)}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-400">{formatPct(p.cum_sales_share_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
