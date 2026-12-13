import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { CheckCircleIcon } from '../../../shared/ui/icons'
import { authApi, type AuthApi } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'

export interface VerifyEmailChangePageProps {
  api?: Pick<AuthApi, 'confirmEmailVerification'>
  initialToken?: string
}

function readTokenFromHash(): string {
  if (typeof window === 'undefined') return ''
  const rawHash = window.location.hash.replace(/^#/, '')
  if (!rawHash) return ''
  const params = new URLSearchParams(rawHash)
  return (params.get('token') || '').trim()
}

export function VerifyEmailChangePage({
  api = authApi,
  initialToken,
}: VerifyEmailChangePageProps = {}) {
  const navigate = useNavigate()
  const [token] = useState(() => initialToken?.trim() || readTokenFromHash())
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(() =>
    token ? 'verifying' : 'error',
  )
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(() =>
    token ? null : 'This confirmation link is missing a valid verification token.',
  )

  useEffect(() => {
    if (!token) return
    // Strip the sensitive token fragment from the browser address bar immediately.
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }

    let active = true
    api
      .confirmEmailVerification(token)
      .then((data) => {
        if (!active) return
        setConfirmedEmail(data.email)
        setStatus('success')
      })
      .catch((cause) => {
        if (!active) return
        setError(
          extractErrorMessage(
            cause,
            'This email confirmation link has expired or was already used.',
          ),
        )
        setStatus('error')
      })

    return () => {
      active = false
    }
  }, [api, token])

  return (
    <AuthCard
      badge="Email Verification"
      title={
        status === 'verifying'
          ? 'Confirming new email'
          : status === 'success'
            ? 'Email updated'
            : 'Link unavailable'
      }
      subtitle={
        status === 'verifying'
          ? 'Please wait while we confirm your new sign-in email address.'
          : status === 'success'
            ? 'Your account email address has been changed and verified.'
            : 'We could not confirm this email change link.'
      }
    >
      {status === 'verifying' && (
        <div className="py-8 text-center text-sm text-ink-muted">
          Confirming your email address...
        </div>
      )}

      {status === 'success' && (
        <div className="space-y-6 text-center">
          <div className="flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-xs border border-emerald-200">
              <CheckCircleIcon className="h-8 w-8" />
            </div>
          </div>
          <p className="text-sm text-ink-muted">
            Your sign-in email has been updated to{' '}
            <strong className="text-ink">{confirmedEmail || 'your new address'}</strong>.
          </p>
          <Button variant="primary" size="lg" fullWidth onClick={() => navigate('/')}>
            Continue to Sign In
          </Button>
        </div>
      )}

      {status === 'error' && (
        <div className="space-y-5">
          <Alert variant="danger">
            {error || 'This link has expired or was already used. Please request a new one.'}
          </Alert>
          <Button variant="primary" size="lg" fullWidth onClick={() => navigate('/')}>
            Return to Sign In
          </Button>
        </div>
      )}
    </AuthCard>
  )
}

export default VerifyEmailChangePage
