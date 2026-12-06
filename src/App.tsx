/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/src/components/common/ErrorBoundary';
import { ToastProvider } from '@/src/components/common/ToastProvider';
import { ProtectedRoute } from '@/src/components/common/ProtectedRoute';
import { AuthProvider } from '@/src/hooks/useAuth';
import { AppLayout } from '@/src/components/layout/AppLayout';

import LandingPage from '@/src/pages/LandingPage';
import LoginPage from '@/src/pages/LoginPage';
import RegisterPage from '@/src/pages/RegisterPage';
import ResetPasswordPage from '@/src/pages/ResetPasswordPage';
import SetupGuidePage from '@/src/pages/SetupGuidePage';

import DashboardPage from '@/src/pages/DashboardPage';
import ProductsPage from '@/src/pages/ProductsPage';
import CategoriesPage from '@/src/pages/CategoriesPage';
import InventoryPage from '@/src/pages/InventoryPage';
import SalesPage from '@/src/pages/SalesPage';
import PurchasesPage from '@/src/pages/PurchasesPage';
import CustomersPage from '@/src/pages/CustomersPage';
import SuppliersPage from '@/src/pages/SuppliersPage';
import PaymentsPage from '@/src/pages/PaymentsPage';
import ReportsPage from '@/src/pages/ReportsPage';
import NotificationsPage from '@/src/pages/NotificationsPage';
import SettingsPage from '@/src/pages/SettingsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/setup-guide" element={<SetupGuidePage />} />

              {/* Authenticated Business Workspace Routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/sales" element={<SalesPage />} />
                <Route path="/purchases" element={<PurchasesPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/payments" element={<PaymentsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
