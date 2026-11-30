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
import AuthLayout from '../layouts/AuthLayout'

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
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Index Route: Direct Login Screen */}
          <Route path="/" element={<IndexRoute />} />

          {/* Authenticated Retail Workspace Dashboard */}
          <Route path="/dashboard" element={<HomePage />} />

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
  )
}
