import React, { useMemo, useState } from 'react';
import {
  Activity,
  IndianRupee,
  ShieldAlert,
  TrendingUp,
  Percent,
  PieChart as PieIcon,
  Receipt,
  Moon,
  Sun,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ReferenceArea,
} from 'recharts';
import { api } from '../services/api';
import { useDashboard } from '../hooks/useDashboardContext';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  formatINRCompact,
  formatINRExact,
  formatNumber,
  formatPct,
} from '../utils/formatters';
import { KpiCard } from '../components/KpiCard';
import { Panel } from '../components/Panel';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import {
  AXIS_STYLE,
  CHART_COLORS,
  CustomChartTooltip,
} from '../charts/ChartTheme';

export default function OverviewPage() {
  const { dateRange } = useDashboard();
  const [activityMetric, setActivityMetric] = useState('both');
  const [categoryMetric, setCategoryMetric] = useState('fraud_loss');

  const queryParams = useMemo(
    () => ({
      start_date: dateRange.startDate,
      end_date: dateRange.endDate,
    }),
    [dateRange.startDate, dateRange.endDate]
  );

  const {
    data: overview,
    loading: ovLoading,
    error: ovError,
    refetch: refetchOv,
  } = useApiQuery(() => api.getOverview(queryParams), [queryParams]);

  const { data: trends, loading: trLoading } = useApiQuery(
    () => api.getFraudTrends(queryParams),
    [queryParams]
  );
  const { data: categoriesData, loading: catLoading } = useApiQuery(
    () => api.getCategoryAnalytics(queryParams),
    [queryParams]
  );
  const { data: hourlyData, loading: hrLoading } = useApiQuery(
    () => api.getHourlyAnalytics(queryParams),
    [queryParams]
  );

  if (ovLoading) return <LoadingState message="Computing executive fraud metrics..." />;
  if (ovError) return <ErrorState message={ovError} onRetry={refetchOv} />;
  if (!overview || overview.empty) {
    return (
      <EmptyState
        title="No transactions in selected date range"
        description="Adjust the date filter in the top bar to view transaction activity and fraud exposure."
      />
    );
  }

  const { kpis, risk_distribution, exposure_summary, insights } = overview;
  const daily = trends?.daily || [];
  const categories = (categoriesData?.categories || []).filter(
    (c) => c.fraud_count > 0 || c.fraud_loss > 0
  );
  const categoryList = categories.length
    ? categories
    : (categoriesData?.categories || []).slice(0, 8);
  const hours = hourlyData?.hours || [];
  const spikeDays = daily.filter((d) => d.is_spike);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Fraud Intelligence Overview
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Monitor transaction activity, fraud exposure and detection performance.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111827] px-3 py-1.5 text-xs text-slate-300">
          <span className="text-slate-500">Engine Flagged:</span>
          <span className="tabular-nums font-semibold text-blue-400">
            {formatNumber(kpis.flagged_count)}
          </span>
          <span className="text-slate-700">|</span>
          <span className="text-slate-500">True Positives:</span>
          <span className="tabular-nums font-semibold text-emerald-400">
            {formatNumber(kpis.true_positive_count)}
          </span>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <KpiCard
          label="Total Transactions"
          value={formatNumber(kpis.total_transactions)}
          subtext={`Avg ticket ${formatINRCompact(kpis.avg_overall_ticket)}`}
          icon={Activity}
          tone="accent"
        />
        <KpiCard
          label="Total Transaction Volume"
          value={formatINRCompact(kpis.total_volume)}
          subtext={formatINRExact(kpis.total_volume, 2)}
          icon={IndianRupee}
          tone="default"
        />
        <KpiCard
          label="Labelled Fraud Count"
          value={formatNumber(kpis.labelled_fraud_count)}
          subtext="Ground-truth is_fraud = 1"
          icon={ShieldAlert}
          tone="danger"
        />
        <KpiCard
          label="Total Fraud Loss"
          value={formatINRCompact(kpis.total_fraud_loss)}
          subtext={formatINRExact(kpis.total_fraud_loss, 2)}
          icon={TrendingUp}
          tone="danger"
        />
        <KpiCard
          label="Fraud Rate"
          value={formatPct(kpis.fraud_rate_pct, 3)}
          subtext="Share of total txn count"
          icon={Percent}
          tone="warning"
        />
        <KpiCard
          label="Fraud Value Share"
          value={formatPct(kpis.fraud_value_share_pct, 2)}
          subtext="Share of total ₹ volume"
          icon={PieIcon}
          tone="warning"
        />
        <KpiCard
          label="Average Fraud Ticket"
          value={formatINRCompact(kpis.avg_fraud_ticket)}
          subtext={`${kpis.fraud_ticket_multiple}× overall avg`}
          icon={Receipt}
          tone="default"
        />
      </div>

      {/* Row 1: Transaction Activity Trend & Daily Fraud Trend */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel
          title="Transaction Activity Trend"
          subtitle="Daily transaction count and INR volume across the selected period"
          action={
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B0F17] p-0.5 text-[11px]">
              {[
                { id: 'both', label: 'Both' },
                { id: 'count', label: 'Count' },
                { id: 'volume', label: 'Volume' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivityMetric(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    activityMetric === opt.id
                      ? 'bg-blue-500/20 text-blue-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        >
          {trLoading ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-800/40" />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS.blue} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={CHART_COLORS.blue} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis
                    dataKey="date"
                    {...AXIS_STYLE}
                    minTickGap={28}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  {(activityMetric === 'both' || activityMetric === 'volume') && (
                    <YAxis
                      yAxisId="vol"
                      {...AXIS_STYLE}
                      width={58}
                      tickFormatter={(v) => formatINRCompact(v).replace('₹', '₹')}
                    />
                  )}
                  {(activityMetric === 'both' || activityMetric === 'count') && (
                    <YAxis
                      yAxisId="cnt"
                      orientation={activityMetric === 'both' ? 'right' : 'left'}
                      {...AXIS_STYLE}
                      width={42}
                    />
                  )}
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          total_volume: 'inr',
                          txn_count: 'int',
                        }}
                      />
                    }
                  />
                  {(activityMetric === 'both' || activityMetric === 'volume') && (
                    <Area
                      yAxisId="vol"
                      type="monotone"
                      dataKey="total_volume"
                      name="Daily Volume"
                      stroke={CHART_COLORS.blue}
                      strokeWidth={1.75}
                      fill="url(#volGrad)"
                    />
                  )}
                  {(activityMetric === 'both' || activityMetric === 'count') && (
                    <Line
                      yAxisId="cnt"
                      type="monotone"
                      dataKey="txn_count"
                      name="Daily Transactions"
                      stroke={CHART_COLORS.green}
                      strokeWidth={1.5}
                      dot={false}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title="Daily Fraud Trend"
          subtitle={`Daily labelled fraud count and loss (${spikeDays.length} spike days ≥ ${trends?.spike_threshold_count || 3} fraud txns highlighted)`}
          action={
            <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/25 bg-red-500/10 px-2 py-1 text-[11px] font-medium text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              Spike ≥ {trends?.spike_threshold_count || 3}
            </span>
          }
        >
          {trLoading ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-800/40" />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={daily} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis
                    dataKey="date"
                    {...AXIS_STYLE}
                    minTickGap={28}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis
                    yAxisId="loss"
                    {...AXIS_STYLE}
                    width={56}
                    tickFormatter={(v) => formatINRCompact(v)}
                  />
                  <YAxis
                    yAxisId="cnt"
                    orientation="right"
                    {...AXIS_STYLE}
                    width={32}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          fraud_loss: 'inr',
                          fraud_count: 'int',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="loss"
                    dataKey="fraud_loss"
                    name="Daily Fraud Loss"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={14}
                  >
                    {daily.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={entry.is_spike ? '#EF4444' : '#3B82F6'}
                        fillOpacity={entry.is_spike ? 0.9 : 0.55}
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="cnt"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Fraud Count"
                    stroke={CHART_COLORS.amber}
                    strokeWidth={1.75}
                    dot={(props) => {
                      const { cx, cy, payload } = props;
                      if (!payload?.is_spike) return null;
                      return (
                        <circle
                          key={payload.date}
                          cx={cx}
                          cy={cy}
                          r={4}
                          fill="#EF4444"
                          stroke="#0B0F17"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      {/* Row 2: Fraud by Merchant Category & Fraud by Hour */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel
          title="Fraud by Merchant Category"
          subtitle="Categories ranked by labelled fraud exposure"
          action={
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B0F17] p-0.5 text-[11px]">
              {[
                { id: 'fraud_loss', label: 'Loss (₹)' },
                { id: 'fraud_count', label: 'Count' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryMetric(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    categoryMetric === opt.id
                      ? 'bg-blue-500/20 text-blue-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        >
          {catLoading ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-800/40" />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryList}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
                  <XAxis
                    type="number"
                    {...AXIS_STYLE}
                    tickFormatter={(v) =>
                      categoryMetric === 'fraud_loss' ? formatINRCompact(v) : formatNumber(v)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    {...AXIS_STYLE}
                    width={108}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          fraud_loss: 'inr',
                          fraud_count: 'int',
                        }}
                      />
                    }
                  />
                  <Bar
                    dataKey={categoryMetric}
                    name={categoryMetric === 'fraud_loss' ? 'Fraud Loss' : 'Fraud Count'}
                    fill={CHART_COLORS.blue}
                    radius={[0, 4, 4, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title="Fraud by Hour of Day"
          subtitle="24-hour transaction volume vs labelled fraud (00:00–03:59 & 23:00 midnight zone shaded)"
        >
          {hrLoading ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-800/40" />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={hours} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <ReferenceArea
                    yAxisId="tx"
                    x1="00:00"
                    x2="03:00"
                    fill="#EF4444"
                    fillOpacity={0.07}
                  />
                  <ReferenceArea
                    yAxisId="tx"
                    x1="23:00"
                    x2="23:00"
                    fill="#EF4444"
                    fillOpacity={0.07}
                  />
                  <XAxis dataKey="hour_label" {...AXIS_STYLE} interval={2} />
                  <YAxis yAxisId="tx" {...AXIS_STYLE} width={44} />
                  <YAxis
                    yAxisId="fr"
                    orientation="right"
                    {...AXIS_STYLE}
                    width={32}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          txn_count: 'int',
                          fraud_count: 'int',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="tx"
                    dataKey="txn_count"
                    name="Transactions"
                    fill="#334155"
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    yAxisId="fr"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Labelled Fraud"
                    stroke={CHART_COLORS.red}
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: CHART_COLORS.red }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      {/* Row 3: Risk Distribution, Exposure Summary & Dynamic Insights */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel
          className="lg:col-span-5"
          title="Risk Distribution"
          subtitle="Breakdown by engine risk_level (High & Medium are flagged; Low is R3-only unflagged)"
        >
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={risk_distribution}
                    dataKey="count"
                    nameKey="risk_level"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="#0B0F17"
                    strokeWidth={2}
                  >
                    {risk_distribution.map((entry) => (
                      <Cell key={entry.risk_level} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{ count: 'int' }}
                      />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5 text-xs">
              {risk_distribution.map((item) => (
                <div
                  key={item.risk_level}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0D131F] px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-200">
                        {item.risk_level === 'None' ? 'Unflagged' : item.risk_level}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {item.fraud_count} fraud · {formatPct(item.pct, 2)}
                      </div>
                    </div>
                  </div>
                  <span className="tabular-nums font-semibold text-slate-200">
                    {formatNumber(item.count)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-4"
          title="Fraud Exposure Summary"
          subtitle="Financial exposure and night vs daytime risk rate"
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3">
                <span className="text-slate-500">Fraud Loss</span>
                <div className="mt-1 tabular-nums text-base font-semibold text-red-400">
                  {formatINRCompact(exposure_summary.fraud_loss)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3">
                <span className="text-slate-500">Value Share</span>
                <div className="mt-1 tabular-nums text-base font-semibold text-amber-400">
                  {formatPct(exposure_summary.fraud_value_share_pct, 2)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Average Fraud Ticket</span>
                <span className="tabular-nums font-semibold text-slate-100">
                  {formatINRExact(exposure_summary.avg_fraud_ticket, 2)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                  <Moon className="h-3.5 w-3.5 text-blue-400" />
                  Night (00:00–03:59)
                </span>
                <span className="tabular-nums font-semibold text-red-400">
                  {formatPct(exposure_summary.night_fraud_rate_pct, 3)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {formatNumber(exposure_summary.night_fraud_count)} fraud /{' '}
                  {formatNumber(exposure_summary.night_txns)} txns
                </span>
                <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-red-300 font-medium">
                  {exposure_summary.night_vs_day_multiple}× daytime rate
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800/80 pt-2">
                <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  Daytime (04:00–23:59)
                </span>
                <span className="tabular-nums font-semibold text-slate-200">
                  {formatPct(exposure_summary.day_fraud_rate_pct, 3)}
                </span>
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-3"
          title="Live Calculated Insights"
          subtitle="Derived dynamically from current filters"
          action={<Sparkles className="h-4 w-4 text-blue-400" />}
        >
          <div className="space-y-2.5">
            {(insights || []).map((ins, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-800/80 bg-[#0D131F] p-3"
              >
                <div className="text-xs font-medium text-blue-300">
                  {ins.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {ins.text}
                </p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
