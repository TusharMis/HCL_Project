import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL !== undefined
    ? import.meta.env.VITE_API_BASE_URL
    : '';

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  });
  return out;
}

export const api = {
  getHealth: async () => (await client.get('/api/health')).data,
  refreshData: async () => (await client.post('/api/refresh')).data,
  getOverview: async (params) =>
    (await client.get('/api/overview', { params: cleanParams(params) })).data,
  getRegionalAnalytics: async (params) =>
    (await client.get('/api/analytics/regional', { params: cleanParams(params) })).data,
  getProductAnalytics: async (params) =>
    (await client.get('/api/analytics/products', { params: cleanParams(params) })).data,
  getSegmentsForecast: async () =>
    (await client.get('/api/analytics/segments')).data,
  getOrders: async (params) =>
    (await client.get('/api/orders', { params: cleanParams(params) })).data,
  getAlerts: async (params) =>
    (await client.get('/api/alerts', { params: cleanParams(params) })).data,
  getDataQuality: async () =>
    (await client.get('/api/data-quality')).data,
  getDocumentedInsights: async () =>
    (await client.get('/api/insights/documented')).data,
  getOrdersExportUrl: (params) => {
    const cleaned = cleanParams(params);
    const qs = new URLSearchParams(cleaned).toString();
    return `${API_BASE_URL}/api/export/orders${qs ? `?${qs}` : ''}`;
  },
};

export function extractApiError(err) {
  if (err?.response?.data?.detail) {
    return typeof err.response.data.detail === 'string'
      ? err.response.data.detail
      : JSON.stringify(err.response.data.detail);
  }
  if (err?.message) return err.message;
  return 'Unexpected error connecting to RetailPulse API.';
}
