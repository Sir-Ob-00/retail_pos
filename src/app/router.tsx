import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/auth/context/AuthContext'
import { useAuth } from '../features/auth/context/useAuth'
import AcceptInvitePage from '../features/auth/pages/AcceptInvitePage'
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage'
import LoginPage from '../features/auth/pages/LoginPage'
import MfaChallengePage from '../features/auth/pages/MfaChallengePage'
import RegisterPage from '../features/auth/pages/RegisterPage'
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage'
import TenantSelectPage from '../features/auth/pages/TenantSelectPage'
import BranchesPage from '../features/branches/pages/BranchesPage'
import CataloguePage from '../features/catalogue/pages/CataloguePage'
import HomePage from '../features/home/pages/HomePage'
import InventoryPage from '../features/inventory/pages/InventoryPage'
import TransfersPage from '../features/inventory/pages/TransfersPage'
import ReportsPage from '../features/reports/pages/ReportsPage'
import { PosPage, SalesPage, SalesProvider } from '../features/sales'
import { SettingsPage, SettingsProvider, ThemeProvider } from '../features/settings'
import StaffPage from '../features/staff/pages/StaffPage'
import SubscriptionsPage from '../features/subscriptions/pages/SubscriptionsPage'
import TillsPage from '../features/tills/pages/TillsPage'
import AuthLayout from '../layouts/AuthLayout'
import DashboardLayout from '../layouts/DashboardLayout'

/**
 * Root index route component:
 * When the user is authenticated, navigating to the index ('/') smoothly redirects
 * to their active retail workspace dashboard ('/dashboard').
 * Otherwise, the index screen directly presents the Login screen.
 */
function IndexRoute() {
  const { isAuthenticated } = useAuth()

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <AuthLayout>
      <LoginPage />
    </AuthLayout>
  )
}

export default function AppRouter() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <SalesProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
          {/* Index Route: Direct Login Screen */}
          <Route path="/" element={<IndexRoute />} />

          {/* Authenticated Retail Workspace Dashboard */}
          <Route
            path="/dashboard"
            element={
              <DashboardLayout>
                <HomePage />
              </DashboardLayout>
            }
          />

          {/* Operations Modules */}
          <Route
            path="/pos"
            element={
              <DashboardLayout>
                <PosPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/sales"
            element={
              <DashboardLayout>
                <SalesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/tills"
            element={
              <DashboardLayout>
                <TillsPage />
              </DashboardLayout>
            }
          />

          {/* Catalogue & Stock Modules */}
          <Route
            path="/catalogue"
            element={
              <DashboardLayout>
                <CataloguePage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory"
            element={
              <DashboardLayout>
                <InventoryPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/transfers"
            element={
              <DashboardLayout>
                <TransfersPage />
              </DashboardLayout>
            }
          />

          {/* Administration & Reports Modules */}
          <Route
            path="/reports"
            element={
              <DashboardLayout>
                <ReportsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches"
            element={
              <DashboardLayout>
                <BranchesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff"
            element={
              <DashboardLayout>
                <StaffPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/subscriptions"
            element={
              <DashboardLayout>
                <SubscriptionsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/settings"
            element={
              <DashboardLayout>
                <SettingsPage />
              </DashboardLayout>
            }
          />

          {/* Authentication Routes */}
          <Route
            path="/auth/register"
            element={
              <AuthLayout>
                <RegisterPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/forgot-password"
            element={
              <AuthLayout>
                <ForgotPasswordPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/reset-password"
            element={
              <AuthLayout>
                <ResetPasswordPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/mfa"
            element={
              <AuthLayout>
                <MfaChallengePage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/invite"
            element={
              <AuthLayout>
                <AcceptInvitePage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/select-tenant"
            element={
              <AuthLayout>
                <TenantSelectPage />
              </AuthLayout>
            }
          />

          {/* Aliases & Redirects */}
          <Route path="/auth/login" element={<Navigate to="/" replace />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/register" element={<Navigate to="/auth/register" replace />} />

          {/* Catch-all fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </SalesProvider>
      </SettingsProvider>
    </ThemeProvider>
  )
}
