import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MapPin,
  PackageSearch,
  Sparkles,
  TableProperties,
  AlertTriangle,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  RefreshCw,
  Calendar,
  BarChart3,
  ExternalLink,
} from 'lucide-react';
import { useDashboard } from '../hooks/useDashboardContext';
import { formatUtcTimestamp } from '../utils/formatters';

const GITHUB_URL = 'https://github.com/TusharMis/HCL_Project';

const NAV_ITEMS = [
  { path: '/', label: 'Executive Overview', icon: LayoutDashboard },
  { path: '/regional', label: 'Regional & Category', icon: MapPin },
  { path: '/products', label: 'Product & Pareto', icon: PackageSearch },
  { path: '/segments', label: 'Segments & Forecast', icon: Sparkles },
  { path: '/orders', label: 'Order Explorer', icon: TableProperties },
  { path: '/alerts', label: 'Alerts & Data Audit', icon: AlertTriangle },
];

const PAGE_TITLES = {
  '/': 'Executive Commercial Overview',
  '/regional': 'Regional & Category Matrix',
  '/products': 'Product Portfolio & ABC Pareto',
  '/segments': 'ML Segmentation & Q1 2026 Forecast',
  '/orders': 'Order Explorer (600 Orders)',
  '/alerts': 'Margin Alerts, Data Quality & Insights',
};

function SidebarContent({ collapsed, setCollapsed, isMobile = false, onCloseMobile }) {
  return (
    <div className="flex h-full flex-col bg-[#080B11] text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-500/15 text-blue-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight text-slate-100">
                RetailPulse
              </div>
              <div className="truncate text-[11px] text-slate-500">
                FY 2025 Sales Intelligence
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-800/80 hover:text-slate-200 lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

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
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-3">
        {!collapsed || isMobile ? (
          <div className="rounded-lg border border-slate-800/80 bg-[#0E131D] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-300">FY 2025 Star Schema</span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                600 ORDERS
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              4 Regions · 4 Categories · 16 Products
            </p>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300"
            >
              <span>GitHub: HCL_Project</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        ) : (
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="flex justify-center py-1 text-blue-400 hover:text-blue-300"
            title="GitHub Repository"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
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
    regionFilter,
    setRegionFilter,
    categoryFilter,
    setCategoryFilter,
    resetFilters,
    filterOptions,
  } = useDashboard();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  const pageTitle = PAGE_TITLES[location.pathname] || 'RetailPulse';

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchInput.trim();
    navigate(q ? `/orders?search=${encodeURIComponent(q)}` : '/orders');
  };

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-100">
      <aside
        className={`hidden shrink-0 border-r border-slate-800/80 transition-all duration-200 lg:block ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} setCollapsed={setCollapsed} />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F17]/95 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-800 bg-[#111827] p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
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
                      healthError ? 'bg-red-400' : health?.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>Updated: {formatUtcTimestamp(health?.last_loaded_at)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search Order or Product..."
                  className="h-8 w-44 rounded-lg border border-slate-800 bg-[#111827] pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
                />
              </form>

              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-800 bg-[#111827] px-2.5 text-xs text-slate-200 outline-none"
                aria-label="Filter by region"
              >
                <option value="All">All Regions</option>
                {(filterOptions.regions || []).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-800 bg-[#111827] px-2.5 text-xs text-slate-200 outline-none"
                aria-label="Filter by category"
              >
                <option value="All">All Categories</option>
                {(filterOptions.categories || []).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111827] px-2.5 py-1 text-xs sm:flex">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <input
                  type="date"
                  value={dateRange.startDate}
                  onChange={(e) => setDateRange((p) => ({ ...p, startDate: e.target.value }))}
                  className="bg-transparent text-xs text-slate-200 outline-none"
                />
                <span className="text-slate-600">→</span>
                <input
                  type="date"
                  value={dateRange.endDate}
                  onChange={(e) => setDateRange((p) => ({ ...p, endDate: e.target.value }))}
                  className="bg-transparent text-xs text-slate-200 outline-none"
                />
              </div>

              {(regionFilter !== 'All' || categoryFilter !== 'All') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                >
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={triggerRefresh}
                disabled={refreshing}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111827] px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-blue-400 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        {healthError && (
          <div className="border-b border-red-500/25 bg-red-500/10 px-6 py-2.5 text-xs text-red-200">
            Backend connection issue: {healthError}. Start FastAPI on port 8000.
          </div>
        )}

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
