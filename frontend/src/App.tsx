import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OfflineProvider } from './context/OfflineContext';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthPage } from './features/auth/AuthPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ProductsPage } from './features/products/ProductsPage';
import { StockLedgerPage } from './features/stock/StockLedgerPage';
import { SalesPage } from './features/sales/SalesPage';
import { PurchasesPage } from './features/purchases/PurchasesPage';
import { DealersPage } from './features/dealers/DealersPage';
import { TasksPage } from './features/tasks/TasksPage';
import { AlertsPage } from './features/notifications/AlertsPage';
import { AnalysisPage } from './features/analysis/AnalysisPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { FeedbackPage } from './features/feedback/FeedbackPage';
import { AdminFeedbackInboxPage } from './features/feedback/AdminFeedbackInboxPage';

function ProtectedRoutes() {
  const { user, loading, isManagerUp, sessionKey } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f7f5] dark:bg-[#060f0c]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-forest-200 border-t-forest-700 animate-spin" />
          <p className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">Loading Inventory App...</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
      <Route path="/admin/feedback" element={<AdminFeedbackInboxPage />} />
      <Route
        path="/"
        element={user ? <AppShell key={sessionKey} /> : <Navigate to="/login" replace />}
      >
        <Route index element={<DashboardPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="stock" element={<StockLedgerPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="dealers" element={<DealersPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="analysis" element={isManagerUp ? <AnalysisPage /> : <Navigate to="/" replace />} />
        <Route path="reports" element={isManagerUp ? <ReportsPage /> : <Navigate to="/" replace />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <OfflineProvider>
                <BrowserRouter>
                  <ProtectedRoutes />
                </BrowserRouter>
              </OfflineProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
