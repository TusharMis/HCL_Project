import React from 'react';

export function RiskBadge({ level }) {
  const normalized = level || 'None';
  const styles = {
    High: 'bg-red-500/12 text-red-400 border-red-500/30',
    Medium: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
    Low: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30',
    None: 'bg-slate-800/80 text-slate-400 border-slate-700/70',
    Unflagged: 'bg-slate-800/80 text-slate-400 border-slate-700/70',
  };

  const label = normalized === 'None' ? 'Unflagged' : normalized;
  const cls = styles[normalized] || styles.None;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tracking-tight ${cls}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          normalized === 'High'
            ? 'bg-red-400'
            : normalized === 'Medium'
              ? 'bg-amber-400'
              : normalized === 'Low'
                ? 'bg-emerald-400'
                : 'bg-slate-500'
        }`}
      />
      {label}
    </span>
  );
}

export function FraudLabelBadge({ isFraud }) {
  if (Number(isFraud) === 1) {
    return (
      <span className="inline-flex items-center rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-300">
        Labelled Fraud
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-slate-700/70 bg-slate-800/60 px-2 py-0.5 text-xs font-medium text-slate-400">
      Legitimate
    </span>
  );
}

export function FlagIndicator({ active, label = 'Flagged' }) {
  if (Number(active) === 1) {
    return (
      <span className="inline-flex items-center rounded border border-blue-500/30 bg-blue-500/12 px-1.5 py-0.5 text-[11px] font-medium text-blue-300">
        {label}
      </span>
    );
  }
  return <span className="text-xs text-slate-600">—</span>;
}
