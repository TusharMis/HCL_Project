import React from 'react';
import { AlertCircle, Database, RefreshCw } from 'lucide-react';

export function LoadingState({ message = 'Loading analytics data...' }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-800/80 bg-[#111827] p-8 text-center">
      <RefreshCw className="h-5 w-5 animate-spin text-blue-400" />
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}

export function ChartSkeleton({ height = 'h-64' }) {
  return (
    <div
      className={`${height} w-full animate-pulse rounded-lg bg-slate-800/40`}
    />
  );
}

export function EmptyState({
  title = 'No matching records',
  description = 'Adjust your active filters or date range to inspect transactions.',
  action,
}) {
  return (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-[#0F1623] p-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800/80 text-slate-400">
        <Database className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-medium text-slate-200">{title}</h3>
      <p className="max-w-md text-xs text-slate-400">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-xl border border-red-500/25 bg-red-500/5 p-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/15 text-red-400">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-medium text-red-200">
          Unable to load data
        </h3>
        <p className="max-w-lg text-xs text-red-300/80">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/20"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
