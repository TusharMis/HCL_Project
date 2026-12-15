import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardProvider } from './hooks/useDashboardContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import OverviewPage from './pages/OverviewPage';
import RegionalAnalyticsPage from './pages/RegionalAnalyticsPage';
import ProductParetoPage from './pages/ProductParetoPage';
import SegmentsForecastPage from './pages/SegmentsForecastPage';
import OrdersExplorerPage from './pages/OrdersExplorerPage';
import AlertsQualityPage from './pages/AlertsQualityPage';

export function App() {
  return (
    <BrowserRouter>
      <DashboardProvider>
        <DashboardLayout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/regional" element={<RegionalAnalyticsPage />} />
            <Route path="/products" element={<ProductParetoPage />} />
            <Route path="/segments" element={<SegmentsForecastPage />} />
            <Route path="/orders" element={<OrdersExplorerPage />} />
            <Route path="/alerts" element={<AlertsQualityPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </DashboardLayout>
      </DashboardProvider>
    </BrowserRouter>
  );
}

export default App;
