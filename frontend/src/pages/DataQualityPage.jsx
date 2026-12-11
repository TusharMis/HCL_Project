import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Database,
  ShieldCheck,
  Terminal,
  CopyCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { formatINRExact, formatNumber, formatPct } from '../utils/formatters';
import { KpiCard } from '../components/KpiCard';
import { Panel } from '../components/Panel';
import { EmptyState, ErrorState, LoadingState } from '../components/States';

export default function DataQualityPage() {
  const [activeLog, setActiveLog] = useState('cleaning');
  const { data, loading, error, refetch } = useApiQuery(
    () => api.getDataQuality(),
    []
  );

  if (loading && !data) return <LoadingState message="Reading data quality logs and reconciliation..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data || !data.available || !data.summary) {
    return (
      <EmptyState
        title="Data quality report unavailable"
        description="Run python src/01_data_generator_and_cleaning.py --seed 42 to generate logs/data_quality_summary.json and cleaning logs."
      />
    );
  }

  const s = data.summary;
  const checks = data.checks || [];
  const recon = data.reconciliation;

  const issueRows = [
    {
      issue: 'Unparseable timestamps',
      count: s.unparseable_timestamp_rows,
      treatment: 'Strict %Y-%m-%d %H:%M:%S parse; refuses to drop fraud rows',
    },
    {
      issue: 'Null merchant_category',
      count: `${s.null_category_rows} (${s.null_category_recovered} recovered)`,
      treatment: 'Recovered 100% from dim_merchant.csv master lookup',
    },
    {
      issue: 'Null city',
      count: `${s.null_city_rows} (${s.null_city_fraud_rows} fraud)`,
      treatment: "Imputed to 'Unknown' and retained; Rule 3 ignores Unknown",
    },
    {
      issue: 'Exact duplicates (same ID & fields)',
      count: s.exact_duplicate_rows_removed,
      treatment: 'Removed duplicates, keeping first occurrence (0 fraud duplicated)',
    },
    {
      issue: 'Same transaction_id conflicts',
      count: s.duplicate_id_conflicts,
      treatment: 'Checked and logged separately',
    },
    {
      issue: 'Invalid amounts (≤ 0 or null)',
      count: s.invalid_amount_rows_removed,
      treatment: 'Removed on legitimate rows only; invariant blocks fraud loss',
    },
    {
      issue: 'Rapid repeats (≤ 60s, same card/amt/cat)',
      count: `${s.rapid_repeat_rows_kept_flagged} (${s.rapid_repeat_fraud_rows} fraud)`,
      treatment: 'Retained and flagged (is_rapid_repeat = 1), never deleted',
    },
    {
      issue: `Global IQR amount outliers (> ${formatINRExact(s.iqr_upper_fence_inr, 2)})`,
      count: `${formatNumber(s.iqr_outlier_rows)} (${s.iqr_outlier_fraud_rows} fraud)`,
      treatment: 'Retained and flagged (amount_outlier_iqr = 1)',
    },
    {
      issue: 'Midnight-crossing 10-min pairs',
      count: `${s.midnight_crossing_pairs_10min} (${s.midnight_crossing_pairs_fraud} fraud)`,
      treatment: 'Verified across 00:00:00 boundary using full datetimes',
    },
  ];

  const logLines =
    activeLog === 'cleaning'
      ? data.cleaning_log_lines || []
      : data.rule_evaluation_log_lines || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Data Quality &amp; Pipeline Integrity
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Reconciliation and validation telemetry from <code className="text-slate-300">logs/data_quality_summary.json</code>, <code className="text-slate-300">cleaning_log.txt</code>, and <code className="text-slate-300">rule_evaluation_log.txt</code>.
          </p>
        </div>

        {s.fraud_rows_lost === 0 ? (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Zero Labelled Fraud Transactions Lost ({s.raw_fraud_rows} → {s.clean_fraud_rows})
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300">
            <XCircle className="h-4 w-4" />
            Warning: {s.fraud_rows_lost} Labelled Fraud Rows Lost
          </div>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Raw Transaction Count"
          value={formatNumber(s.raw_rows)}
          subtext={`${s.raw_fraud_rows} labelled fraud (${formatPct(s.fraud_rate_pct_raw, 4)})`}
          icon={Database}
          tone="default"
        />
        <KpiCard
          label="Cleaned Transaction Count"
          value={formatNumber(s.clean_rows)}
          subtext={`${s.clean_fraud_rows} labelled fraud (${formatPct(s.fraud_rate_pct_clean, 4)})`}
          icon={CheckCircle2}
          tone="accent"
        />
        <KpiCard
          label="Duplicates Removed"
          value={formatNumber(s.exact_duplicate_rows_removed)}
          subtext={`${s.duplicate_id_conflicts} conflicts · ${s.fraud_rows_among_duplicates} fraud dups`}
          icon={CopyCheck}
          tone="default"
        />
        <KpiCard
          label="Missing Values Handled"
          value={formatNumber((s.null_category_recovered || 0) + (s.null_city_rows || 0))}
          subtext={`${s.null_category_recovered}/${s.null_category_rows} cat recovered · ${s.null_city_rows} city→Unknown`}
          icon={AlertTriangle}
          tone="warning"
        />
        <KpiCard
          label="Fraud Rows Lost"
          value={formatNumber(s.fraud_rows_lost)}
          subtext="Enforced by Step 11 invariant"
          icon={ShieldCheck}
          tone={s.fraud_rows_lost === 0 ? 'success' : 'danger'}
        />
      </div>

      {/* Verification Checks + Row Reconciliation */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel
          className="lg:col-span-6"
          title="Automated Pipeline Checks"
          subtitle="Statuses parsed directly from logs and JSON summary (no inferred PASS states)"
        >
          {checks.length === 0 ? (
            <EmptyState
              title="No verification checks found in logs"
              description="Pipeline log files were missing or contained no check lines."
            />
          ) : (
            <div className="space-y-2.5">
              {checks.map((chk, idx) => {
                const isPass = chk.status === 'PASS';
                const isFail = chk.status === 'FAIL';
                return (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-[#0D131F] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200">{chk.check}</div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {chk.source} · {chk.detail}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        isPass
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : isFail
                            ? 'border-red-500/30 bg-red-500/10 text-red-300'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Row-Count & Fraud Preservation Reconciliation"
          subtitle="Raw ingestion through cleaning to rule engine output"
        >
          <div className="space-y-3 text-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2">Pipeline Stage</th>
                    <th className="py-2 text-right">Rows</th>
                    <th className="py-2 text-right">Labelled Fraud</th>
                    <th className="py-2 text-right">Fraud Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  <tr>
                    <td className="py-2.5 text-slate-200">Raw (`transactions_raw.csv`)</td>
                    <td className="py-2.5 text-right tabular-nums text-slate-200">{formatNumber(s.raw_rows)}</td>
                    <td className="py-2.5 text-right tabular-nums text-red-300">{formatNumber(s.raw_fraud_rows)}</td>
                    <td className="py-2.5 text-right tabular-nums text-slate-400">{formatPct(s.fraud_rate_pct_raw, 4)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Less exact duplicates</td>
                    <td className="py-2.5 text-right tabular-nums text-amber-300">−{formatNumber(s.exact_duplicate_rows_removed)}</td>
                    <td className="py-2.5 text-right tabular-nums text-slate-400">{s.fraud_rows_among_duplicates}</td>
                    <td className="py-2.5 text-right text-slate-600">—</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Less invalid amounts (≤ 0)</td>
                    <td className="py-2.5 text-right tabular-nums text-amber-300">−{formatNumber(s.invalid_amount_rows_removed)}</td>
                    <td className="py-2.5 text-right tabular-nums text-slate-400">0</td>
                    <td className="py-2.5 text-right text-slate-600">—</td>
                  </tr>
                  <tr className="bg-blue-500/5 font-semibold">
                    <td className="py-2.5 text-slate-100">Cleaned (`fact_transactions.csv`)</td>
                    <td className="py-2.5 text-right tabular-nums text-blue-300">{formatNumber(s.clean_rows)}</td>
                    <td className="py-2.5 text-right tabular-nums text-emerald-300">{formatNumber(s.clean_fraud_rows)}</td>
                    <td className="py-2.5 text-right tabular-nums text-slate-200">{formatPct(s.fraud_rate_pct_clean, 4)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {recon && (
              <div className="rounded-lg border border-slate-800 bg-[#0D131F] p-3">
                <div className="font-medium text-slate-300">
                  Flag vs Label Reconciliation (`flag_vs_label_reconciliation.csv`)
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Engine Flagged:</span>{' '}
                    <strong className="text-slate-200">{formatNumber(recon.engine_flagged)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">TP:</span>{' '}
                    <strong className="text-emerald-300">{formatNumber(recon.flagged_and_fraud_TP)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">FP:</span>{' '}
                    <strong className="text-amber-300">{formatNumber(recon.flagged_not_fraud_FP)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">FN (Missed):</span>{' '}
                    <strong className="text-red-300">{formatNumber(recon.fraud_missed_FN)}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Cleaning Summary Table */}
      <Panel
        title="Cleaning & Anomaly Handling Summary"
        subtitle="Issue counts and deterministic treatments logged during Step 1–11"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-4 font-medium">Data Quality Dimension</th>
                <th className="px-3 py-2 font-medium">Observed Count</th>
                <th className="pl-3 py-2 font-medium">Treatment &amp; Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {issueRows.map((row) => (
                <tr key={row.issue} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{row.issue}</td>
                  <td className="px-3 py-2.5 tabular-nums font-mono text-blue-300">
                    {row.count}
                  </td>
                  <td className="pl-3 py-2.5 text-slate-400">{row.treatment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Raw Log Viewer */}
      <Panel
        title="Pipeline Execution Logs"
        subtitle="Direct output from Python cleaning and rule evaluation runs"
        action={
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B0F17] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveLog('cleaning')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                activeLog === 'cleaning'
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              cleaning_log.txt
            </button>
            <button
              type="button"
              onClick={() => setActiveLog('rules')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                activeLog === 'rules'
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              rule_evaluation_log.txt
            </button>
          </div>
        }
      >
        <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800 bg-[#070A10] p-4 font-mono text-[11px] leading-relaxed text-slate-300">
          <div className="mb-2 flex items-center gap-1.5 text-slate-500">
            <Terminal className="h-3.5 w-3.5" />
            <span>
              logs/{activeLog === 'cleaning' ? 'cleaning_log.txt' : 'rule_evaluation_log.txt'}
            </span>
          </div>
          {logLines.length === 0 ? (
            <span className="text-slate-500">Log file unavailable.</span>
          ) : (
            logLines.map((line, i) => (
              <div key={i} className="whitespace-pre-wrap">
                {line}
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
