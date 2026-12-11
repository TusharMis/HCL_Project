import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldAlert,
  Search,
  ChevronLeft,
  ChevronRight,
  Info,
  CreditCard,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { api, extractApiError } from '../services/api';
import { useDashboard } from '../hooks/useDashboardContext';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  formatGapSeconds,
  formatINRCompact,
  formatINRExact,
  formatNumber,
  formatPct,
} from '../utils/formatters';
import { Panel } from '../components/Panel';
import { FraudLabelBadge, RiskBadge } from '../components/RiskBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { AXIS_STYLE, CHART_COLORS } from '../charts/ChartTheme';

export default function FraudInvestigationPage() {
  const { dateRange, filterOptions } = useDashboard();
  const [searchParams] = useSearchParams();

  const [tierFilter, setTierFilter] = useState('all');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedAlertId, setSelectedAlertId] = useState(
    searchParams.get('txn') || null
  );

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const queryParams = useMemo(
    () => ({
      risk_level: tierFilter,
      merchant_category: category !== 'all' ? category : undefined,
      city: city !== 'all' ? city : undefined,
      start_date: dateRange.startDate || undefined,
      end_date: dateRange.endDate || undefined,
      search: search.trim() || undefined,
      page,
      page_size: 20,
    }),
    [tierFilter, category, city, dateRange.startDate, dateRange.endDate, search, page]
  );

  const { data, loading, error, refetch } = useApiQuery(
    () => api.getAlerts(queryParams),
    [queryParams]
  );

  // Auto-select first alert if none selected yet
  useEffect(() => {
    if (!selectedAlertId && data?.items?.length) {
      setSelectedAlertId(data.items[0].transaction_id);
    }
  }, [data, selectedAlertId]);

  useEffect(() => {
    if (!selectedAlertId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    api
      .getAlertDetail(selectedAlertId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err) => {
        if (!cancelled) setDetailError(extractApiError(err));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAlertId]);

  if (loading && !data) return <LoadingState message="Loading fraud alert investigation queue..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const tiers = data?.tiers || [];
  const items = data?.items || [];
  const totalPages = data?.total_pages || 1;

  const tierStyles = {
    High: {
      title: 'HIGH RISK',
      subtitle: 'R1 & R2 both fire (Score ≥ 0.8)',
      border: 'border-red-500/30',
      activeRing: 'ring-1 ring-red-400/60 bg-red-500/10',
      accent: 'text-red-400',
    },
    Medium: {
      title: 'MEDIUM RISK',
      subtitle: 'One major rule fires (Score 0.4–0.6)',
      border: 'border-amber-500/30',
      activeRing: 'ring-1 ring-amber-400/60 bg-amber-500/10',
      accent: 'text-amber-400',
    },
    Low: {
      title: 'LOW RISK',
      subtitle: 'R3 Odd Hour/Shift only (Score 0.2)',
      border: 'border-emerald-500/30',
      activeRing: 'ring-1 ring-emerald-400/60 bg-emerald-500/10',
      accent: 'text-emerald-400',
    },
  };

  const timelineChartData = (detail?.card_history || []).map((t, idx) => ({
    idx: idx + 1,
    txn_ts: t.txn_ts,
    short_ts: t.txn_ts ? t.txn_ts.slice(5, 16) : '',
    amount: t.amount,
    risk_level: t.risk_level,
    is_fraud: t.is_fraud,
    transaction_id: t.transaction_id,
    merchant_category: t.merchant_category,
    is_selected: t.transaction_id === selectedAlertId,
  }));

  return (
    <div className="space-y-5">
      {/* Header + Observed High Tier Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Fraud Alert Investigation Workspace
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Alert triage powered by <code className="text-slate-300">flagged_transactions.csv</code> and <code className="text-slate-300">fraud_alerts_long.csv</code>. Offline investigation prototype only.
          </p>
        </div>

        <div className="max-w-xl rounded-lg border border-blue-500/25 bg-blue-500/8 px-3.5 py-2 text-xs text-slate-300">
          <div className="flex items-center gap-1.5 font-medium text-blue-300">
            <Info className="h-3.5 w-3.5 shrink-0" />
            Observed Synthetic Dataset Result — High Tier
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            In this synthetic dataset, the High tier (where R1 and R2 both fire) contains 11 alerts and all 11 are labelled fraud (100% observed precision, not a guaranteed real-world accuracy).
          </p>
        </div>
      </div>

      {/* Three Alert Tier Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {tiers.map((tier) => {
          const st = tierStyles[tier.risk_level] || tierStyles.Low;
          const active = tierFilter === tier.risk_level;
          return (
            <button
              key={tier.risk_level}
              type="button"
              onClick={() => {
                setTierFilter(active ? 'all' : tier.risk_level);
                setPage(1);
              }}
              className={`rounded-xl border ${st.border} bg-[#111827] p-4 text-left transition hover:border-slate-600 ${
                active ? st.activeRing : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className={`text-xs font-semibold tracking-wider ${st.accent}`}>
                    {st.title}
                  </span>
                  <p className="text-[11px] text-slate-400">{st.subtitle}</p>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  {active ? 'Filtered' : 'Click to filter'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-500">Alerts</div>
                  <div className="mt-0.5 tabular-nums font-semibold text-slate-100">
                    {formatNumber(tier.alert_count)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Fraud Labels</div>
                  <div className="mt-0.5 tabular-nums font-semibold text-red-300">
                    {formatNumber(tier.fraud_count)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Precision</div>
                  <div className="mt-0.5 tabular-nums font-semibold text-emerald-300">
                    {formatPct(tier.precision_pct, 1)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Total Amount</div>
                  <div className="mt-0.5 tabular-nums font-semibold text-slate-200">
                    {formatINRCompact(tier.total_amount)}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/90 bg-[#111827] p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search alert TXN ID or Card ID..."
            className="h-8 w-full rounded-lg border border-slate-800 bg-[#0B0F17] pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
          />
        </div>

        <select
          value={tierFilter}
          onChange={(e) => {
            setTierFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none"
        >
          <option value="all">All Alert Tiers</option>
          <option value="High">High Risk</option>
          <option value="Medium">Medium Risk</option>
          <option value="Low">Low Risk</option>
        </select>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none"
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
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none"
        >
          <option value="all">All Cities</option>
          {(filterOptions.cities || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split Workspace: Alert Queue + Investigation Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Alert Investigation Table */}
        <Panel
          className="xl:col-span-7"
          title="Alert Investigation Queue"
          subtitle={`${formatNumber(data?.total || 0)} alerts matching current filter`}
        >
          {items.length === 0 ? (
            <EmptyState
              title="No alerts match filters"
              description="Clear category, city, or tier filters to inspect flagged alerts."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 pr-2.5 font-medium">Transaction ID</th>
                      <th className="px-2 py-2 font-medium">Card ID</th>
                      <th className="px-2 py-2 text-right font-medium">Amount</th>
                      <th className="px-2 py-2 font-medium">Category</th>
                      <th className="px-2 py-2 font-medium">City</th>
                      <th className="px-2 py-2 font-medium">Timestamp</th>
                      <th className="px-2 py-2 text-right font-medium">Score</th>
                      <th className="px-2 py-2 font-medium">Risk</th>
                      <th className="px-2 py-2 font-medium">Triggered Rules</th>
                      <th className="pl-2 py-2 font-medium">Label</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {items.map((row) => {
                      const isSel = row.transaction_id === selectedAlertId;
                      return (
                        <tr
                          key={row.transaction_id}
                          onClick={() => setSelectedAlertId(row.transaction_id)}
                          className={`cursor-pointer transition ${
                            isSel ? 'bg-blue-500/12' : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 pr-2.5 font-mono font-medium text-blue-300">
                            {row.transaction_id}
                          </td>
                          <td className="px-2 py-2.5 font-mono text-slate-300">
                            {row.card_id}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums font-medium text-slate-100">
                            {formatINRExact(row.amount, 0)}
                          </td>
                          <td className="px-2 py-2.5 text-slate-300">
                            {row.merchant_category}
                          </td>
                          <td className="px-2 py-2.5 text-slate-400">{row.city}</td>
                          <td className="px-2 py-2.5 font-mono text-[11px] text-slate-400">
                            {row.txn_ts}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums font-mono text-slate-200">
                            {Number(row.risk_score).toFixed(2)}
                          </td>
                          <td className="px-2 py-2.5">
                            <RiskBadge level={row.risk_level} />
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {(row.triggered_rules || []).map((tr) => (
                                <span
                                  key={tr.rule_name}
                                  className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                                >
                                  {tr.rule_name.split('_')[0]}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="pl-2 py-2.5">
                            <FraudLabelBadge isFraud={row.is_fraud} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                <span>
                  Page <strong className="text-slate-200">{data?.page || 1}</strong> of{' '}
                  <strong className="text-slate-200">{formatNumber(totalPages)}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-7 items-center gap-1 rounded border border-slate-800 bg-[#0B0F17] px-2 text-xs text-slate-300 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-7 items-center gap-1 rounded border border-slate-800 bg-[#0B0F17] px-2 text-xs text-slate-300 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </Panel>

        {/* Detailed Investigation Panel */}
        <Panel
          className="xl:col-span-5"
          title="Case Investigation Panel"
          subtitle={
            selectedAlertId
              ? `Inspecting alert ${selectedAlertId} & cardholder timeline`
              : 'Select an alert from the queue'
          }
          action={
            selectedAlertId && (
              <button
                type="button"
                onClick={() => setSelectedAlertId(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 xl:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            )
          }
        >
          {!selectedAlertId ? (
            <EmptyState
              title="No alert selected"
              description="Click any alert row to examine triggered rules, risk explanations, and cardholder transaction history."
            />
          ) : detailLoading ? (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-lg bg-slate-800/40" />
              <div className="h-48 animate-pulse rounded-lg bg-slate-800/40" />
            </div>
          ) : detailError ? (
            <ErrorState message={detailError} />
          ) : detail ? (
            <div className="space-y-4">
              {/* Alert Summary */}
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-blue-400" />
                    <span className="font-mono text-sm font-semibold text-slate-100">
                      {detail.alert.transaction_id}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <RiskBadge level={detail.alert.risk_level} />
                    <FraudLabelBadge isFraud={detail.alert.is_fraud} />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <div className="text-slate-500">Amount</div>
                    <div className="mt-0.5 tabular-nums font-semibold text-slate-100">
                      {formatINRExact(detail.alert.amount, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Merchant</div>
                    <div className="mt-0.5 font-medium text-slate-200">
                      {detail.alert.merchant_name}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">City · Category</div>
                    <div className="mt-0.5 text-slate-300">
                      {detail.alert.city} · {detail.alert.merchant_category}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Timestamp</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-300">
                      {detail.alert.txn_ts}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Prev Gap</div>
                    <div className="mt-0.5 tabular-nums text-slate-200">
                      {formatGapSeconds(detail.alert.gap_seconds)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">10m Card Count</div>
                    <div className="mt-0.5 tabular-nums text-slate-200">
                      {detail.alert.txn_count_10m} txns
                    </div>
                  </div>
                </div>
              </div>

              {/* Risk Explanation */}
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Rule Trigger &amp; Risk Explanation
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(detail.triggered_rules || []).map((r) => (
                    <span
                      key={r.rule_name}
                      className="rounded border border-blue-500/30 bg-blue-500/12 px-2 py-0.5 font-mono text-[11px] text-blue-300"
                    >
                      {r.rule_name} (wt {r.rule_weight})
                    </span>
                  ))}
                </div>
                <ul className="mt-2.5 space-y-1 text-xs text-slate-400">
                  {(detail.explanations || []).map((ex, i) => (
                    <li key={i}>• {ex}</li>
                  ))}
                </ul>
              </div>

              {/* Card Profile + Visual Timeline */}
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <CreditCard className="h-3.5 w-3.5 text-blue-400" />
                    Card {detail.card_summary.card_id} Timeline
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {detail.card_summary.card_tier} · Home:{' '}
                    {detail.card_summary.home_city} ·{' '}
                    {detail.card_summary.total_transactions} txns (
                    {detail.card_summary.labelled_fraud_count} fraud)
                  </div>
                </div>

                <div className="mt-3 h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                      <XAxis
                        type="number"
                        dataKey="idx"
                        name="Sequence"
                        {...AXIS_STYLE}
                        allowDecimals={false}
                      />
                      <YAxis
                        type="number"
                        dataKey="amount"
                        name="Amount"
                        {...AXIS_STYLE}
                        width={54}
                        tickFormatter={(v) => formatINRCompact(v)}
                      />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3', stroke: '#475569' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const p = payload[0].payload;
                          return (
                            <div className="rounded-lg border border-slate-700 bg-[#0B111D] p-2.5 text-xs shadow-xl">
                              <div className="font-mono font-semibold text-slate-200">
                                {p.transaction_id}
                              </div>
                              <div className="text-slate-400">{p.txn_ts}</div>
                              <div className="mt-1 tabular-nums text-slate-100">
                                {formatINRExact(p.amount, 2)} · {p.merchant_category}
                              </div>
                              <div className="mt-1 text-[11px] text-slate-300">
                                Risk: {p.risk_level} · Fraud: {p.is_fraud === 1 ? 'Yes' : 'No'}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Scatter data={timelineChartData} name="Card Transactions">
                        {timelineChartData.map((entry) => {
                          const color =
                            entry.risk_level === 'High'
                              ? CHART_COLORS.red
                              : entry.risk_level === 'Medium'
                                ? CHART_COLORS.amber
                                : entry.risk_level === 'Low'
                                  ? CHART_COLORS.green
                                  : '#64748B';
                          return (
                            <Cell
                              key={entry.transaction_id}
                              fill={color}
                              stroke={entry.is_selected ? '#FFFFFF' : 'none'}
                              strokeWidth={entry.is_selected ? 2 : 0}
                            />
                          );
                        })}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Related Card Transactions Table */}
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Related Card Transactions ({detail.card_history.length})
                </div>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-500">
                        <th className="py-1.5 pr-2">Timestamp</th>
                        <th className="px-1.5 py-1.5">Category</th>
                        <th className="px-1.5 py-1.5">City</th>
                        <th className="px-1.5 py-1.5 text-right">Amount</th>
                        <th className="px-1.5 py-1.5 text-right">Gap</th>
                        <th className="pl-1.5 py-1.5">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {detail.card_history.map((h) => {
                        const isCurr = h.transaction_id === selectedAlertId;
                        return (
                          <tr
                            key={h.transaction_id}
                            onClick={() => setSelectedAlertId(h.transaction_id)}
                            className={`cursor-pointer ${
                              isCurr ? 'bg-blue-500/15' : 'hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-1.5 pr-2 font-mono text-slate-300">
                              {h.txn_ts}
                            </td>
                            <td className="px-1.5 py-1.5 text-slate-300">
                              {h.merchant_category}
                            </td>
                            <td className="px-1.5 py-1.5 text-slate-400">{h.city}</td>
                            <td className="px-1.5 py-1.5 text-right tabular-nums text-slate-100">
                              {formatINRExact(h.amount, 0)}
                            </td>
                            <td className="px-1.5 py-1.5 text-right tabular-nums text-slate-400">
                              {formatGapSeconds(h.gap_seconds)}
                            </td>
                            <td className="pl-1.5 py-1.5">
                              <RiskBadge level={h.risk_level} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
