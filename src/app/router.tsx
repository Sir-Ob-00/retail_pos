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
import HomePage from '../features/home/pages/HomePage'
import { PosPage, SalesPage, SalesProvider } from '../features/sales'
import { SettingsPage, SettingsProvider, ThemeProvider } from '../features/settings'
import AuthLayout from '../layouts/AuthLayout'
import DashboardLayout from '../layouts/DashboardLayout'
import ModulePlaceholder from '../shared/ui/ModulePlaceholder'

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
                <ModulePlaceholder
                  title="Tills &amp; Sync Health"
                  description="Online till registration, device authorization tokens, and idempotent event sync health monitoring."
                  specSection="5 &amp; 6"
                />
              </DashboardLayout>
            }
          />

          {/* Catalogue & Stock Modules */}
          <Route
            path="/catalogue"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Product Catalogue"
                  description="Business-scoped products, barcode lookup, categories, units, and branch-specific price overrides."
                  specSection="3 &amp; 4"
                />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Stock Balances &amp; Ledger"
                  description="Immutable double-entry stock movement ledger, on-hand balances, and low-stock alerts."
                  specSection="4 &amp; 6"
                />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/transfers"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Inter-Branch Stock Transfers"
                  description="Multi-stage transfer workflows: Draft, Dispatched, and Received with shortfall exception tracking."
                  specSection="4 &amp; 8"
                />
              </DashboardLayout>
            }
          />

          {/* Administration & Reports Modules */}
          <Route
            path="/reports"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Reports &amp; Shift Reconciliation"
                  description="Consolidated sales summaries, cash reconciliation (float vs counted vs expected), and CSV exports."
                  specSection="7"
                />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Shops &amp; Branch Management"
                  description="Create and manage physical store branches within subscription plan capacity limits."
                  specSection="1 &amp; 3"
                />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Staff Roles &amp; Access Grants"
                  description="Invite team members, assign granular roles (Owner, Manager, Stockkeeper, Cashier), and configure branch access."
                  specSection="2 &amp; 3"
                />
              </DashboardLayout>
            }
          />
          <Route
            path="/subscriptions"
            element={
              <DashboardLayout>
                <ModulePlaceholder
                  title="Subscription &amp; Plan Entitlements"
                  description="Manage plan tier (1, 3, or 10 active shops), billing schedule, and feature entitlements."
                  specSection="1"
                />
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
