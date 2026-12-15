import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  BarChart,
} from 'recharts';
import { IndianRupee, TrendingUp, ShoppingCart, Percent, Package } from 'lucide-react';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDashboard } from '../hooks/useDashboardContext';
import { KpiCard } from '../components/KpiCard';
import { Panel } from '../components/Panel';
import { LoadingState, ErrorState } from '../components/States';
import { formatINRCompact, formatINRExact, formatNumber, formatPct } from '../utils/formatters';

const CATEGORY_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6'];

export default function OverviewPage() {
  const { dateRange, regionFilter, categoryFilter } = useDashboard();
  const params = {
    start_date: dateRange.startDate,
    end_date: dateRange.endDate,
    region: regionFilter,
    category: categoryFilter,
  };

  const { data, loading, error, refetch } = useApiQuery(
    () => api.getOverview(params),
    [dateRange.startDate, dateRange.endDate, regionFilter, categoryFilter]
  );

  if (loading && !data) return <LoadingState message="Loading FY 2025 executive overview..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const kpis = data?.kpis || {};
  const monthly = data?.monthly_trend || [];
  const byCategory = data?.by_category || [];
  const byRegion = data?.by_region || [];
  const topProducts = data?.top_products || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total Revenue"
          value={formatINRCompact(kpis.total_sales)}
          subtext={`Exact: ${formatINRExact(kpis.total_sales, 0)}`}
          icon={IndianRupee}
          tone="accent"
        />
        <KpiCard
          label="Net Profit"
          value={formatINRCompact(kpis.total_profit)}
          subtext={`Cost: ${formatINRCompact(kpis.total_cost)}`}
          icon={TrendingUp}
          tone="success"
        />
        <KpiCard
          label="Profit Margin"
          value={formatPct(kpis.margin_pct)}
          subtext="Overall net margin"
          icon={Percent}
          tone="default"
        />
        <KpiCard
          label="Total Orders"
          value={formatNumber(kpis.total_orders)}
          subtext={`${formatNumber(kpis.total_units)} units sold`}
          icon={ShoppingCart}
          tone="default"
        />
        <KpiCard
          label="Avg Order Value"
          value={formatINRCompact(kpis.avg_order_value)}
          subtext={`Median: ${formatINRCompact(kpis.median_order_value)}`}
          icon={Package}
          tone="warning"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel
          title="Monthly Revenue, Profit & Margin % Trend"
          subtitle="FY 2025 monthly commercial trajectory"
          className="xl:col-span-2"
        >
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="month_name" stroke="#64748B" fontSize={12} />
                <YAxis
                  yAxisId="left"
                  stroke="#64748B"
                  fontSize={11}
                  tickFormatter={(v) => `₹${(v / 1e5).toFixed(0)}L`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#F59E0B"
                  fontSize={11}
                  domain={[0, 30]}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(val, name) => {
                    if (name === 'Margin %') return [`${val}%`, name];
                    return [formatINRExact(val, 0), name];
                  }}
                />
                <Bar yAxisId="left" dataKey="sales" name="Revenue" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="left" dataKey="profit" name="Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="margin_pct"
                  name="Margin %"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Category Revenue Share" subtitle="Concentration across 4 product lines">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={byCategory}
                  dataKey="sales"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {byCategory.map((entry, idx) => (
                    <Cell key={entry.category} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(val) => formatINRExact(val, 0)}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2">
            {byCategory.map((c, idx) => (
              <div key={c.category} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                  />
                  <span className="text-slate-200">{c.category}</span>
                </div>
                <span className="tabular-nums text-slate-400">
                  {formatINRCompact(c.sales)} ({formatPct(c.sales_share_pct, 1)})
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Regional Performance Leaderboard" subtitle="Revenue, profit & margin across territories">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byRegion} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis type="number" stroke="#64748B" fontSize={11} tickFormatter={(v) => `₹${(v / 1e6).toFixed(1)}M`} />
                <YAxis type="category" dataKey="region" stroke="#94A3B8" fontSize={12} width={60} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(val) => formatINRExact(val, 0)}
                />
                <Bar dataKey="sales" name="Revenue" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#10B981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Top Revenue-Generating Products" subtitle="Leading SKUs ranked by FY 2025 gross sales">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3 text-right">Orders</th>
                  <th className="py-2 pr-3 text-right">Sales</th>
                  <th className="py-2 pr-3 text-right">Profit</th>
                  <th className="py-2 text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {topProducts.map((p) => (
                  <tr key={p.product} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-3 font-medium text-slate-100">{p.product}</td>
                    <td className="py-2 pr-3 text-slate-400">{p.category}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-300">{p.orders}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-200">{formatINRCompact(p.sales)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-emerald-400">{formatINRCompact(p.profit)}</td>
                    <td className="py-2 text-right tabular-nums text-amber-300">{formatPct(p.margin_pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
