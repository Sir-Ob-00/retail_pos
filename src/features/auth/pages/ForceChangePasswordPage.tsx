import React, { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { LockIcon } from '../../../shared/ui/icons'
import { isMembershipUsable } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'
import { validatePasswordChange } from '../lib/passwordHelpers'
import { canVisit, landingPath } from '../lib/permissions'

export function ForceChangePasswordPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, user, isHydrating, changePassword, logout, isLoading } = useAuth()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const redirectFrom =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : null

  if (isHydrating) {
    return (
      <div className="py-12 text-center text-sm text-ink-muted">
        Checking your session...
      </div>
    )
  }

  if (!session || !user) {
    return <Navigate to="/" replace />
  }

  const usableRetailCount = user.memberships.filter(
    (m) => m.role !== 'platform_operator' && isMembershipUsable(m),
  ).length

  if (!user.passwordChangeRequired) {
    if (usableRetailCount > 1) {
      return <Navigate to="/auth/select-tenant" replace />
    }
    return <Navigate to={landingPath(session.activeBusiness.role)} replace />
  }

  const hasMinLen = newPassword.length >= 8 && newPassword.length <= 72
  const hasUpper = /[A-Z]/.test(newPassword)
  const hasLower = /[a-z]/.test(newPassword)
  const hasNumber = /\d/.test(newPassword)
  const hasSymbol = /[^A-Za-z0-9]/.test(newPassword)
  const passwordsMatch = Boolean(confirmPassword) && newPassword === confirmPassword

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const validationError = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    })
    if (validationError) {
      setError(validationError)
      return
    }

    const result = await changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
    })

    if (!result.ok) {
      setError(result.message)
      return
    }

    if (usableRetailCount > 1) {
      navigate('/auth/select-tenant', { replace: true })
    } else if (
      redirectFrom &&
      canVisit(session.activeBusiness.role, redirectFrom, session.activeBusiness.capabilities)
    ) {
      navigate(redirectFrom, { replace: true })
    } else {
      navigate(landingPath(session.activeBusiness.role), { replace: true })
    }
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <AuthCard
      badge="First-Time Sign-In"
      title="Set your new password"
      subtitle={`Welcome, ${user.fullName}. For your security, change your temporary password before entering your workspace.`}
      topAction={
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
        >
          Sign out
        </button>
      }
      footer={
        <p>
          Signed in as <strong className="text-ink">{user.email}</strong>. You will be taken
          straight to your workspace once your new password is saved.
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <PasswordField
          label="Current / Temporary Password"
          autoComplete="current-password"
          required
          placeholder="Enter your temporary password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />

        <div>
          <PasswordField
            label="New Password"
            autoComplete="new-password"
            required
            placeholder="8+ chars with upper, lower, number & symbol"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {newPassword.length > 0 && <PasswordStrengthMeter password={newPassword} />}
        </div>

        <PasswordField
          label="Confirm New Password"
          autoComplete="new-password"
          required
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        {newPassword.length > 0 && (
          <div className="rounded-xl border border-divider bg-app/40 p-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
            <span className={hasMinLen ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
              {hasMinLen ? '✓' : '•'} 8–72 characters
            </span>
            <span className={hasUpper ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
              {hasUpper ? '✓' : '•'} Uppercase letter
            </span>
            <span className={hasLower ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
              {hasLower ? '✓' : '•'} Lowercase letter
            </span>
            <span className={hasNumber ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
              {hasNumber ? '✓' : '•'} Number
            </span>
            <span className={hasSymbol ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
              {hasSymbol ? '✓' : '•'} Symbol
            </span>
            {confirmPassword && (
              <span
                className={
                  passwordsMatch
                    ? 'text-emerald-700 font-semibold'
                    : 'text-rose-700 font-semibold'
                }
              >
                {passwordsMatch ? '✓ Passwords match' : '✕ Passwords do not match'}
              </span>
            )}
          </div>
        )}

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isLoading}
            leftIcon={<LockIcon className="h-4 w-4" />}
          >
            Save Password &amp; Continue
          </Button>
        </div>
      </form>
    </AuthCard>
  )
}

export default ForceChangePasswordPage
