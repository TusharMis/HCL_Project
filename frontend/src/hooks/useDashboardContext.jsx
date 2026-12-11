import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, extractApiError } from '../services/api';

const DashboardContext = createContext(null);

export function DashboardProvider({ children }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: '',
  });
  const [alertSummary, setAlertSummary] = useState({
    high: 0,
    medium: 0,
    low: 0,
  });

  const loadMetadata = useCallback(async () => {
    try {
      setHealthError(null);
      const [h, alerts] = await Promise.all([
        api.getHealth(),
        api.getAlerts({ page: 1, page_size: 1 }).catch(() => null),
      ]);
      setHealth(h);
      if (h?.filter_options?.min_date && h?.filter_options?.max_date) {
        setDateRange((prev) =>
          prev.startDate || prev.endDate
            ? prev
            : {
                startDate: h.filter_options.min_date,
                endDate: h.filter_options.max_date,
              }
        );
      }
      if (alerts?.tiers) {
        const map = {};
        alerts.tiers.forEach((t) => {
          map[t.risk_level.toLowerCase()] = t.alert_count;
        });
        setAlertSummary({
          high: map.high || 0,
          medium: map.medium || 0,
          low: map.low || 0,
        });
      }
    } catch (err) {
      setHealthError(extractApiError(err));
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const triggerRefresh = useCallback(async () => {
    try {
      setRefreshing(true);
      await api.refreshData();
      await loadMetadata();
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setHealthError(extractApiError(err));
    } finally {
      setRefreshing(false);
    }
  }, [loadMetadata]);

  const resetDateRange = useCallback(() => {
    if (health?.filter_options?.min_date && health?.filter_options?.max_date) {
      setDateRange({
        startDate: health.filter_options.min_date,
        endDate: health.filter_options.max_date,
      });
    } else {
      setDateRange({ startDate: '', endDate: '' });
    }
  }, [health]);

  return (
    <DashboardContext.Provider
      value={{
        health,
        healthError,
        reloadMetadata: loadMetadata,
        refreshing,
        refreshTick,
        triggerRefresh,
        dateRange,
        setDateRange,
        resetDateRange,
        alertSummary,
        filterOptions: health?.filter_options || {
          min_date: '',
          max_date: '',
          categories: [],
          cities: [],
          risk_levels: ['High', 'Medium', 'Low', 'None'],
        },
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error('useDashboard must be used within DashboardProvider');
  }
  return ctx;
}
