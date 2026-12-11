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

  getFraudTrends: async (params) =>
    (await client.get('/api/analytics/fraud-trends', { params: cleanParams(params) })).data,

  getCategoryAnalytics: async (params) =>
    (await client.get('/api/analytics/category', { params: cleanParams(params) })).data,

  getHourlyAnalytics: async (params) =>
    (await client.get('/api/analytics/hourly', { params: cleanParams(params) })).data,

  getCityAnalytics: async (params) =>
    (await client.get('/api/analytics/city', { params: cleanParams(params) })).data,

  getTimePatterns: async (params) =>
    (await client.get('/api/analytics/time-patterns', { params: cleanParams(params) })).data,

  getRulePerformance: async (rule = 'COMBINED_ENGINE') =>
    (await client.get('/api/rules/performance', { params: { rule } })).data,

  getTransactions: async (params) =>
    (await client.get('/api/transactions', { params: cleanParams(params) })).data,

  getTransactionDetail: async (transactionId) =>
    (await client.get(`/api/transactions/${encodeURIComponent(transactionId)}`)).data,

  getAlerts: async (params) =>
    (await client.get('/api/alerts', { params: cleanParams(params) })).data,

  getAlertDetail: async (transactionId) =>
    (await client.get(`/api/alerts/${encodeURIComponent(transactionId)}`)).data,

  getCardTimeline: async (cardId) =>
    (await client.get(`/api/cards/${encodeURIComponent(cardId)}/timeline`)).data,

  getDataQuality: async () =>
    (await client.get('/api/data-quality')).data,

  getDocumentedInsights: async () =>
    (await client.get('/api/insights/documented')).data,

  getTransactionExportUrl: (params) => {
    const cleaned = cleanParams(params);
    const qs = new URLSearchParams(cleaned).toString();
    return `${API_BASE_URL}/api/export/transactions${qs ? `?${qs}` : ''}`;
  },
};

export function extractApiError(err) {
  if (err?.response?.data?.detail) {
    return typeof err.response.data.detail === 'string'
      ? err.response.data.detail
      : JSON.stringify(err.response.data.detail);
  }
  if (err?.message) return err.message;
  return 'Unexpected error connecting to FraudSight API.';
}
