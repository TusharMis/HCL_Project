import React, { useMemo, useState } from 'react';
import { Moon, Clock, Filter, RotateCcw, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { api } from '../services/api';
import { useDashboard } from '../hooks/useDashboardContext';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  formatINRCompact,
  formatNumber,
  formatPct,
} from '../utils/formatters';
import { Panel } from '../components/Panel';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import {
  AXIS_STYLE,
  CHART_COLORS,
  CustomChartTooltip,
} from '../charts/ChartTheme';

const TIME_BAND_OPTIONS = [
  { value: 'all', label: 'All Time Bands' },
  { value: 'midnight_window', label: 'Midnight Window (23:50–00:10)' },
  { value: 'night', label: 'Night (00:00–03:59)' },
  { value: 'morning', label: 'Morning (04:00–11:59)' },
  { value: 'afternoon', label: 'Afternoon (12:00–17:59)' },
  { value: 'evening', label: 'Evening (18:00–23:59)' },
];

export default function FraudAnalyticsPage() {
  const { dateRange, filterOptions, resetDateRange } = useDashboard();
  const [merchantCategory, setMerchantCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [cardId, setCardId] = useState('');
  const [timeBand, setTimeBand] = useState('all');

  const queryParams = useMemo(
    () => ({
      start_date: dateRange.startDate,
      end_date: dateRange.endDate,
      merchant_category: merchantCategory !== 'all' ? merchantCategory : undefined,
      city: city !== 'all' ? city : undefined,
      card_id: cardId.trim() || undefined,
      time_band: timeBand !== 'all' ? timeBand : undefined,
    }),
    [dateRange.startDate, dateRange.endDate, merchantCategory, city, cardId, timeBand]
  );

  const { data: catData, loading: catLoading, error: catErr, refetch } = useApiQuery(
    () => api.getCategoryAnalytics(queryParams),
    [queryParams]
  );
  const { data: cityData } = useApiQuery(
    () => api.getCityAnalytics(queryParams),
    [queryParams]
  );
  const { data: hourlyData } = useApiQuery(
    () => api.getHourlyAnalytics(queryParams),
    [queryParams]
  );
  const { data: trendsData } = useApiQuery(
    () => api.getFraudTrends(queryParams),
    [queryParams]
  );
  const { data: timeData } = useApiQuery(
    () => api.getTimePatterns(queryParams),
    [queryParams]
  );

  const resetAllFilters = () => {
    setMerchantCategory('all');
    setCity('all');
    setCardId('');
    setTimeBand('all');
    resetDateRange();
  };

  if (catLoading && !catData) {
    return <LoadingState message="Loading multidimensional fraud patterns..." />;
  }
  if (catErr) return <ErrorState message={catErr} onRetry={refetch} />;

  const categories = catData?.categories || [];
  const cities = cityData?.cities || [];
  const hours = hourlyData?.hours || [];
  const dayOfWeek = trendsData?.day_of_week || [];
  const monthly = trendsData?.monthly || [];
  const nightVsDay = timeData?.night_vs_day || [];
  const midnightWindow = timeData?.midnight_window || {};
  const amountDist = timeData?.amount_distribution || [];
  const timeBands = timeData?.time_bands || [];

  const noData = categories.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Fraud Pattern Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Explore merchant, geographic, temporal, and ticket-size concentrations across labelled fraud.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Filter className="h-3.5 w-3.5 text-blue-400" />
            <span>Filters</span>
          </div>

          <select
            value={merchantCategory}
            onChange={(e) => setMerchantCategory(e.target.value)}
            className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
            aria-label="Filter by merchant category"
          >
            <option value="all">All Categories</option>
            {(filterOptions.categories || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
            aria-label="Filter by city"
          >
            <option value="all">All Cities</option>
            {(filterOptions.cities || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={timeBand}
            onChange={(e) => setTimeBand(e.target.value)}
            className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
            aria-label="Filter by time band"
          >
            {TIME_BAND_OPTIONS.map((tb) => (
              <option key={tb.value} value={tb.value}>
                {tb.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={cardId}
            onChange={(e) => setCardId(e.target.value)}
            placeholder="Card ID (e.g. C00316)"
            className="h-8 w-40 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
            aria-label="Filter by Card ID"
          />

          <button
            type="button"
            onClick={resetAllFilters}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B0F17] px-3 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-slate-100"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Filters
          </button>
        </div>
      </div>

      {/* Detailed Midnight Window Analysis Section */}
      <Panel
        title="Midnight Rollover Window Analysis (23:50 – 00:10)"
        subtitle="Concentrated card-testing probe activity straddling midnight"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-300">
            <Info className="h-3 w-3" />
            Observed Pattern in Synthetic Dataset
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-8">
            <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="h-3.5 w-3.5 text-blue-400" />
                Window Traffic
              </div>
              <div className="mt-1.5 tabular-nums text-lg font-semibold text-slate-100">
                {formatNumber(midnightWindow.window_txns)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {formatPct(midnightWindow.window_txn_share_pct, 2)} of filtered txns
              </div>
            </div>

            <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-red-300">
                <Moon className="h-3.5 w-3.5" />
                Fraud in 23:50–00:10
              </div>
              <div className="mt-1.5 tabular-nums text-lg font-semibold text-red-400">
                {formatNumber(midnightWindow.window_fraud_count)}{' '}
                <span className="text-xs font-normal text-slate-400">
                  / {formatNumber(midnightWindow.total_fraud_count)}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-red-300/80">
                {formatPct(midnightWindow.window_fraud_share_pct, 1)} share of total fraud
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
              <div className="text-[11px] text-slate-400">Window Fraud Rate</div>
              <div className="mt-1.5 tabular-nums text-lg font-semibold text-amber-400">
                {formatPct(midnightWindow.window_fraud_rate_pct, 2)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                vs {formatPct(midnightWindow.rest_fraud_rate_pct, 3)} rest of day (
                {midnightWindow.window_vs_rest_multiple}×)
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
              <div className="text-[11px] text-slate-400">R2 Velocity Flags</div>
              <div className="mt-1.5 tabular-nums text-lg font-semibold text-blue-400">
                {formatNumber(midnightWindow.window_r2_flags)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Loss: {formatINRCompact(midnightWindow.window_fraud_loss)}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0D131F] p-4 lg:col-span-4">
            <div>
              <div className="text-xs font-semibold text-slate-200">
                Documented Baseline Finding
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Across the full seed-42 synthetic dataset, the 20-minute window between{' '}
                <span className="font-mono text-slate-200">23:50</span> and{' '}
                <span className="font-mono text-slate-200">00:10</span> contains{' '}
                <span className="font-semibold text-red-300">
                  28 of 84 labelled fraud transactions (33.3%)
                </span>
                . Half of the injected card-testing bursts straddle midnight so rolling velocity windows must track full epoch seconds rather than resetting at 00:00:00.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-2.5 text-[11px] text-slate-400">
              {timeBands.map((b) => (
                <span key={b.period} className="rounded bg-slate-800/80 px-2 py-0.5">
                  {b.period.split(' ')[0]}: {b.fraud_count} ({formatPct(b.fraud_rate_pct, 2)})
                </span>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      {noData ? (
        <EmptyState
          title="No transactions match these filters"
          description="Try clearing the Card ID or expanding your category, city, or time band selection."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* 1. Fraud by Merchant Category */}
          <Panel
            title="1. Fraud by Merchant Category"
            subtitle="Labelled fraud loss (₹) and fraud transaction count"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categories}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
                  <XAxis
                    type="number"
                    {...AXIS_STYLE}
                    tickFormatter={(v) => formatINRCompact(v)}
                  />
                  <YAxis type="category" dataKey="category" {...AXIS_STYLE} width={108} />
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
                    dataKey="fraud_loss"
                    name="Fraud Loss"
                    fill={CHART_COLORS.blue}
                    radius={[0, 4, 4, 0]}
                    barSize={16}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 2. Fraud by City */}
          <Panel
            title="2. Fraud by City"
            subtitle="Geographic distribution of fraud loss and labelled fraud count"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={cities} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="city" {...AXIS_STYLE} interval={0} angle={-20} textAnchor="end" height={50} />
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
                    width={30}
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
                    name="Fraud Loss"
                    fill={CHART_COLORS.blue}
                    fillOpacity={0.8}
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    yAxisId="cnt"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Fraud Count"
                    stroke={CHART_COLORS.amber}
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 3. Fraud by Transaction Hour */}
          <Panel
            title="3. Fraud by Transaction Hour"
            subtitle="Hourly fraud count and fraud rate (%) across 24 hours"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={hours} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="hour_label" {...AXIS_STYLE} interval={2} />
                  <YAxis yAxisId="cnt" {...AXIS_STYLE} width={34} allowDecimals={false} />
                  <YAxis
                    yAxisId="rate"
                    orientation="right"
                    {...AXIS_STYLE}
                    width={46}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          fraud_count: 'int',
                          fraud_rate_pct: 'pct',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="cnt"
                    dataKey="fraud_count"
                    name="Fraud Count"
                    radius={[3, 3, 0, 0]}
                  >
                    {hours.map((h) => (
                      <Cell
                        key={h.hour}
                        fill={h.is_night || h.hour === 23 ? CHART_COLORS.red : CHART_COLORS.blue}
                        fillOpacity={0.85}
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="rate"
                    type="monotone"
                    dataKey="fraud_rate_pct"
                    name="Fraud Rate %"
                    stroke={CHART_COLORS.amber}
                    strokeWidth={1.75}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 4. Fraud by Day of Week */}
          <Panel
            title="4. Fraud by Day of Week"
            subtitle="Weekly pattern of fraud count and loss"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dayOfWeek} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="short_day" {...AXIS_STYLE} />
                  <YAxis
                    yAxisId="loss"
                    {...AXIS_STYLE}
                    width={54}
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
                    name="Fraud Loss"
                    fill={CHART_COLORS.blue}
                    radius={[3, 3, 0, 0]}
                    barSize={28}
                  />
                  <Line
                    yAxisId="cnt"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Fraud Count"
                    stroke={CHART_COLORS.green}
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 5. Fraud by Month */}
          <Panel
            title="5. Fraud by Month"
            subtitle="Monthly fraud count, loss, and fraud rate"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="month_name" {...AXIS_STYLE} />
                  <YAxis
                    yAxisId="loss"
                    {...AXIS_STYLE}
                    width={54}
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
                    name="Fraud Loss"
                    fill={CHART_COLORS.amber}
                    fillOpacity={0.85}
                    radius={[3, 3, 0, 0]}
                    barSize={32}
                  />
                  <Line
                    yAxisId="cnt"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Fraud Count"
                    stroke={CHART_COLORS.red}
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 6. Fraud Amount Distribution */}
          <Panel
            title="6. Fraud Amount Distribution"
            subtitle="Labelled fraud loss and count across INR ticket buckets"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={amountDist} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="bucket" {...AXIS_STYLE} />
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
                          fraud_txns: 'int',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="loss"
                    dataKey="fraud_loss"
                    name="Fraud Loss"
                    fill={CHART_COLORS.red}
                    fillOpacity={0.8}
                    radius={[3, 3, 0, 0]}
                    barSize={30}
                  />
                  <Line
                    yAxisId="cnt"
                    type="monotone"
                    dataKey="fraud_txns"
                    name="Fraud Txns"
                    stroke={CHART_COLORS.blueSoft}
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 7. Night vs Day Fraud Comparison */}
          <Panel
            title="7. Night vs Day Fraud Comparison"
            subtitle="Night (00:00–03:59) vs Daytime (04:00–23:59) fraud rate and share"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={nightVsDay} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="period" {...AXIS_STYLE} />
                  <YAxis
                    yAxisId="rate"
                    {...AXIS_STYLE}
                    width={48}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    yAxisId="share"
                    orientation="right"
                    {...AXIS_STYLE}
                    width={46}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          fraud_rate_pct: 'pct',
                          fraud_share_pct: 'pct',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="rate"
                    dataKey="fraud_rate_pct"
                    name="Fraud Rate %"
                    fill={CHART_COLORS.red}
                    radius={[4, 4, 0, 0]}
                    barSize={38}
                  />
                  <Bar
                    yAxisId="share"
                    dataKey="fraud_share_pct"
                    name="Share of Total Fraud %"
                    fill={CHART_COLORS.blue}
                    radius={[4, 4, 0, 0]}
                    barSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 8. Transaction Amount vs Fraud Distribution */}
          <Panel
            title="8. Transaction Amount vs Fraud Distribution"
            subtitle="Total transaction volume count vs fraud rate (%) by ticket-size bucket"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={amountDist} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis dataKey="bucket" {...AXIS_STYLE} />
                  <YAxis yAxisId="tot" {...AXIS_STYLE} width={52} />
                  <YAxis
                    yAxisId="rate"
                    orientation="right"
                    {...AXIS_STYLE}
                    width={48}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={
                      <CustomChartTooltip
                        valueFormatters={{
                          total_txns: 'int',
                          fraud_rate_pct: 'pct',
                        }}
                      />
                    }
                  />
                  <Bar
                    yAxisId="tot"
                    dataKey="total_txns"
                    name="All Transactions"
                    fill="#334155"
                    radius={[3, 3, 0, 0]}
                    barSize={30}
                  />
                  <Line
                    yAxisId="rate"
                    type="monotone"
                    dataKey="fraud_rate_pct"
                    name="Fraud Rate %"
                    stroke={CHART_COLORS.amber}
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
