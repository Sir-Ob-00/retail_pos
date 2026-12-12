import React, { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { Input } from '../../../shared/ui/Input'
import { Select } from '../../../shared/ui/Select'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BuildingIcon,
  MailIcon,
  StoreIcon,
  UserIcon,
} from '../../../shared/ui/icons'
import { ACCEPTED_TERMS_VERSION, generateIdempotencyKey } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'
import { validateBackendPassword } from '../lib/passwordHelpers'
import { landingPath } from '../lib/permissions'

const TIMEZONE_OPTIONS = [
  { value: 'Africa/Accra', label: 'Africa/Accra (GMT+0)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Africa/Lagos', label: 'Africa/Lagos (GMT+1)' },
  { value: 'Africa/Nairobi', label: 'Africa/Nairobi (GMT+3)' },
  { value: 'Europe/London', label: 'Europe/London (GMT+0 / BST)' },
]

export function RegisterPage() {
  const navigate = useNavigate()
  const { registerBusiness, isLoading } = useAuth()

  const [step, setStep] = useState<1 | 2>(1)
  const [error, setError] = useState<string | null>(null)

  // Step 1: Owner Details
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Step 2: Business & First Shop
  const [businessName, setBusinessName] = useState('')
  const [legalName, setLegalName] = useState('')
  const [firstShopName, setFirstShopName] = useState('')
  const [branchCode, setBranchCode] = useState('')
  const [city, setCity] = useState('')
  const [address, setAddress] = useState('')
  const [timezone, setTimezone] = useState('Africa/Accra')
  const [rememberMe, setRememberMe] = useState(true)
  const [agreedToTerms, setAgreedToTerms] = useState(false)

  // Keep the same Idempotency-Key across retries of the same payload; regenerate when inputs change.
  const idempotencyKeyRef = useRef<string | null>(null)
  const resetIdempotencyKey = () => {
    idempotencyKeyRef.current = null
  }

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!ownerName.trim()) {
      setError('Please provide your full name.')
      return
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please provide a valid work email address.')
      return
    }

    const passwordError = validateBackendPassword(password)
    if (passwordError) {
      setError(passwordError)
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your confirmation password.')
      return
    }

    setStep(2)
  }

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!businessName.trim()) {
      setError('Please provide your business name.')
      return
    }

    if (!firstShopName.trim()) {
      setError('Please provide a name for your primary shop or branch.')
      return
    }

    if (!agreedToTerms) {
      setError('Please accept the Terms of Service and Data Policy to continue.')
      return
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey()
    }

    try {
      const result = await registerBusiness({
        fullName: ownerName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim() || undefined,
        rememberMe,
        acceptedTermsVersion: ACCEPTED_TERMS_VERSION,
        planCode: 'trial',
        business: {
          name: businessName.trim(),
          legalName: legalName.trim() || undefined,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
        },
        branch: {
          name: firstShopName.trim(),
          code: branchCode.trim() ? branchCode.trim().toUpperCase() : undefined,
          address: address.trim() || undefined,
          city: city.trim() || undefined,
          timezone,
        },
        idempotencyKey: idempotencyKeyRef.current,
      })

      if (!result.success) {
        if (result.code === 'IDEMPOTENCY_CONFLICT' || result.code === 'VALIDATION_ERROR') {
          resetIdempotencyKey()
        }
        setError(result.error || 'Failed to create business account. Please try again.')
        return
      }

      resetIdempotencyKey()
      if (result.otpRequired) {
        navigate('/auth/verify-code')
      } else if (result.multipleTenants) {
        navigate('/auth/select-tenant', { replace: true })
      } else {
        navigate(landingPath(result.role), { replace: true })
      }
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : 'Failed to create business account. Please try again.',
      )
    }
  }

  return (
    <AuthCard
      badge="Business Onboarding"
      title={step === 1 ? 'Create owner account' : 'Set up your retail business'}
      subtitle={
        step === 1
          ? 'Step 1 of 2: Create your credentials as the primary account owner.'
          : 'Step 2 of 2: Configure your business identity and primary shop.'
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
          Already have an account?{' '}
          <Link to="/" className="text-primary hover:underline font-medium">
            Sign in to your workspace
          </Link>
        </p>
      }
    >
      {/* Stepper Indicator */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
              step === 1 ? 'bg-primary text-on-primary' : 'bg-selected text-primary'
            }`}
          >
            1
          </span>
          <span className="text-xs font-semibold text-ink">Owner Credentials</span>
        </div>
        <div className="h-px flex-1 bg-divider mx-3" />
        <div className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
              step === 2 ? 'bg-primary text-on-primary' : 'bg-divider text-ink-muted'
            }`}
          >
            2
          </span>
          <span className={`text-xs font-semibold ${step === 2 ? 'text-ink' : 'text-ink-muted'}`}>
            Business &amp; Shop
          </span>
        </div>
      </div>

      {error && (
        <Alert variant="danger" className="mb-5" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {step === 1 ? (
        <form onSubmit={handleNextStep} className="space-y-4" noValidate>
          <Input
            label="Owner Full Name"
            required
            placeholder="Enter your full name"
            value={ownerName}
            onChange={(e) => {
              setOwnerName(e.target.value)
              resetIdempotencyKey()
            }}
            leftIcon={<UserIcon className="h-4 w-4" />}
          />

          <Input
            label="Work Email Address"
            type="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              resetIdempotencyKey()
            }}
            leftIcon={<MailIcon className="h-4 w-4" />}
          />

          <Input
            label="Phone Number (Optional)"
            type="tel"
            placeholder="+233 24 000 0000"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value)
              resetIdempotencyKey()
            }}
          />

          <div>
            <PasswordField
              label="Account Password"
              required
              autoComplete="new-password"
              placeholder="8+ chars with upper, lower, number & symbol"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                resetIdempotencyKey()
              }}
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>

          <PasswordField
            label="Confirm Password"
            required
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              rightIcon={<ArrowRightIcon className="h-4 w-4" />}
            >
              Continue to Shop Details
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleFinalSubmit} className="space-y-4" noValidate>
          <Input
            label="Business Trading Name"
            required
            placeholder="Enter your business name"
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value)
              resetIdempotencyKey()
            }}
            leftIcon={<BuildingIcon className="h-4 w-4" />}
            helperText="Displayed on customer receipts, invoices, and reports."
          />

          <Input
            label="Legal Name (Optional)"
            placeholder="Registered company name"
            value={legalName}
            onChange={(e) => {
              setLegalName(e.target.value)
              resetIdempotencyKey()
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Primary Shop / Branch Name"
                required
                placeholder="Enter your primary shop name"
                value={firstShopName}
                onChange={(e) => {
                  setFirstShopName(e.target.value)
                  resetIdempotencyKey()
                }}
                leftIcon={<StoreIcon className="h-4 w-4" />}
              />
            </div>

            <Input
              label="Shop Code (Optional)"
              placeholder="MAIN"
              value={branchCode}
              onChange={(e) => {
                setBranchCode(e.target.value.toUpperCase())
                resetIdempotencyKey()
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="City (Optional)"
              placeholder="e.g. Accra"
              value={city}
              onChange={(e) => {
                setCity(e.target.value)
                resetIdempotencyKey()
              }}
            />

            <Select
              label="Business Timezone"
              required
              options={TIMEZONE_OPTIONS}
              value={timezone}
              onChange={(e) => {
                setTimezone(e.target.value)
                resetIdempotencyKey()
              }}
            />
          </div>

          <Input
            label="Shop Street Address (Optional)"
            placeholder="Street address"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value)
              resetIdempotencyKey()
            }}
          />

          <div className="space-y-2.5 pt-2">
            <Checkbox
              checked={rememberMe}
              onChange={(e) => {
                setRememberMe(e.target.checked)
                resetIdempotencyKey()
              }}
              label="Keep me signed in for 14 days on this browser"
            />
            <Checkbox
              required
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              label="I agree to the Terms of Service and Tenant Data Privacy Policy."
            />
          </div>

          <div className="flex items-center gap-3 pt-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStep(1)}
              leftIcon={<ArrowLeftIcon className="h-4 w-4" />}
            >
              Back
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              rightIcon={<ArrowRightIcon className="h-4 w-4" />}
            >
              Create Workspace
            </Button>
          </div>
        </form>
      )}
    </AuthCard>
  )
}

export default RegisterPage
