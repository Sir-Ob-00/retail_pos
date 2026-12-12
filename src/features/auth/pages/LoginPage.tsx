import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { Input } from '../../../shared/ui/Input'
import { MailIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { useAuth } from '../context/useAuth'
import { canVisit, landingPath } from '../lib/permissions'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isLoading } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const initialAuthError =
    typeof (location.state as { authError?: unknown } | null)?.authError === 'string'
      ? (location.state as { authError: string }).authError
      : null
  const [error, setError] = useState<string | null>(initialAuthError)

  const redirectFrom =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!email.trim()) {
      setError('Please enter your work email address.')
      return
    }

    if (!password) {
      setError('Please enter your account password.')
      return
    }

    try {
      const result = await login(email, password, rememberMe)
      if (!result.success) {
        setError(result.error || 'Invalid email or password. Please verify your credentials.')
        return
      }

      if (result.otpRequired) {
        navigate('/auth/verify-code', {
          state: redirectFrom ? { from: redirectFrom } : undefined,
        })
      } else if (result.passwordChangeRequired) {
        navigate('/auth/change-password', {
          replace: true,
          state: redirectFrom ? { from: redirectFrom } : undefined,
        })
      } else if (result.multipleTenants) {
        navigate('/auth/select-tenant', { replace: true })
      } else if (redirectFrom && canVisit(result.role, redirectFrom)) {
        navigate(redirectFrom, { replace: true })
      } else {
        navigate(landingPath(result.role), { replace: true })
      }
    } catch {
      setError('An unexpected connection error occurred. Please try again.')
    }
  }

  return (
    <AuthCard
      badge="Secure Portal"
      title="Welcome back"
      subtitle="Sign in with your work credentials to access your retail workspace."
      topAction={
        <Link
          to="/auth/register"
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline"
        >
          Create Business &rarr;
        </Link>
      }
      footer={
        <p>
          New to Retail POS?{' '}
          <Link to="/auth/register" className="text-primary hover:underline font-medium">
            Create your business account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <div>
          <Input
            label="Work Email Address"
            type="email"
            autoComplete="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<MailIcon className="h-4 w-4" />}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold tracking-wide text-ink">Password *</span>
            <Link
              to="/auth/forgot-password"
              className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
              tabIndex={0}
            >
              Forgot password?
            </Link>
          </div>
          <PasswordField
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <Checkbox
            label="Keep me signed in for 14 days"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          isLoading={isLoading}
        >
          Login
        </Button>
      </form>
    </AuthCard>
  )
}

export default LoginPage
