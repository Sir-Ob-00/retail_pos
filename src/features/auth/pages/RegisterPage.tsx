import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { Input } from '../../../shared/ui/Input'
import { Select } from '../../../shared/ui/Select'
import { ArrowLeftIcon, ArrowRightIcon, BuildingIcon, MailIcon, StoreIcon, UserIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'

const CURRENCY_OPTIONS = [
  { value: 'GHS', label: 'GHS - Ghanaian Cedi (₵)' },
  { value: 'USD', label: 'USD - US Dollar ($)' },
  { value: 'GBP', label: 'GBP - British Pound (£)' },
  { value: 'EUR', label: 'EUR - Euro (€)' },
  { value: 'NGN', label: 'NGN - Nigerian Naira (₦)' },
  { value: 'KES', label: 'KES - Kenyan Shilling (KSh)' },
]

const TIMEZONE_OPTIONS = [
  { value: 'Africa/Accra', label: 'Africa/Accra (GMT+0)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Africa/Lagos', label: 'Africa/Lagos (GMT+1)' },
  { value: 'Africa/Nairobi', label: 'Africa/Nairobi (GMT+3)' },
]

export function RegisterPage() {
  const navigate = useNavigate()
  const { registerBusiness, isLoading } = useAuth()

  const [step, setStep] = useState<1 | 2>(1)
  const [error, setError] = useState<string | null>(null)

  // Step 1: Owner Details
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Step 2: Business & First Shop
  const [businessName, setBusinessName] = useState('')
  const [firstShopName, setFirstShopName] = useState('Central Flagship')
  const [currency, setCurrency] = useState('GHS')
  const [timezone, setTimezone] = useState('Africa/Accra')
  const [agreedToTerms, setAgreedToTerms] = useState(false)

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!ownerName.trim()) {
      setError('Please provide your full legal name.')
      return
    }

    if (!email.trim() || !email.includes('@')) {
      setError('Please provide a valid business email address.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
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
      setError('Please provide your registered business name.')
      return
    }

    if (!firstShopName.trim()) {
      setError('Please provide a name for your initial shop or branch.')
      return
    }

    if (!agreedToTerms) {
      setError('You must accept the terms of service and tenant data policy to proceed.')
      return
    }

    try {
      await registerBusiness({
        ownerName,
        email,
        businessName,
        firstShopName,
        currency,
        timezone,
      })
      navigate('/dashboard')
    } catch {
      setError('Failed to create business account. Please check your network connection.')
    }
  }

  return (
    <AuthCard
      badge="Business Onboarding"
      title={step === 1 ? 'Create owner account' : 'Setup your retail business'}
      subtitle={
        step === 1
          ? 'Step 1 of 2: Create your credentials as the primary account owner.'
          : 'Step 2 of 2: Configure your business identity and primary branch.'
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
          By creating an account, you will establish a tenant partition with 1 active branch under our standard pilot plan.
        </p>
      }
    >
      {/* Stepper Indicator */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
              step === 1
                ? 'bg-primary text-on-primary'
                : 'bg-selected text-primary'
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
              step === 2
                ? 'bg-primary text-on-primary'
                : 'bg-divider text-ink-muted'
            }`}
          >
            2
          </span>
          <span
            className={`text-xs font-semibold ${
              step === 2 ? 'text-ink' : 'text-ink-muted'
            }`}
          >
            Shop &amp; Currency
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
            placeholder="e.g. Kwame Mensah"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            leftIcon={<UserIcon className="h-4 w-4" />}
          />

          <Input
            label="Work Email Address"
            type="email"
            required
            placeholder="e.g. kwame@apexretail.gh"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<MailIcon className="h-4 w-4" />}
          />

          <div>
            <PasswordField
              label="Account Password"
              required
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>

          <PasswordField
            label="Confirm Password"
            required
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
            placeholder="e.g. Apex Retailers Ghana Ltd."
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            leftIcon={<BuildingIcon className="h-4 w-4" />}
            helperText="The legal or commercial name appearing on sales receipts."
          />

          <Input
            label="First Shop / Branch Name"
            required
            placeholder="e.g. Accra Central Flagship"
            value={firstShopName}
            onChange={(e) => setFirstShopName(e.target.value)}
            leftIcon={<StoreIcon className="h-4 w-4" />}
            helperText="Your first active branch (included in your base subscription entitlement)."
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Operational Currency"
              required
              options={CURRENCY_OPTIONS}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              helperText="Prices and cash shifts default to this currency."
            />

            <Select
              label="Business Timezone"
              required
              options={TIMEZONE_OPTIONS}
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              helperText="Used for daily sales & shift cutoffs."
            />
          </div>

          <div className="pt-2">
            <Checkbox
              required
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              label={
                <span>
                  I agree to the{' '}
                  <a href="#terms" className="text-primary underline">
                    Terms of Service
                  </a>{' '}
                  and acknowledge the{' '}
                  <a href="#privacy" className="text-primary underline">
                    Tenant Isolation Policy
                  </a>
                  .
                </span>
              }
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
              Launch Retail Workspace
            </Button>
          </div>
        </form>
      )}
    </AuthCard>
  )
}

export default RegisterPage
