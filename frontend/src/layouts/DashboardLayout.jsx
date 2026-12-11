import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  SlidersHorizontal,
  TableProperties,
  ShieldAlert,
  Lightbulb,
  DatabaseZap,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Bell,
  RefreshCw,
  Calendar,
  User,
  ShieldCheck,
} from 'lucide-react';
import { useDashboard } from '../hooks/useDashboardContext';
import { formatUtcTimestamp } from '../utils/formatters';

const NAV_ITEMS = [
  { path: '/', label: 'Executive Overview', icon: LayoutDashboard },
  { path: '/analytics', label: 'Fraud Analytics', icon: TrendingUp },
  { path: '/rules', label: 'Rule Performance', icon: SlidersHorizontal },
  { path: '/transactions', label: 'Transaction Monitoring', icon: TableProperties },
  { path: '/investigation', label: 'Fraud Investigation', icon: ShieldAlert },
  { path: '/insights', label: 'Data Insights', icon: Lightbulb },
  { path: '/quality', label: 'Data Quality', icon: DatabaseZap },
];

const PAGE_TITLES = {
  '/': 'Executive Overview',
  '/analytics': 'Fraud Analytics',
  '/rules': 'Rule Performance',
  '/transactions': 'Transaction Monitoring',
  '/investigation': 'Fraud Investigation',
  '/insights': 'Data Insights',
  '/quality': 'Data Quality',
};

function SidebarContent({
  collapsed,
  setCollapsed,
  isMobile = false,
  onCloseMobile,
}) {
  return (
    <div className="flex h-full flex-col bg-[#080B11] text-slate-300">
      {/* Branding */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-500/15 text-blue-400">
            <ShieldCheck className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight text-slate-100">
                FraudSight
              </div>
              <div className="truncate text-[11px] text-slate-500">
                Transaction Intelligence
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-800/80 hover:text-slate-200 lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Nav Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={() => isMobile && onCloseMobile()}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'border border-blue-500/25 bg-blue-500/12 text-blue-400'
                    : 'border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && (
                <span className="truncate">{item.label}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="border-t border-slate-800/80 p-3">
        {!collapsed || isMobile ? (
          <div className="rounded-lg border border-slate-800/80 bg-[#0E131D] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-300">Dataset Mode</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                OFFLINE CSV
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Synthetic card portfolio · Seed 42 · Rules R1–R3 evaluation
            </p>
          </div>
        ) : (
          <div
            className="flex justify-center py-1 font-mono text-[10px] text-slate-500"
            title="Offline Synthetic CSV Dataset"
          >
            CSV
          </div>
        )}
      </div>
    </div>
  );
}

export function DashboardLayout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    health,
    healthError,
    refreshing,
    triggerRefresh,
    dateRange,
    setDateRange,
    resetDateRange,
    alertSummary,
    filterOptions,
  } = useDashboard();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  const pageTitle = PAGE_TITLES[location.pathname] || 'FraudSight';
  const totalUrgent = (alertSummary.high || 0) + (alertSummary.medium || 0);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      navigate('/transactions');
    } else {
      navigate(`/transactions?search=${encodeURIComponent(q)}`);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-800/80 transition-all duration-200 lg:block ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} setCollapsed={setCollapsed} />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-800">
            <SidebarContent
              collapsed={false}
              setCollapsed={setCollapsed}
              isMobile
              onCloseMobile={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F17]/95 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {/* Left: Mobile menu + Title */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-800 bg-[#111827] p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                  {pageTitle}
                </h1>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      healthError
                        ? 'bg-red-400'
                        : health?.status === 'ok'
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    Updated: {formatUtcTimestamp(health?.last_loaded_at)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Search, Date Range, Notifications, Refresh, Profile */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {/* Search */}
              <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search TXN or Card ID..."
                  className="h-8 w-48 rounded-lg border border-slate-800 bg-[#111827] pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none transition focus:border-blue-500/60 xl:w-56"
                />
              </form>

              {/* Date Range */}
              <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111827] px-2.5 py-1 text-xs sm:flex">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <input
                  type="date"
                  value={dateRange.startDate}
                  min={filterOptions.min_date || undefined}
                  max={dateRange.endDate || filterOptions.max_date || undefined}
                  onChange={(e) =>
                    setDateRange((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  className="bg-transparent text-xs text-slate-200 outline-none"
                  aria-label="Start date"
                />
                <span className="text-slate-600">→</span>
                <input
                  type="date"
                  value={dateRange.endDate}
                  min={dateRange.startDate || filterOptions.min_date || undefined}
                  max={filterOptions.max_date || undefined}
                  onChange={(e) =>
                    setDateRange((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  className="bg-transparent text-xs text-slate-200 outline-none"
                  aria-label="End date"
                />
                {(dateRange.startDate !== filterOptions.min_date ||
                  dateRange.endDate !== filterOptions.max_date) &&
                  filterOptions.min_date && (
                    <button
                      type="button"
                      onClick={resetDateRange}
                      className="ml-1 text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      Reset
                    </button>
                  )}
              </div>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#111827] text-slate-300 transition hover:border-slate-700 hover:text-slate-100"
                  aria-label="Alert notifications"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {totalUrgent > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                      {alertSummary.high || totalUrgent}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setNotifOpen(false)}
                    />
                    <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-slate-800 bg-[#111827] p-3.5 shadow-2xl">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="text-xs font-semibold text-slate-200">
                          Rule Alert Queue
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Synthetic Dataset
                        </span>
                      </div>
                      <div className="mt-2.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between rounded-lg bg-red-500/10 px-2.5 py-2 text-red-300">
                          <span>High Risk (R1 + R2)</span>
                          <span className="tabular-nums font-semibold">
                            {alertSummary.high}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-amber-500/10 px-2.5 py-2 text-amber-300">
                          <span>Medium Risk (Score ≥ 0.4)</span>
                          <span className="tabular-nums font-semibold">
                            {alertSummary.medium}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-2 text-emerald-300">
                          <span>Low Risk (R3 Only)</span>
                          <span className="tabular-nums font-semibold">
                            {alertSummary.low}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/investigation');
                        }}
                        className="mt-3 w-full rounded-lg border border-blue-500/30 bg-blue-500/15 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/25"
                      >
                        Open Investigation Queue
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Refresh */}
              <button
                type="button"
                onClick={triggerRefresh}
                disabled={refreshing}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111827] px-2.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
                title="Reload CSV datasets from disk"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-blue-400 ${refreshing ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              {/* Analyst Workspace Placeholder (No fake auth) */}
              <div
                className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-[#111827] px-2.5 py-1 xl:flex"
                title="Offline analytics workspace (no live authentication)"
              >
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-slate-400">
                  <User className="h-3 w-3" />
                </div>
                <div className="text-[11px] leading-tight">
                  <div className="font-medium text-slate-200">Fraud Analyst</div>
                  <div className="text-[10px] text-slate-500">Offline Demo</div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Global API Banner if Backend Unreachable */}
        {healthError && (
          <div className="border-b border-red-500/25 bg-red-500/10 px-6 py-2.5 text-xs text-red-200">
            Backend connection issue: {healthError}. Ensure FastAPI is running on{' '}
            <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
              http://127.0.0.1:8000
            </code>
            .
          </div>
        )}

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
