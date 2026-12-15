import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, extractApiError } from '../services/api';

const DashboardContext = createContext(null);

export function DashboardProvider({ children }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [dateRange, setDateRange] = useState({ startDate: '2025-01-01', endDate: '2025-12-31' });
  const [regionFilter, setRegionFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const loadHealth = useCallback(async () => {
    try {
      const res = await api.getHealth();
      setHealth(res);
      setHealthError('');
      if (res?.filter_options?.min_date && res?.filter_options?.max_date) {
        setDateRange((prev) => ({
          startDate: prev.startDate || res.filter_options.min_date,
          endDate: prev.endDate || res.filter_options.max_date,
        }));
      }
    } catch (err) {
      setHealthError(extractApiError(err));
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const triggerRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await api.refreshData();
      await loadHealth();
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setHealthError(extractApiError(err));
    } finally {
      setRefreshing(false);
    }
  }, [loadHealth]);

  const resetFilters = useCallback(() => {
    const minD = health?.filter_options?.min_date || '2025-01-01';
    const maxD = health?.filter_options?.max_date || '2025-12-31';
    setDateRange({ startDate: minD, endDate: maxD });
    setRegionFilter('All');
    setCategoryFilter('All');
  }, [health]);

  return (
    <DashboardContext.Provider
      value={{
        health,
        healthError,
        refreshing,
        refreshTick,
        triggerRefresh,
        reloadMetadata: loadHealth,
        dateRange,
        setDateRange,
        regionFilter,
        setRegionFilter,
        categoryFilter,
        setCategoryFilter,
        resetFilters,
        filterOptions: health?.filter_options || {},
        alertSummary: health?.alert_summary || { critical: 0, high: 0, medium: 0 },
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}
