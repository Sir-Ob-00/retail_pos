import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { ArrowLeftIcon, MailIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { TotpInput } from '../components/TotpInput'
import { useAuth } from '../context/useAuth'
import { secondsUntil } from '../lib/passwordHelpers'
import { canVisit, landingPath } from '../lib/permissions'

export function VerifyEmailCodePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    pendingChallenge,
    verifyAuthCode,
    resendAuthCode,
    cancelAuthChallenge,
    isLoading,
  } = useAuth()

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [countdown, setCountdown] = useState(() =>
    Math.max(0, secondsUntil(pendingChallenge?.resendAvailableAt)),
  )

  const redirectFrom =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : null

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown((prev) => Math.max(0, prev - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  if (!pendingChallenge) {
    return <Navigate to="/" replace />
  }

  const isRegistration = pendingChallenge.flow === 'register'

  const handleVerify = async (codeToVerify?: string) => {
    setError(null)
    setNotice(null)
    const finalCode = (codeToVerify ?? code).trim()
    if (!/^\d{6}$/.test(finalCode)) {
      setError('Please enter the 6-digit verification code sent to your email.')
      return
    }

    const result = await verifyAuthCode(finalCode)
    if (!result.success) {
      if (
        result.code === 'NO_BUSINESS' ||
        result.code === 'BUSINESS_SUSPENDED' ||
        result.code === 'BUSINESS_CLOSED'
      ) {
        navigate('/', {
          replace: true,
          state: { authError: result.error || 'Your account cannot access a business workspace.' },
        })
        return
      }
      setError(result.error || 'The verification code is incorrect. Please try again.')
      if (result.code === 'CHALLENGE_EXPIRED' || result.code === 'CODE_ATTEMPTS_EXCEEDED') {
        setExpired(true)
      }
      return
    }

    if (result.passwordChangeRequired) {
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
  }

  const handleResend = async () => {
    if (countdown > 0 || expired) return
    setError(null)
    setNotice(null)
    const result = await resendAuthCode()
    if (!result.success) {
      setError(result.error || 'Unable to send a new code right now.')
      if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
        setCountdown(result.retryAfterSeconds)
      }
      if (result.code === 'CHALLENGE_EXPIRED') {
        setExpired(true)
      }
      return
    }
    setCode('')
    setCountdown(Math.max(60, secondsUntil(result.challenge?.resendAvailableAt)))
    setNotice('A new 6-digit verification code has been sent to your email.')
  }

  const handleBack = () => {
    cancelAuthChallenge()
    navigate(isRegistration ? '/auth/register' : '/', { replace: true })
  }

  return (
    <AuthCard
      badge={isRegistration ? 'Confirm Email' : 'Email Verification'}
      title={isRegistration ? 'Confirm your email' : 'Enter sign-in code'}
      subtitle={`Enter the 6-digit code emailed to ${pendingChallenge.maskedEmail}. The code expires in 15 minutes.`}
      topAction={
        <button
          type="button"
          onClick={handleBack}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
        >
          Cancel
        </button>
      }
      footer={
        <p>
          Didn&apos;t receive the email? Check your spam folder or request a new code after the
          cooldown timer ends.
        </p>
      }
    >
      <div className="space-y-6">
        <div className="flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-selected text-primary shadow-xs">
            <MailIcon className="h-7 w-7" />
          </div>
        </div>

        {notice && (
          <Alert variant="success" onDismiss={() => setNotice(null)}>
            {notice}
          </Alert>
        )}

        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {expired ? (
          <Button type="button" variant="primary" size="lg" fullWidth onClick={handleBack}>
            {isRegistration ? 'Return to Registration' : 'Return to Login'}
          </Button>
        ) : (
          <div className="space-y-4">
            <TotpInput
              value={code}
              onChange={(val) => {
                setCode(val)
                setError(null)
              }}
              onComplete={(completedCode) => void handleVerify(completedCode)}
              disabled={isLoading}
              error={Boolean(error)}
            />

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={handleBack}
                className="flex items-center gap-1 font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <ArrowLeftIcon className="h-3 w-3" />
                <span>{isRegistration ? 'Back to sign up' : 'Back to login'}</span>
              </button>

              {countdown > 0 ? (
                <span className="text-ink-muted tabular-nums">
                  Resend code in <strong className="font-semibold text-ink">{countdown}s</strong>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={isLoading}
                  className="font-semibold text-primary hover:underline focus:outline-none cursor-pointer disabled:opacity-50"
                >
                  Resend code
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              disabled={code.length !== 6}
              onClick={() => void handleVerify()}
            >
              Verify &amp; Continue
            </Button>
          </div>
        )}
      </div>
    </AuthCard>
  )
}

export default VerifyEmailCodePage
