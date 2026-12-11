import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  MailIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { authApi, type AuthApi } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { TotpInput } from '../components/TotpInput'

type ResetStep = 'email' | 'otp' | 'new-password' | 'success'

export interface ForgotPasswordPageProps {
  initialToken?: string
  api?: Pick<
    AuthApi,
    'requestPasswordReset' | 'verifyPasswordResetOtp' | 'confirmPasswordReset'
  >
}

export function ForgotPasswordPage({ initialToken, api = authApi }: ForgotPasswordPageProps) {
  const navigate = useNavigate()

  const [step, setStep] = useState<ResetStep>(initialToken ? 'new-password' : 'email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [resetToken, setResetToken] = useState(initialToken || '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [countdown, setCountdown] = useState(45)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (step === 'otp' && countdown > 0) {
      const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [step, countdown])

  const maskedEmail = email.replace(
    /(.{2})(.*)(?=@)/,
    (_match, firstChars, middleChars) => `${firstChars}${'*'.repeat(middleChars.length)}`,
  )

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please provide a valid work email address.')
      return
    }

    setIsLoading(true)
    try {
      await api.requestPasswordReset(normalizedEmail)
      setCountdown(45)
      setOtp('')
      setStep('otp')
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to send verification code. Please try again.'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOtp = async (codeToVerify?: string) => {
    setError(null)
    const code = (codeToVerify ?? otp).trim()

    if (!/^\d{6}$/.test(code)) {
      setError('Please enter a valid 6-digit verification code.')
      return
    }

    setIsLoading(true)
    try {
      const result = await api.verifyPasswordResetOtp({
        email: email.trim().toLowerCase(),
        code,
      })
      if (result?.resetToken) {
        setResetToken(result.resetToken)
      }
      setStep('new-password')
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Invalid or expired verification code. Please try again.'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (countdown > 0) return
    setError(null)
    setIsLoading(true)
    try {
      await api.requestPasswordReset(email.trim().toLowerCase())
      setCountdown(45)
      setOtp('')
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to resend verification code. Please try again.'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError('Your new password must be at least 8 characters long.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your confirmation.')
      return
    }

    setIsLoading(true)
    try {
      await api.confirmPasswordReset({
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        ...(otp.trim() ? { code: otp.trim() } : {}),
        ...(resetToken ? { token: resetToken } : {}),
        newPassword: password,
      })
      setStep('success')
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to reset your password. Please try again.'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthCard
      badge={
        step === 'email'
          ? 'Account Recovery'
          : step === 'otp'
            ? 'OTP Verification'
            : step === 'new-password'
              ? 'Security'
              : 'Complete'
      }
      title={
        step === 'email'
          ? 'Reset your password'
          : step === 'otp'
            ? 'Enter verification code'
            : step === 'new-password'
              ? 'Create new password'
              : 'Password updated'
      }
      subtitle={
        step === 'email'
          ? 'Enter your work email address to receive a 6-digit one-time verification code.'
          : step === 'otp'
            ? `Enter the 6-digit verification code sent to ${maskedEmail || 'your email'}.`
            : step === 'new-password'
              ? initialToken
                ? 'Set a new, strong password for your account.'
                : 'Your code was verified. Set a new, strong password for your account.'
              : 'Your password has been updated. You can now sign in with your new credentials.'
      }
      topAction={
        <Link
          to="/"
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline"
        >
          &larr; Back to Sign In
        </Link>
      }
      footer={
        <p>
          Need assistance with your account? Contact your business owner or workspace administrator.
        </p>
      }
    >
      {/* Step Progress Indicators */}
      {step !== 'success' && !initialToken && (
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step === 'email' ? 'bg-primary text-on-primary' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              1
            </span>
            <span className="text-xs font-semibold text-ink">Email</span>
          </div>

          <div className="h-px flex-1 bg-divider mx-2" />

          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step === 'otp'
                  ? 'bg-primary text-on-primary'
                  : step === 'new-password'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-divider text-ink-muted'
              }`}
            >
              2
            </span>
            <span
              className={`text-xs font-semibold ${
                step === 'otp' || step === 'new-password' ? 'text-ink' : 'text-ink-muted'
              }`}
            >
              Verify Code
            </span>
          </div>

          <div className="h-px flex-1 bg-divider mx-2" />

          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step === 'new-password' ? 'bg-primary text-on-primary' : 'bg-divider text-ink-muted'
              }`}
            >
              3
            </span>
            <span
              className={`text-xs font-semibold ${
                step === 'new-password' ? 'text-ink' : 'text-ink-muted'
              }`}
            >
              New Password
            </span>
          </div>
        </div>
      )}

      {error && (
        <Alert variant="danger" className="mb-5" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* STEP 1: Enter Email */}
      {step === 'email' && (
        <form onSubmit={handleSendOtp} className="space-y-5" noValidate>
          <Input
            label="Work Email Address"
            type="email"
            required
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<MailIcon className="h-4 w-4" />}
            helperText="We will send a 6-digit verification code to this address."
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isLoading}
            rightIcon={<ArrowRightIcon className="h-4 w-4" />}
          >
            Send Verification Code
          </Button>
        </form>
      )}

      {/* STEP 2: Enter OTP */}
      {step === 'otp' && (
        <div className="space-y-6">
          <div className="flex justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-selected text-primary shadow-xs">
              <ShieldCheckIcon className="h-6 w-6" />
            </div>
          </div>

          <div className="space-y-4">
            <TotpInput
              value={otp}
              onChange={(val) => {
                setOtp(val)
                setError(null)
              }}
              onComplete={(code) => void handleVerifyOtp(code)}
              disabled={isLoading}
              error={Boolean(error)}
            />

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="flex items-center gap-1 font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <ArrowLeftIcon className="h-3 w-3" />
                <span>Change email</span>
              </button>

              {countdown > 0 ? (
                <span className="text-ink-muted tabular-nums">
                  Resend code in <strong className="font-semibold text-ink">{countdown}s</strong>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleResendOtp()}
                  disabled={isLoading}
                  className="font-semibold text-primary hover:underline focus:outline-none cursor-pointer disabled:opacity-50"
                >
                  Resend Code
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              disabled={otp.length !== 6}
              onClick={() => void handleVerifyOtp()}
            >
              Verify Code
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Create New Password */}
      {step === 'new-password' && (
        <form onSubmit={handleSetNewPassword} className="space-y-4" noValidate>
          <div>
            <PasswordField
              label="New Password"
              required
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>

          <PasswordField
            label="Confirm New Password"
            required
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
            >
              Update Password &amp; Continue
            </Button>
          </div>
        </form>
      )}

      {/* STEP 4: Success Message */}
      {step === 'success' && (
        <div className="space-y-6 text-center">
          <div className="flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-xs border border-emerald-200">
              <CheckCircleIcon className="h-8 w-8" />
            </div>
          </div>

          <p className="text-sm text-ink-muted">
            Your password has been updated securely. Sign in using your new password to access your
            workspace.
          </p>

          <Button variant="primary" size="lg" fullWidth onClick={() => navigate('/')}>
            Sign In to Workspace
          </Button>
        </div>
      )}
    </AuthCard>
  )
}

export default ForgotPasswordPage
