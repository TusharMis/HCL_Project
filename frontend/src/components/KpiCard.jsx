import React from 'react';

export function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'default',
  badge,
}) {
  const toneBorder = {
    default: 'border-slate-800/90',
    danger: 'border-red-500/25',
    warning: 'border-amber-500/25',
    success: 'border-emerald-500/25',
    accent: 'border-blue-500/25',
  };

  const iconTone = {
    default: 'text-slate-400 bg-slate-800/80 border-slate-700/60',
    danger: 'text-red-400 bg-red-500/10 border-red-500/20',
    warning: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    success: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    accent: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  };

  return (
    <div
      className={`rounded-xl border ${toneBorder[tone] || toneBorder.default} bg-[#111827] p-4 transition-colors hover:border-slate-700`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-slate-400">
          {label}
        </span>
        {Icon && (
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconTone[tone] || iconTone.default}`}
          >
            <Icon className="h-3.5 w-3.5" />
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="tabular-nums text-xl font-semibold tracking-tight text-slate-100">
          {value}
        </span>
        {badge && (
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
            {badge}
          </span>
        )}
      </div>

      {subtext && (
        <p className="mt-1.5 truncate text-xs text-slate-400">{subtext}</p>
      )}
    </div>
  );
}
