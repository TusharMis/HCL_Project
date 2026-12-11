import React from 'react';
import { formatINRExact, formatNumber } from '../utils/formatters';

export const CHART_COLORS = {
  blue: '#3B82F6',
  blueSoft: '#60A5FA',
  red: '#EF4444',
  amber: '#F59E0B',
  green: '#10B981',
  slate: '#64748B',
  grid: '#1E293B',
  axis: '#94A3B8',
};

export const AXIS_STYLE = {
  tick: { fill: '#94A3B8', fontSize: 11 },
  axisLine: { stroke: '#1E293B' },
  tickLine: { stroke: '#1E293B' },
};

export function CustomChartTooltip({
  active,
  payload,
  label,
  valueFormatters = {},
}) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="rounded-lg border border-slate-700/80 bg-[#0B111D]/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      {label !== undefined && label !== null && (
        <div className="mb-1.5 border-b border-slate-800 pb-1 font-medium text-slate-200">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const key = entry.dataKey || entry.name;
          const formatter = valueFormatters[key];
          let displayVal = entry.value;
          if (formatter === 'inr') {
            displayVal = formatINRExact(entry.value, 2);
          } else if (formatter === 'pct') {
            displayVal = `${Number(entry.value).toFixed(2)}%`;
          } else if (formatter === 'int') {
            displayVal = formatNumber(entry.value);
          } else if (typeof formatter === 'function') {
            displayVal = formatter(entry.value, entry.payload);
          } else if (typeof entry.value === 'number') {
            displayVal = formatNumber(entry.value);
          }

          return (
            <div
              key={`${key}-${idx}`}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-400">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color || '#3B82F6' }}
                />
                {entry.name || key}
              </span>
              <span className="tabular-nums font-medium text-slate-100">
                {displayVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
