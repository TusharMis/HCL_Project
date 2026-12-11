import { useCallback, useEffect, useRef, useState } from 'react';
import { extractApiError } from '../services/api';
import { useDashboard } from './useDashboardContext';

export function useApiQuery(fetcher, deps = []) {
  const { refreshTick, healthError, reloadMetadata } = useDashboard();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const reqIdRef = useRef(0);

  const run = useCallback(async () => {
    const currentReq = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetcher();
      if (currentReq === reqIdRef.current) {
        setData(res);
        if (healthError) {
          reloadMetadata();
        }
      }
    } catch (err) {
      if (currentReq === reqIdRef.current) {
        setError(extractApiError(err));
      }
    } finally {
      if (currentReq === reqIdRef.current) {
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, refreshTick]);

  useEffect(() => {
    run();
  }, [run]);

  return { data, loading, error, refetch: run };
}
