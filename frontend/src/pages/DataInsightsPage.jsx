import React from 'react';
import {
  BookOpen,
  Sparkles,
  Store,
  Clock,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  formatINRCompact,
  formatINRExact,
  formatNumber,
  formatPct,
} from '../utils/formatters';
import { Panel } from '../components/Panel';
import { ErrorState, LoadingState } from '../components/States';
import {
  AXIS_STYLE,
  CHART_COLORS,
  CustomChartTooltip,
} from '../charts/ChartTheme';

const DOCUMENTED_FINDINGS = [
  {
    id: 'F1',
    metric: '0.17% count · 2.59% value',
    title: 'Value Concentration vs Count',
    text: 'Fraud represents 0.17% of transactions by count (84 of 50,065) but accounts for 2.59% of total transaction value (₹51.95 L of ₹20.04 Cr).',
  },
  {
    id: 'F2',
    metric: '42.5% of fraud loss',
    title: 'Electronics Loss Leader',
    text: 'Electronics contributes 42.5% of total labelled fraud loss (₹22,07,288 across 20 transactions) due to high average ticket sizes.',
  },
  {
    id: 'F3',
    metric: '23.9% of fraud loss',
    title: 'Jewellery High-Ticket Exposure',
    text: 'Jewellery contributes 23.9% of fraud loss (₹12,41,491) from just 6 fraud transactions.',
  },
  {
    id: 'F4',
    metric: '25 fraud txns',
    title: 'Money Transfer Highest Count',
    text: 'Money Transfer has the highest labelled fraud transaction count (25 transactions, ₹10,44,722), reflecting rapid cash-out behavior.',
  },
  {
    id: 'F5',
    metric: '3.3× daytime rate',
    title: 'Nighttime Fraud Elevation',
    text: 'The 00:00–03:59 period exhibits a 3.3× higher fraud rate than daytime (0.396% vs 0.121%), holding 40% of all fraud across 17% of traffic.',
  },
  {
    id: 'F6',
    metric: '28 of 84 frauds (33.3%)',
    title: 'Midnight Window Concentration',
    text: 'The 23:50–00:10 window contains 28 of 84 labelled fraud transactions, driven by card-testing bursts straddling midnight.',
  },
  {
    id: 'F7',
    metric: '15.4× overall avg',
    title: 'Ticket Size Disparity',
    text: 'The average fraud ticket (₹61,844.18) is approximately 15.4 times the overall transaction average (₹4,003.20).',
  },
];

const RECOMMENDATIONS = [
  {
    priority: 'P1 · Automation',
    title: 'Prioritize high-risk alerts where R1 and R2 agree',
    detail:
      'Apply temporary blocks or step-up OTP when both R1 (High Amount) and R2 (Velocity) trigger. In the seed-42 synthetic evaluation, all 11 High-tier alerts were labelled fraud.',
  },
  {
    priority: 'P1 · Detection Gap',
    title: 'Improve detection of the first two transactions in card-testing bursts',
    detail:
      'R2 Velocity catches probes on the 3rd and 4th transaction (22 of 44 burst txns). Add a new-category or new-merchant rule within 2 minutes of a card-not-present probe.',
  },
  {
    priority: 'P2 · Control Point',
    title: 'Monitor the midnight transaction window (23:45–00:15)',
    detail:
      'Treat the midnight rollover window as a stricter control boundary with tighter velocity thresholds and step-up checks for high-value Electronics, Jewellery, Money Transfer, and Travel spend.',
  },
  {
    priority: 'P2 · Thresholding',
    title: 'Use category-aware thresholds everywhere',
    detail:
      'Switching from a global IQR fence (v1) to category-aware fences (v2) cut false positives by 88% (from 3,101 to 371) while preserving recall.',
  },
  {
    priority: 'P2 · Rule Tuning',
    title: 'Re-tune R3 before real-world deployment',
    detail:
      'Standalone R3 flags 865 transactions for 41 true frauds (4.7% precision). Keep R3 as a score multiplier (0.2) paired with R1/R2, or raise its night-time floor to category P95.',
  },
  {
    priority: 'P3 · Governance',
    title: 'Build an analyst feedback loop',
    detail:
      'Capture analyst disposition on Medium-tier alerts in FACT_FRAUD_ALERTS.is_confirmed_fraud to track weekly precision and build training labels for future supervised models.',
  },
  {
    priority: 'P3 · Operations',
    title: 'Monitor precision and recall drift',
    detail:
      'Re-run 02_fraud_rules_and_evaluation.py on new batches and trigger threshold review if recall drops >5 percentage points or precision drops >3 percentage points.',
  },
];

export default function DataInsightsPage() {
  const { data: overview, loading, error, refetch } = useApiQuery(
    () => api.getOverview({}),
    []
  );
  const { data: catData } = useApiQuery(() => api.getCategoryAnalytics({}), []);
  const { data: timeData } = useApiQuery(() => api.getTimePatterns({}), []);
  const { data: ruleData } = useApiQuery(
    () => api.getRulePerformance('COMBINED_ENGINE'),
    []
  );

  if (loading && !overview) return <LoadingState message="Loading analytical insights..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const kpis = overview?.kpis || {};
  const categories = (catData?.categories || []).filter((c) => c.fraud_count > 0);
  const midnight = timeData?.midnight_window || {};
  const nightVsDay = timeData?.night_vs_day || [];
  const rules = ruleData?.rules || [];
  const tiers = ruleData?.risk_tiers || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Analytical Insights &amp; Recommendations
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Synthesizing documented findings from <code className="text-slate-300">docs/04_insights_and_recommendations.md</code> alongside live dataset aggregations.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-slate-300">
            <BookOpen className="h-3 w-3 text-slate-400" />
            Documented Baseline (Seed 42)
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/12 px-2.5 py-1 text-blue-300">
            <Sparkles className="h-3 w-3" />
            Live Calculated Metrics
          </span>
        </div>
      </div>

      {/* Section 1: Key Discoveries (Documented Baseline) */}
      <Panel
        title="Key Discoveries (Documented Analysis)"
        subtitle="Core findings documented in docs/04_insights_and_recommendations.md"
        action={
          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
            Documented · Seed 42
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {DOCUMENTED_FINDINGS.map((f) => (
            <div
              key={f.id}
              className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-blue-400">
                  {f.id}
                </span>
                <span className="rounded bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                  {f.metric}
                </span>
              </div>
              <h3 className="mt-2 text-xs font-semibold text-slate-100">
                {f.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {f.text}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      {/* Section 2: Live Dynamically Calculated Insights vs Documented */}
      <Panel
        title="Live Dataset Verification"
        subtitle="Recalculated directly from scored_transactions.csv at request time"
        action={
          <span className="rounded border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-300">
            Live Calculated
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
            <div className="text-[11px] text-slate-400">Live Count vs Value Share</div>
            <div className="mt-1 tabular-nums text-sm font-semibold text-slate-100">
              {formatPct(kpis.fraud_rate_pct, 2)} count ·{' '}
              {formatPct(kpis.fraud_value_share_pct, 2)} value
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {formatNumber(kpis.labelled_fraud_count)} fraud /{' '}
              {formatNumber(kpis.total_transactions)} txns
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
            <div className="text-[11px] text-slate-400">Live Fraud Ticket Multiple</div>
            <div className="mt-1 tabular-nums text-sm font-semibold text-slate-100">
              {kpis.fraud_ticket_multiple}× overall average
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {formatINRExact(kpis.avg_fraud_ticket, 0)} vs{' '}
              {formatINRExact(kpis.avg_overall_ticket, 0)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
            <div className="text-[11px] text-slate-400">Live Midnight Window (23:50–00:10)</div>
            <div className="mt-1 tabular-nums text-sm font-semibold text-red-300">
              {midnight.window_fraud_count} of {midnight.total_fraud_count} frauds (
              {formatPct(midnight.window_fraud_share_pct, 1)})
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {formatNumber(midnight.window_txns)} txns ({formatPct(midnight.window_txn_share_pct, 2)} traffic)
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5">
            <div className="text-[11px] text-slate-400">Live Night vs Day Rate</div>
            <div className="mt-1 tabular-nums text-sm font-semibold text-amber-300">
              {timeData?.night_vs_day_multiple}× daytime fraud rate
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Night {formatPct(nightVsDay[0]?.fraud_rate_pct, 3)} vs Day{' '}
              {formatPct(nightVsDay[1]?.fraud_rate_pct, 3)}
            </div>
          </div>
        </div>
      </Panel>

      {/* Section 3: Merchant Risk Analysis + Temporal Fraud Analysis */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel
          title="Merchant Risk Analysis"
          subtitle="Category share of fraud loss vs fraud transaction count (live)"
          action={<Store className="h-4 w-4 text-blue-400" />}
        >
          <div className="h-64 w-full">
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
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis type="category" dataKey="category" {...AXIS_STYLE} width={108} />
                <Tooltip
                  content={
                    <CustomChartTooltip
                      valueFormatters={{ fraud_loss_share_pct: 'pct' }}
                    />
                  }
                />
                <Bar
                  dataKey="fraud_loss_share_pct"
                  name="Fraud Loss Share %"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                >
                  {categories.map((c, idx) => (
                    <Cell
                      key={c.category}
                      fill={idx === 0 ? CHART_COLORS.red : idx === 1 ? CHART_COLORS.amber : CHART_COLORS.blue}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-500">
                  <th className="py-1.5">Category</th>
                  <th className="py-1.5 text-right">Fraud Txns</th>
                  <th className="py-1.5 text-right">Fraud Loss</th>
                  <th className="py-1.5 text-right">Loss Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {categories.map((c) => (
                  <tr key={c.category}>
                    <td className="py-1.5 font-medium text-slate-200">{c.category}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-300">{c.fraud_count}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-200">{formatINRCompact(c.fraud_loss)}</td>
                    <td className="py-1.5 text-right tabular-nums text-blue-300">{formatPct(c.fraud_loss_share_pct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel
            title="Temporal Fraud Analysis"
            subtitle="Time-of-day exposure and card-testing burst dynamics"
            action={<Clock className="h-4 w-4 text-amber-400" />}
          >
            <div className="space-y-3 text-xs">
              {nightVsDay.map((p) => (
                <div
                  key={p.period}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0D131F] px-4 py-3"
                >
                  <div>
                    <div className="font-medium text-slate-200">{p.period}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {formatNumber(p.txn_count)} txns ({formatPct(p.txn_share_pct, 1)} traffic) ·{' '}
                      {p.fraud_count} frauds ({formatPct(p.fraud_share_pct, 1)} of fraud)
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums text-sm font-semibold text-slate-100">
                      {formatPct(p.fraud_rate_pct, 3)}
                    </div>
                    <div className="text-[11px] text-slate-500">fraud rate</div>
                  </div>
                </div>
              ))}
              <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-3.5 text-xs text-slate-300">
                <span className="font-semibold text-red-300">Burst Opener Blind Spot:</span>{' '}
                Of 11 injected 4-transaction bursts (44 rows), R2 Velocity caught the 22 transactions at positions 3 and 4. The 13 missed frauds in hour 23 are primarily the 1st and 2nd probe charges before the 3-in-10m threshold triggers.
              </div>
            </div>
          </Panel>

          <Panel
            title="Rule Effectiveness Summary"
            subtitle="Precision, recall, and tier precision from rule evaluation"
            action={<SlidersHorizontal className="h-4 w-4 text-emerald-400" />}
          >
            <div className="space-y-2.5 text-xs">
              {rules.map((r) => (
                <div
                  key={r.rule}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0D131F] px-3.5 py-2.5"
                >
                  <div>
                    <div className="font-medium text-slate-200">{r.display_name}</div>
                    <div className="text-[11px] text-slate-500">
                      Flagged: {formatNumber(r.flagged)} · TP: {r.TP} · FP: {r.FP}
                    </div>
                  </div>
                  <div className="flex gap-3 text-right tabular-nums">
                    <div>
                      <div className="text-slate-100 font-semibold">{formatPct(r.precision_pct, 1)}</div>
                      <div className="text-[10px] text-slate-500">Prec</div>
                    </div>
                    <div>
                      <div className="text-blue-300 font-semibold">{formatPct(r.recall_pct, 1)}</div>
                      <div className="text-[10px] text-slate-500">Recall</div>
                    </div>
                    <div>
                      <div className="text-amber-300 font-semibold">{formatPct(r.fpr_pct, 2)}</div>
                      <div className="text-[10px] text-slate-500">FPR</div>
                    </div>
                  </div>
                </div>
              ))}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {tiers.map((t) => (
                  <div
                    key={t.risk_level}
                    className="rounded-lg border border-slate-800 bg-[#0D131F] p-2.5 text-center"
                  >
                    <div className="text-[11px] font-medium text-slate-400">
                      {t.risk_level} Tier
                    </div>
                    <div className="mt-0.5 tabular-nums text-sm font-semibold text-slate-100">
                      {formatPct(t.precision_pct, 1)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {t.confirmed_fraud}/{t.alerts} fraud
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Section 4: Business Recommendations */}
      <Panel
        title="Actionable Business & Engineering Recommendations"
        subtitle="Operational roadmap from docs/04_insights_and_recommendations.md"
        action={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
      >
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {RECOMMENDATIONS.map((rec, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-800 bg-[#0D131F] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                  {rec.priority}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  #{i + 1}
                </span>
              </div>
              <h3 className="mt-2.5 text-xs font-semibold text-slate-100">
                {rec.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {rec.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200/90">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong>Synthetic Portfolio Caveat:</strong> All counts and rates above come from the seeded synthetic pipeline (84 labelled frauds across 50,065 cleaned rows). Precision and recall should be calibrated on historical live chargeback logs prior to production enforcement.
          </span>
        </div>
      </Panel>
    </div>
  );
}
