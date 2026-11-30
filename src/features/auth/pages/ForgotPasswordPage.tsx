import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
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
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { TotpInput } from '../components/TotpInput'

type ResetStep = 'email' | 'otp' | 'new-password' | 'success'

export function ForgotPasswordPage() {
  const navigate = useNavigate()

  const [step, setStep] = useState<ResetStep>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [countdown, setCountdown] = useState(45)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Countdown timer for OTP resend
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

  // Step 1: Send OTP to email
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!email.trim() || !email.includes('@')) {
      setError('Please provide a valid work email address.')
      return
    }

    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 600))
    setIsLoading(false)
    setCountdown(45)
    setOtp('')
    setStep('otp')
  }

  // Step 2: Verify 6-digit OTP
  const handleVerifyOtp = async (codeToVerify?: string) => {
    setError(null)
    const code = codeToVerify || otp

    if (code.length !== 6) {
      setError('Please enter the complete 6-digit one-time passcode.')
      return
    }

    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 500))
    setIsLoading(false)

    // Demo rule: '123456' or any 6 digits in demo mode
    if (code !== '123456' && isNaN(Number(code))) {
      setError('Invalid OTP code. For demo testing, use 123456.')
      return
    }

    setStep('new-password')
  }

  // Resend OTP handler
  const handleResendOtp = async () => {
    if (countdown > 0) return
    setError(null)
    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 500))
    setIsLoading(false)
    setCountdown(45)
    setOtp('')
  }

  // Step 3: Set new password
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
    await new Promise((resolve) => setTimeout(resolve, 650))
    setIsLoading(false)
    setStep('success')
  }

  const fillDemoOtp = () => {
    setOtp('123456')
    setError(null)
    void handleVerifyOtp('123456')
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
          ? 'Enter your work email address to receive a 6-digit one-time password (OTP).'
          : step === 'otp'
            ? `We sent a 6-digit verification code to ${maskedEmail || 'your email'}.`
            : step === 'new-password'
              ? 'Your one-time code was verified. Set a new, strong password for your account.'
              : 'Your credentials have been securely updated. You can now sign in with your new password.'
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
          Need assistance with your account credentials? Contact your business owner or platform administrator.
        </p>
      }
    >
      {/* Step Progress Indicators */}
      {step !== 'success' && (
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step === 'email'
                  ? 'bg-primary text-on-primary'
                  : 'bg-emerald-100 text-emerald-800'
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
              Enter OTP
            </span>
          </div>

          <div className="h-px flex-1 bg-divider mx-2" />

          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step === 'new-password'
                  ? 'bg-primary text-on-primary'
                  : 'bg-divider text-ink-muted'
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
            placeholder="e.g. kwame@apexretail.gh"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<MailIcon className="h-4 w-4" />}
            helperText="We will send a 6-digit one-time password (OTP) directly to this address."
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
                className="flex items-center gap-1 font-medium text-ink-muted hover:text-ink"
              >
                <ArrowLeftIcon className="h-3 w-3" />
                <span>Change email</span>
              </button>

              {countdown > 0 ? (
                <span className="text-ink-muted">
                  Resend code in <strong className="font-semibold text-ink">{countdown}s</strong>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  className="font-semibold text-primary hover:underline focus:outline-none"
                >
                  Resend OTP Code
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
              Verify OTP Code
            </Button>
          </div>

          {/* Development / Demo Testing Helper */}
          <div className="rounded-xl border border-divider/80 bg-app/60 p-3 text-center">
            <p className="text-xs text-ink-muted">
              Testing in development mode?
            </p>
            <button
              type="button"
              onClick={fillDemoOtp}
              className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-surface border border-divider px-3 py-1 text-xs font-semibold text-primary hover:border-primary hover:bg-selected/40 transition shadow-xs"
            >
              Fill Demo OTP (123456)
            </button>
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
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>

          <PasswordField
            label="Confirm New Password"
            required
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
            All active sessions on other browsers have been safely invalidated. You can now access your account with your new password.
          </p>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => navigate('/')}
          >
            Sign In to Workspace
          </Button>
        </div>
      )}
    </AuthCard>
  )
}

export default ForgotPasswordPage
