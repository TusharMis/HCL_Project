import React, { useState } from 'react';
import {
  Target,
  Crosshair,
  Gauge,
  AlertOctagon,
  Flag,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { formatNumber, formatPct } from '../utils/formatters';
import { KpiCard } from '../components/KpiCard';
import { Panel } from '../components/Panel';
import { ErrorState, LoadingState } from '../components/States';
import {
  AXIS_STYLE,
  CHART_COLORS,
  CustomChartTooltip,
} from '../charts/ChartTheme';

const RULE_TABS = [
  { id: 'COMBINED_ENGINE', label: 'Combined Engine' },
  { id: 'R1_HIGH_AMOUNT', label: 'R1 High Amount' },
  { id: 'R2_VELOCITY', label: 'R2 Velocity' },
  { id: 'R3_ODD_HOUR_OR_SHIFT', label: 'R3 Odd Hour or Shift' },
];

export default function RulePerformancePage() {
  const [selectedRule, setSelectedRule] = useState('COMBINED_ENGINE');

  const { data, loading, error, refetch } = useApiQuery(
    () => api.getRulePerformance(selectedRule),
    [selectedRule]
  );

  if (loading && !data) return <LoadingState message="Loading rule evaluation metrics..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const { selected_rule: sel, rules, baseline_v1: baselineV1 } = data;

  const chartData = rules.map((r) => ({
    name: r.display_name.replace(' or Shift', ''),
    rule: r.rule,
    precision_pct: r.precision_pct,
    recall_pct: r.recall_pct,
    f1: r.f1,
    fpr_pct: r.fpr_pct,
    TP: r.TP,
    FP: r.FP,
  }));

  const v1Combined = (baselineV1 || []).find((b) =>
    String(b.rule).includes('COMBINED_ENGINE')
  );
  const v2Combined = rules.find((r) => r.rule === 'COMBINED_ENGINE');

  return (
    <div className="space-y-6">
      {/* Header + Rule Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Fraud Rule Engine Performance
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Unsupervised rule evaluation against ground-truth <code className="text-slate-300">is_fraud</code> from <code className="text-slate-300">rule_performance_metrics.csv</code>.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-[#111827] p-1">
          {RULE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedRule(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedRule === tab.id
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Rule Formula Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/90 bg-[#111827] px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-100">
              {sel.display_name}
            </span>
            <code className="rounded bg-[#0B0F17] px-2 py-0.5 font-mono text-xs text-blue-300">
              {sel.formula}
            </code>
          </div>
          <p className="mt-1 text-xs text-slate-400">{sel.description}</p>
        </div>

        {/* Highlighted Project Finding */}
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Key Trade-off Finding
          </div>
          <p className="mt-0.5 text-[11px] text-slate-300">
            R2 Velocity achieves <span className="font-semibold text-emerald-300">66.7% precision</span> (0.02% FPR), while Combined Engine achieves <span className="font-semibold text-blue-300">65.5% recall</span>.
          </p>
        </div>
      </div>

      {/* 5 KPI Cards for Selected Rule */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Precision"
          value={formatPct(sel.precision_pct, 2)}
          subtext={`${formatNumber(sel.TP)} TP / ${formatNumber(sel.flagged)} flagged`}
          icon={Crosshair}
          tone="accent"
        />
        <KpiCard
          label="Recall"
          value={formatPct(sel.recall_pct, 2)}
          subtext={`${formatNumber(sel.TP)} caught of ${formatNumber(sel.TP + sel.FN)} fraud`}
          icon={Target}
          tone="success"
        />
        <KpiCard
          label="F1 Score"
          value={Number(sel.f1).toFixed(4)}
          subtext="Harmonic mean of P & R"
          icon={Gauge}
          tone="default"
        />
        <KpiCard
          label="False Positive Rate"
          value={formatPct(sel.fpr_pct, 3)}
          subtext={`${formatNumber(sel.FP)} false positives`}
          icon={AlertOctagon}
          tone="warning"
        />
        <KpiCard
          label="Total Flagged Transactions"
          value={formatNumber(sel.flagged)}
          subtext={`${formatNumber(sel.FN)} missed (FN)`}
          icon={Flag}
          tone="default"
        />
      </div>

      {/* Confusion Matrix + Baseline v1->v2 Improvement + Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 5. Confusion Matrix */}
        <Panel
          className="lg:col-span-5"
          title={`Confusion Matrix — ${sel.display_name}`}
          subtitle="Evaluated against ground-truth is_fraud"
        >
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-medium text-slate-400">
              <div />
              <div>Predicted: Fraud (1)</div>
              <div>Predicted: Legit (0)</div>
            </div>

            <div className="grid grid-cols-3 items-stretch gap-2">
              <div className="flex items-center justify-end pr-2 text-right text-xs font-medium text-slate-400">
                Actual: Fraud (1)
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                <div className="text-[11px] font-medium text-emerald-300">
                  True Positive (TP)
                </div>
                <div className="mt-1 tabular-nums text-xl font-semibold text-slate-100">
                  {formatNumber(sel.TP)}
                </div>
              </div>
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-center">
                <div className="text-[11px] font-medium text-red-300">
                  False Negative (FN)
                </div>
                <div className="mt-1 tabular-nums text-xl font-semibold text-slate-100">
                  {formatNumber(sel.FN)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 items-stretch gap-2">
              <div className="flex items-center justify-end pr-2 text-right text-xs font-medium text-slate-400">
                Actual: Legit (0)
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-center">
                <div className="text-[11px] font-medium text-amber-300">
                  False Positive (FP)
                </div>
                <div className="mt-1 tabular-nums text-xl font-semibold text-slate-100">
                  {formatNumber(sel.FP)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/80 bg-[#0D131F] p-3 text-center">
                <div className="text-[11px] font-medium text-slate-400">
                  True Negative (TN)
                </div>
                <div className="mt-1 tabular-nums text-xl font-semibold text-slate-200">
                  {formatNumber(sel.TN)}
                </div>
              </div>
            </div>

            {v1Combined && v2Combined && (
              <div className="mt-3 rounded-lg border border-slate-800 bg-[#0D131F] p-3 text-xs">
                <div className="font-medium text-slate-300">
                  Category-Aware Fence Impact (v1 Global → v2 Category)
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-slate-400">
                  <span>
                    v1 FP: <strong className="text-red-300">{formatNumber(v1Combined.FP)}</strong> ({(v1Combined.false_positive_rate * 100).toFixed(2)}% FPR)
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span>
                    v2 FP: <strong className="text-emerald-300">{formatNumber(v2Combined.FP)}</strong> ({v2Combined.fpr_pct}% FPR · −88% false positives)
                  </span>
                </div>
              </div>
            )}
          </div>
        </Panel>

        {/* 1. Precision vs Recall Comparison */}
        <Panel
          className="lg:col-span-7"
          title="1. Precision vs Recall Comparison"
          subtitle="Percentage precision and recall across individual rules and the combined engine"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" {...AXIS_STYLE} />
                <YAxis {...AXIS_STYLE} width={44} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  content={
                    <CustomChartTooltip
                      valueFormatters={{
                        precision_pct: 'pct',
                        recall_pct: 'pct',
                      }}
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12, color: '#94A3B8' }} />
                <Bar
                  dataKey="precision_pct"
                  name="Precision (%)"
                  fill={CHART_COLORS.blue}
                  radius={[4, 4, 0, 0]}
                  barSize={26}
                />
                <Bar
                  dataKey="recall_pct"
                  name="Recall (%)"
                  fill={CHART_COLORS.green}
                  radius={[4, 4, 0, 0]}
                  barSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 2: F1 Score, FPR, Flagged TP vs FP */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel
          title="2. F1 Score Comparison"
          subtitle="Balance of precision and recall"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" {...AXIS_STYLE} />
                <YAxis {...AXIS_STYLE} width={40} domain={[0, 0.5]} />
                <Tooltip
                  content={
                    <CustomChartTooltip
                      valueFormatters={{
                        f1: (v) => Number(v).toFixed(4),
                      }}
                    />
                  }
                />
                <Bar dataKey="f1" name="F1 Score" fill={CHART_COLORS.blue} radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="3. False Positive Rate (%)"
          subtitle="Share of legitimate traffic wrongly alerted"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" {...AXIS_STYLE} />
                <YAxis {...AXIS_STYLE} width={44} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  content={
                    <CustomChartTooltip
                      valueFormatters={{
                        fpr_pct: 'pct',
                      }}
                    />
                  }
                />
                <Bar dataKey="fpr_pct" name="FPR (%)" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="4. Rule-Wise Flagged Breakdown"
          subtitle="True Positives vs False Positives"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" {...AXIS_STYLE} />
                <YAxis {...AXIS_STYLE} width={40} />
                <Tooltip
                  content={
                    <CustomChartTooltip
                      valueFormatters={{ TP: 'int', FP: 'int' }}
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12, color: '#94A3B8' }} />
                <Bar dataKey="TP" name="True Positive" stackId="a" fill={CHART_COLORS.green} barSize={30} />
                <Bar dataKey="FP" name="False Positive" stackId="a" fill={CHART_COLORS.red} radius={[4, 4, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Detailed Comparison Table */}
      <Panel
        title="Rule Comparison Table"
        subtitle="Exact metrics from outputs/rule_performance_metrics.csv"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Rule</th>
                <th className="px-3 py-2.5 text-right font-medium">Flagged</th>
                <th className="px-3 py-2.5 text-right font-medium">TP</th>
                <th className="px-3 py-2.5 text-right font-medium">FP</th>
                <th className="px-3 py-2.5 text-right font-medium">FN</th>
                <th className="px-3 py-2.5 text-right font-medium">TN</th>
                <th className="px-3 py-2.5 text-right font-medium">Precision</th>
                <th className="px-3 py-2.5 text-right font-medium">Recall</th>
                <th className="px-3 py-2.5 text-right font-medium">F1</th>
                <th className="pl-3 py-2.5 text-right font-medium">FPR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rules.map((r) => {
                const isSelected = r.rule === selectedRule;
                return (
                  <tr
                    key={r.rule}
                    onClick={() => setSelectedRule(r.rule)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-blue-500/10 text-slate-100'
                        : 'text-slate-300 hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 pr-4 font-medium">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isSelected ? 'bg-blue-400' : 'bg-slate-600'
                          }`}
                        />
                        <span>{r.display_name}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          ({r.rule})
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.flagged)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-400 font-medium">{formatNumber(r.TP)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-amber-400">{formatNumber(r.FP)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-red-400">{formatNumber(r.FN)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-400">{formatNumber(r.TN)}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-medium">{formatPct(r.precision_pct, 2)}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-medium">{formatPct(r.recall_pct, 2)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{Number(r.f1).toFixed(4)}</td>
                    <td className="pl-3 py-3 text-right tabular-nums">{formatPct(r.fpr_pct, 3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
