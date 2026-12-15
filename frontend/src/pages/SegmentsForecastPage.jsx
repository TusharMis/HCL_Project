import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
} from 'recharts';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { Panel } from '../components/Panel';
import { LoadingState, ErrorState } from '../components/States';
import { formatINRCompact, formatINRExact, formatPct } from '../utils/formatters';

export default function SegmentsForecastPage() {
  const { data, loading, error, refetch } = useApiQuery(() => api.getSegmentsForecast(), []);

  if (loading && !data) return <LoadingState message="Loading K-Means segments & forecast..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const segments = data?.segments || [];
  const quarterly = data?.quarterly || [];
  const monthly = data?.monthly || [];
  const stats = data?.statistical_tests || {};
  const forecast = stats?.q1_2026_forecast || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="K-Means Order Segments (k = 4)"
          subtitle={`Silhouette Score: ${stats.kmeans_silhouette_score ?? '0.3101'} · Features: Quantity, Unit Price, Sales, Margin %`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 pr-3 text-right">Orders</th>
                  <th className="py-2 pr-3 text-right">Revenue</th>
                  <th className="py-2 pr-3 text-right">Rev Share</th>
                  <th className="py-2 pr-3 text-right">Avg Sales</th>
                  <th className="py-2 text-right">Avg Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {segments.map((s) => (
                  <tr key={s.segment_name} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-medium text-slate-100">{s.segment_name}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{s.orders}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-200">{formatINRCompact(s.total_sales)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-blue-300">{formatPct(s.sales_share_pct)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{formatINRCompact(s.avg_sales)}</td>
                    <td className="py-2.5 text-right tabular-nums text-emerald-400">{formatPct(s.avg_margin_pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Quarterly Revenue & Profit Trajectory" subtitle="Q1 peak at ₹15.74M with 21.46% net margin">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={quarterly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="quarter" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => `₹${(v / 1e6).toFixed(1)}M`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(v) => formatINRExact(v, 0)}
                />
                <Bar dataKey="sales" name="Revenue" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel
          title="3-Month Rolling Average & OLS Trend"
          subtitle="Actual monthly revenue vs smoothed 3M rolling average and linear trend"
          className="xl:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="month_name" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => `₹${(v / 1e6).toFixed(1)}M`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', fontSize: 12 }}
                  formatter={(v) => formatINRExact(v, 0)}
                />
                <Line type="monotone" dataKey="sales" name="Actual Sales" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="rolling_3m_sales" name="3M Rolling Avg" stroke="#10B981" strokeWidth={2} strokeDasharray="5 3" />
                <Line type="monotone" dataKey="trend_sales" name="Linear Trend" stroke="#F59E0B" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Q1 2026 Forecast & Hypothesis Tests" subtitle="Seasonally adjusted projection + ANOVA/Pearson tests">
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-200">Q1 2026 Revenue Projection</div>
              {forecast.map((f) => (
                <div key={f.month} className="flex items-center justify-between rounded-lg bg-[#0D131F] px-3 py-2">
                  <span className="text-slate-300">{f.month}</span>
                  <span className="tabular-nums font-semibold text-blue-300">
                    {formatINRCompact(f.seasonally_adjusted_sales)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="font-semibold text-slate-200">Statistical Hypothesis Tests</div>
              <div className="flex justify-between text-slate-400">
                <span>ANOVA Region Margin</span>
                <span className="tabular-nums text-slate-200">
                  F={stats.anova_region_margin?.f_stat} (p={stats.anova_region_margin?.p_value})
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>ANOVA Category Margin</span>
                <span className="tabular-nums text-emerald-300">
                  F={stats.anova_category_margin?.f_stat} (p={stats.anova_category_margin?.p_value})
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Pearson r (Sales vs Profit)</span>
                <span className="tabular-nums text-blue-300">r = {stats.corr_sales_profit?.r}</span>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
