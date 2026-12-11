import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardProvider } from './hooks/useDashboardContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import OverviewPage from './pages/OverviewPage';
import FraudAnalyticsPage from './pages/FraudAnalyticsPage';
import RulePerformancePage from './pages/RulePerformancePage';
import TransactionMonitoringPage from './pages/TransactionMonitoringPage';
import FraudInvestigationPage from './pages/FraudInvestigationPage';
import DataInsightsPage from './pages/DataInsightsPage';
import DataQualityPage from './pages/DataQualityPage';

export function App() {
  return (
    <BrowserRouter>
      <DashboardProvider>
        <DashboardLayout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/analytics" element={<FraudAnalyticsPage />} />
            <Route path="/rules" element={<RulePerformancePage />} />
            <Route path="/transactions" element={<TransactionMonitoringPage />} />
            <Route path="/investigation" element={<FraudInvestigationPage />} />
            <Route path="/insights" element={<DataInsightsPage />} />
            <Route path="/quality" element={<DataQualityPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </DashboardLayout>
      </DashboardProvider>
    </BrowserRouter>
  );
}

export default App;
