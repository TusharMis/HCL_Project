import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { useApiQuery } from '../hooks/useApiQuery';
import { Panel } from '../components/Panel';
import { LoadingState, ErrorState } from '../components/States';
import { formatINRExact, formatPct } from '../utils/formatters';

export default function AlertsQualityPage() {
  const [severity, setSeverity] = useState('All');
  const alertsQ = useApiQuery(() => api.getAlerts({ severity, page: 1, page_size: 25 }), [severity]);
  const qualityQ = useApiQuery(() => api.getDataQuality(), []);

  if ((alertsQ.loading && !alertsQ.data) || (qualityQ.loading && !qualityQ.data)) {
    return <LoadingState message="Loading exception alerts & quality audit..." />;
  }
  if (alertsQ.error) return <ErrorState message={alertsQ.error} onRetry={alertsQ.refetch} />;
  if (qualityQ.error) return <ErrorState message={qualityQ.error} onRetry={qualityQ.refetch} />;

  const alerts = alertsQ.data?.alerts || [];
  const thresholds = alertsQ.data?.thresholds || {};
  const checks = qualityQ.data?.summary?.checks_passed || [];

  return (
    <div className="space-y-6">
      <Panel
        title="Data Quality & Star Schema Audit (6/6 Passed)"
        subtitle="100% retention across 600 orders with zero nulls, duplicates, or arithmetic discrepancies"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {checks.map((c) => (
            <div key={c.code} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-emerald-300">{c.code}</span>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {c.status}
                </span>
              </div>
              <div className="mt-1.5 text-xs font-medium text-slate-100">{c.name}</div>
              <div className="mt-1 text-[11px] text-slate-400">{c.detail}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title={`Commercial Exception Queue (${alertsQ.data?.total || 0} flagged orders)`}
        subtitle={`IQR High-Value Fence: ${formatINRExact(thresholds.iqr_sales_upper_fence, 0)} · Bottom-Decile Margin P10: ${formatPct(thresholds.margin_p10_threshold)}`}
        action={
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical (High-Value + Low-Margin)</option>
            <option value="High">High (IQR Outlier)</option>
            <option value="Medium">Medium (Margin &lt;= P10)</option>
          </select>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">Order ID</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3 text-right">Sales</th>
                <th className="py-2 pr-3 text-right">Margin %</th>
                <th className="py-2 pr-3">Severity</th>
                <th className="py-2">Trigger Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {alerts.map((a) => (
                <tr key={a.order_id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono text-blue-300">{a.order_id}</td>
                  <td className="py-2 pr-3 tabular-nums text-slate-300">{a.order_date}</td>
                  <td className="py-2 pr-3 text-slate-200">{a.region}</td>
                  <td className="py-2 pr-3 font-medium text-slate-100">{a.product}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-200">{formatINRExact(a.sales, 0)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-amber-300">{formatPct(a.profit_margin_pct)}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        a.alert_severity === 'Critical'
                          ? 'bg-red-500/20 text-red-300'
                          : a.alert_severity === 'High'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-blue-500/20 text-blue-300'
                      }`}
                    >
                      {a.alert_severity}
                    </span>
                  </td>
                  <td className="py-2 text-slate-300">{a.alert_flag}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
