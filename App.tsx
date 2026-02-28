
import React, { Suspense } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import ErrorBoundary from './components/ErrorBoundary';
import RouteErrorFallback from './components/RouteErrorFallback';
import { AuthProvider } from './contexts/AuthContext';
import { SyncProvider } from './contexts/SyncContext';
import { seedDatabase } from './db';
import { useEffect } from 'react';

// ── Eager (must be available before auth resolves) ────────────────────────────
// Login and Layout are intentionally NOT lazy-loaded

// ── Lazy page imports — each route is its own JS chunk ────────────────────────
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const NoticeList = React.lazy(() => import('./pages/NoticeList'));
const NoticeDetail = React.lazy(() => import('./pages/NoticeDetail'));
const TaxpayerList = React.lazy(() => import('./pages/TaxpayerList'));
const TaxpayerDetail = React.lazy(() => import('./pages/TaxpayerDetail'));
const AuditLogViewer = React.lazy(() => import('./pages/AuditLogViewer'));
const AdminLayout = React.lazy(() => import('./pages/Admin/AdminLayout'));
const UsersView = React.lazy(() => import('./pages/Admin/UsersView'));
const ApprovalsView = React.lazy(() => import('./pages/Admin/ApprovalsView'));
const ConfigView = React.lazy(() => import('./pages/Admin/ConfigView'));
const AlertsView = React.lazy(() => import('./pages/Admin/AlertsView'));
const IntegrationView = React.lazy(() => import('./pages/Admin/IntegrationView'));
const MaintenanceView = React.lazy(() => import('./pages/Admin/MaintenanceView'));
const DataView = React.lazy(() => import('./pages/Admin/DataView'));
const Reports = React.lazy(() => import('./pages/Reports'));
const Reconciliation = React.lazy(() => import('./pages/Reconciliation'));
const CalendarView = React.lazy(() => import('./pages/CalendarView'));
const Returns = React.lazy(() => import('./pages/Returns'));
const TimeSheet = React.lazy(() => import('./pages/TimeSheet'));
const ClientStatus = React.lazy(() => import('./pages/ClientStatus'));
const Billing = React.lazy(() => import('./pages/Billing'));
const ReferenceLibrary = React.lazy(() => import('./pages/ReferenceLibrary'));
const LanSync = React.lazy(() => import('./pages/LanSync'));

import SkeletonPage from './components/SkeletonLoader';

// Helper: wraps a route element in a per-route ErrorBoundary
const SafeRoute = ({ element, name }: { element: React.ReactNode; name: string }) => (
  <ErrorBoundary fallback={<RouteErrorFallback routeName={name} />}>
    {element}
  </ErrorBoundary>
);

const AppRoutes: React.FC = () => {
  useEffect(() => {
    seedDatabase();
  }, []);

  return (
    <Suspense fallback={<SkeletonPage />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<SafeRoute name="Dashboard" element={<Dashboard />} />} />
        <Route path="/calendar" element={<SafeRoute name="Calendar" element={<CalendarView />} />} />
        <Route path="/notices" element={<SafeRoute name="Notice List" element={<NoticeList />} />} />
        <Route path="/notices/:id" element={<SafeRoute name="Notice Detail" element={<NoticeDetail />} />} />
        <Route path="/client-status" element={<SafeRoute name="Client Status" element={<ClientStatus />} />} />
        <Route path="/returns" element={<SafeRoute name="Returns" element={<Returns />} />} />
        <Route path="/timesheets" element={<SafeRoute name="Timesheets" element={<TimeSheet />} />} />
        <Route path="/billing" element={<SafeRoute name="Billing" element={<Billing />} />} />
        <Route path="/taxpayers" element={<SafeRoute name="Taxpayers" element={<TaxpayerList />} />} />
        <Route path="/taxpayers/:id" element={<SafeRoute name="Taxpayer Detail" element={<TaxpayerDetail />} />} />
        <Route path="/audit-logs" element={<SafeRoute name="Audit Logs" element={<AuditLogViewer />} />} />
        <Route path="/admin" element={<SafeRoute name="Settings Layout" element={<AdminLayout />} />}>
          <Route index element={<Navigate to="users" replace />} />
          <Route path="users" element={<SafeRoute name="Users" element={<UsersView />} />} />
          <Route path="approvals" element={<SafeRoute name="Approvals" element={<ApprovalsView />} />} />
          <Route path="config" element={<SafeRoute name="Configuration" element={<ConfigView />} />} />
          <Route path="alerts" element={<SafeRoute name="Alerts" element={<AlertsView />} />} />
          <Route path="integration" element={<SafeRoute name="API Integration" element={<IntegrationView />} />} />
          <Route path="maintenance" element={<SafeRoute name="Maintenance" element={<MaintenanceView />} />} />
          <Route path="data" element={<SafeRoute name="Data" element={<DataView />} />} />
        </Route>
        <Route path="/reports" element={<SafeRoute name="Reports" element={<Reports />} />} />
        <Route path="/reconciliation" element={<SafeRoute name="Reconciliation" element={<Reconciliation />} />} />
        <Route path="/references" element={<SafeRoute name="References" element={<ReferenceLibrary />} />} />
        <Route path="/lan-sync" element={<SafeRoute name="LAN Sync" element={<LanSync />} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

const App: React.FC = () => (
  <ErrorBoundary>
    <AuthProvider>
      <SyncProvider>
        <Router>
          <Layout>
            <AppRoutes />
          </Layout>
        </Router>
      </SyncProvider>
    </AuthProvider>
  </ErrorBoundary>
);

export default App;
