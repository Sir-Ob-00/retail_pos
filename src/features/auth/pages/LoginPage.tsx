import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { Input } from '../../../shared/ui/Input'
import { MailIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { useAuth } from '../context/useAuth'
import { ROLE_DEMOS } from '../data/demoAccounts'
import { landingPath } from '../lib/permissions'

export function LoginPage() {
  const navigate = useNavigate()
  const { login, isLoading } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState<string | null>(null)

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

      if (result.mfaRequired) {
        navigate('/auth/mfa')
      } else if (result.multipleTenants) {
        navigate('/auth/select-tenant')
      } else {
        navigate(landingPath(ROLE_DEMOS.find((demo) => demo.email === email.trim().toLowerCase())?.role))
      }
    } catch {
      setError('An unexpected connection error occurred. Please try again.')
    }
  }

  const fillDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword('password123')
    setError(null)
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
          Explore simulated staff access with the demo accounts below. Need help?{' '}
          <a href="#support" className="text-primary hover:underline font-medium">
            Contact Support
          </a>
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
            placeholder="e.g. name@company.com"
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
            label="Remember me on this browser"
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
          Sign In to Workspace
        </Button>
      </form>

      {/* Demo Credentials Helper Pill Bar */}
      <div className="mt-8 rounded-xl border border-divider/80 bg-app/60 p-4">
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-xs font-semibold text-ink">Demo Accounts (Pre-configured):</p>
          <span className="text-[10px] uppercase font-bold tracking-wider text-ink-muted">1-Click Fill</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button type="button" onClick={() => fillDemoAccount('cashier@retailpos.gh')} className="rounded-lg border border-divider bg-surface px-2.5 py-2 text-left hover:border-primary"><span className="block text-xs font-medium text-ink">Cashier</span><span className="text-[10px] text-ink-muted">Kofi · Osu checkout</span></button>
          <button type="button" onClick={() => fillDemoAccount('stockkeeper@retailpos.gh')} className="rounded-lg border border-divider bg-surface px-2.5 py-2 text-left hover:border-primary"><span className="block text-xs font-medium text-ink">Stockkeeper</span><span className="text-[10px] text-ink-muted">Ama · Both shops</span></button>
          <button
            type="button"
            onClick={() => fillDemoAccount('owner@retailpos.gh')}
            className="flex flex-col items-start rounded-lg border border-divider bg-surface px-2.5 py-1.5 text-left transition hover:border-primary hover:bg-selected/30 focus:outline-none"
          >
            <span className="text-xs font-medium text-ink">Business Owner</span>
            <span className="text-[10px] text-ink-muted truncate w-full">Kwame (MFA prompt)</span>
          </button>
          <button
            type="button"
            onClick={() => fillDemoAccount('manager@retailpos.gh')}
            className="flex flex-col items-start rounded-lg border border-divider bg-surface px-2.5 py-1.5 text-left transition hover:border-primary hover:bg-selected/30 focus:outline-none"
          >
            <span className="text-xs font-medium text-ink">Branch Manager</span>
            <span className="text-[10px] text-ink-muted truncate w-full">Abena (Direct login)</span>
          </button>
          <button
            type="button"
            onClick={() => fillDemoAccount('multi@retailpos.gh')}
            className="flex flex-col items-start rounded-lg border border-divider bg-surface px-2.5 py-1.5 text-left transition hover:border-primary hover:bg-selected/30 focus:outline-none"
          >
            <span className="text-xs font-medium text-ink">Multi-Tenant</span>
            <span className="text-[10px] text-ink-muted truncate w-full">Kofi (Branch switch)</span>
          </button>
        </div>
      </div>
    </AuthCard>
  )
}

export default LoginPage
