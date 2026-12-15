import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

export default function RegionalAnalyticsPage() {
  const { dateRange } = useDashboard();
  const { data, loading, error, refetch } = useApiQuery(
    () => api.getRegionalAnalytics({ start_date: dateRange.startDate, end_date: dateRange.endDate }),
    [dateRange.startDate, dateRange.endDate]
  );

  if (loading && !data) return <LoadingState message="Loading regional & category analytics..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const regions = data?.regions || [];
  const matrix = data?.matrix || [];
  const sizeTiers = data?.order_size_tiers || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Regional Margin vs Revenue Comparison" subtitle="West leads top-line; East leads margin efficiency (21.31%)">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regions}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="region" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 25]} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(v) => `${v}%`}
                />
                <Bar dataKey="margin_pct" name="Profit Margin %" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Order Quantity Size Tiers" subtitle="Small (1–2), Medium (3–4), and Bulk (5–7) units per order">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sizeTiers}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="order_size_tier" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => `₹${(v / 1e6).toFixed(0)}M`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(v) => formatINRExact(v, 0)}
                />
                <Bar dataKey="sales" name="Sales" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Region × Category Performance Matrix" subtitle="Cross-tabulation of orders, revenue, profit, AOV, and net margin">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Region</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4 text-right">Orders</th>
                <th className="py-2.5 pr-4 text-right">Units</th>
                <th className="py-2.5 pr-4 text-right">Revenue</th>
                <th className="py-2.5 pr-4 text-right">Profit</th>
                <th className="py-2.5 pr-4 text-right">AOV</th>
                <th className="py-2.5 text-right">Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {matrix.map((row) => (
                <tr key={`${row.region}-${row.category}`} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-medium text-slate-100">{row.region}</td>
                  <td className="py-2.5 pr-4 text-slate-300">{row.category}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-300">{row.orders}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-300">{row.units}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-200">{formatINRCompact(row.sales)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-400">{formatINRCompact(row.profit)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-300">{formatINRCompact(row.avg_order_value)}</td>
                  <td className="py-2.5 text-right tabular-nums">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        row.margin_pct >= 21
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : row.margin_pct < 18
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {formatPct(row.margin_pct)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
