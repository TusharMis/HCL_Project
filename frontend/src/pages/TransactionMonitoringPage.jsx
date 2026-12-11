import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Download,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';
import { useDashboard } from '../hooks/useDashboardContext';
import { useApiQuery } from '../hooks/useApiQuery';
import { formatINRExact, formatNumber } from '../utils/formatters';
import { Panel } from '../components/Panel';
import {
  FlagIndicator,
  FraudLabelBadge,
  RiskBadge,
} from '../components/RiskBadge';
import { EmptyState, ErrorState } from '../components/States';
import { TransactionDetailDrawer } from '../components/TransactionDetailDrawer';

export default function TransactionMonitoringPage() {
  const { dateRange, filterOptions, resetDateRange } = useDashboard();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [riskLevel, setRiskLevel] = useState('all');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [txnDate, setTxnDate] = useState('');
  const [flaggedFilter, setFlaggedFilter] = useState('all');
  const [sortBy, setSortBy] = useState('txn_ts');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedTxnId, setSelectedTxnId] = useState(null);

  useEffect(() => {
    const urlQ = searchParams.get('search') || '';
    if (urlQ !== search) {
      setSearch(urlQ);
      setDebouncedSearch(urlQ);
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const queryParams = useMemo(() => {
    const start = txnDate || dateRange.startDate || undefined;
    const end = txnDate || dateRange.endDate || undefined;
    return {
      search: debouncedSearch.trim() || undefined,
      risk_level: riskLevel !== 'all' ? riskLevel : undefined,
      merchant_category: category !== 'all' ? category : undefined,
      city: city !== 'all' ? city : undefined,
      start_date: start,
      end_date: end,
      flagged_only:
        flaggedFilter === 'flagged'
          ? true
          : flaggedFilter === 'unflagged'
            ? false
            : undefined,
      sort_by: sortBy,
      sort_dir: sortDir,
      page,
      page_size: pageSize,
    };
  }, [
    debouncedSearch,
    riskLevel,
    category,
    city,
    txnDate,
    dateRange.startDate,
    dateRange.endDate,
    flaggedFilter,
    sortBy,
    sortDir,
    page,
    pageSize,
  ]);

  const { data, loading, error, refetch } = useApiQuery(
    () => api.getTransactions(queryParams),
    [queryParams]
  );

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSearchParams({});
    setRiskLevel('all');
    setCategory('all');
    setCity('all');
    setTxnDate('');
    setFlaggedFilter('all');
    setSortBy('txn_ts');
    setSortDir('desc');
    setPage(1);
    resetDateRange();
  };

  const handleExportCsv = () => {
    const url = api.getTransactionExportUrl({
      ...queryParams,
      page: undefined,
      page_size: undefined,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = data?.total_pages || 1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">
            Transaction Monitoring
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Server-paginated ledger of scored transactions from <code className="text-slate-300">scored_transactions.csv</code>. Click any row for full rule diagnostics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3.5 text-xs font-medium text-blue-300 transition hover:bg-blue-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          Export Filtered CSV
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Transaction ID or Card ID..."
              className="h-9 w-full rounded-lg border border-slate-800 bg-[#0B0F17] pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <select
            value={riskLevel}
            onChange={(e) => {
              setRiskLevel(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
            aria-label="Filter by risk level"
          >
            <option value="all">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
            <option value="None">Unflagged (None)</option>
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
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
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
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
            value={flaggedFilter}
            onChange={(e) => {
              setFlaggedFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-200 outline-none focus:border-blue-500/60"
            aria-label="Filter by combined engine flag"
          >
            <option value="all">All Engine States</option>
            <option value="flagged">Engine Flagged Only</option>
            <option value="unflagged">Unflagged Only</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={txnDate}
              min={filterOptions.min_date || undefined}
              max={filterOptions.max_date || undefined}
              onChange={(e) => {
                setTxnDate(e.target.value);
                setPage(1);
              }}
              title="Filter exact transaction date"
              className="h-9 flex-1 rounded-lg border border-slate-800 bg-[#0B0F17] px-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
              aria-label="Exact transaction date"
            />
            <button
              type="button"
              onClick={resetFilters}
              title="Reset all filters"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700 hover:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table Panel */}
      <Panel
        title="Scored Transactions"
        subtitle={
          loading
            ? 'Loading transactions...'
            : `Showing ${formatNumber(items.length)} of ${formatNumber(total)} matching transactions`
        }
        action={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Sort:</span>
            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [sb, sd] = e.target.value.split(':');
                setSortBy(sb);
                setSortDir(sd);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-800 bg-[#0B0F17] px-2 text-xs text-slate-200 outline-none"
            >
              <option value="txn_ts:desc">Date (Newest)</option>
              <option value="txn_ts:asc">Date (Oldest)</option>
              <option value="amount:desc">Amount (High → Low)</option>
              <option value="amount:asc">Amount (Low → High)</option>
              <option value="risk_score:desc">Risk Score (High → Low)</option>
              <option value="risk_score:asc">Risk Score (Low → High)</option>
            </select>
          </div>
        }
      >
        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !loading && items.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="No records matched your current search or filter criteria."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1140px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Transaction ID</th>
                    <th className="px-2.5 py-2.5 font-medium">Card ID</th>
                    <th className="px-2.5 py-2.5 font-medium">Category</th>
                    <th className="px-2.5 py-2.5 font-medium">City</th>
                    <th className="px-2.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('txn_ts')}
                        className="inline-flex items-center gap-1 hover:text-slate-200"
                      >
                        Timestamp
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-2.5 py-2.5 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="inline-flex items-center gap-1 hover:text-slate-200"
                      >
                        Amount
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-2.5 py-2.5 font-medium">Risk Level</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('risk_score')}
                        className="inline-flex items-center gap-1 hover:text-slate-200"
                      >
                        Score
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-2 py-2.5 text-center font-medium">R1</th>
                    <th className="px-2 py-2.5 text-center font-medium">R2</th>
                    <th className="px-2 py-2.5 text-center font-medium">R3</th>
                    <th className="px-2 py-2.5 text-center font-medium">Combined</th>
                    <th className="pl-2.5 py-2.5 font-medium">Ground Truth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {items.map((row) => (
                    <tr
                      key={row.transaction_id}
                      onClick={() => setSelectedTxnId(row.transaction_id)}
                      className="cursor-pointer transition hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 pr-3 font-mono font-medium text-blue-300">
                        {row.transaction_id}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-slate-300">
                        {row.card_id}
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-200">
                        {row.merchant_category}
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-400">
                        {row.city}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-[11px] text-slate-400">
                        {row.txn_ts}
                      </td>
                      <td className="px-2.5 py-2.5 text-right tabular-nums font-medium text-slate-100">
                        {formatINRExact(row.amount, 2)}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <RiskBadge level={row.risk_level} />
                      </td>
                      <td className="px-2.5 py-2.5 text-right tabular-nums font-mono text-slate-200">
                        {Number(row.risk_score).toFixed(2)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <FlagIndicator active={row.r1_high_amount} label="R1" />
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <FlagIndicator active={row.r2_velocity} label="R2" />
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <FlagIndicator active={row.r3_odd_hour_or_shift} label="R3" />
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <FlagIndicator active={row.combined_flag} label="Flag" />
                      </td>
                      <td className="pl-2.5 py-2.5">
                        <FraudLabelBadge isFraud={row.is_fraud} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 rounded border border-slate-800 bg-[#0B0F17] px-2 text-xs text-slate-200 outline-none"
                >
                  {[15, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <span className="ml-2">
                  Page <strong className="text-slate-200">{data?.page || 1}</strong> of{' '}
                  <strong className="text-slate-200">{formatNumber(totalPages)}</strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] px-2.5 text-xs text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>

      {/* Transaction Detail Drawer */}
      <TransactionDetailDrawer
        transactionId={selectedTxnId}
        onClose={() => setSelectedTxnId(null)}
      />
    </div>
  );
}
