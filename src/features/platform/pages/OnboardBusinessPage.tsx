import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  generateBusinessIdempotencyKey,
  onboardBusiness,
  type OnboardBusinessResponse,
} from '../api/platformBusinessesApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const TIMEZONE_OPTIONS = [
  'Africa/Accra',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Europe/London',
  'UTC',
]

const PLAN_PRESETS = [
  { code: 'trial', label: 'Trial (Default)' },
  { code: 'starter', label: 'Starter' },
  { code: 'growth', label: 'Growth' },
  { code: 'enterprise', label: 'Enterprise' },
]

function companyInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CO'
  return parts
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

function generateTemporaryPassword(): string {
  const lower = 'abcdefghjkmnpqrstuvwxyz'
  const upper = 'ABCDEFGHJKMNPQRSTUVWXYZ'
  const digits = '23456789'
  const symbols = '!@#$%^&*'
  const all = lower + upper + digits + symbols

  const pick = (pool: string) => {
    const array = new Uint32Array(1)
    crypto.getRandomValues(array)
    return pool[array[0] % pool.length]
  }

  const chars = [pick(lower), pick(upper), pick(digits), pick(symbols)]
  for (let i = 0; i < 10; i += 1) {
    chars.push(pick(all))
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const array = new Uint32Array(1)
    crypto.getRandomValues(array)
    const j = array[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

function checkPasswordPolicy(value: string) {
  return {
    length: value.length >= 8 && value.length <= 72,
    lower: /[a-z]/.test(value),
    upper: /[A-Z]/.test(value),
    digit: /\d/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  }
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function OnboardBusinessPage() {
  const { session } = useAuth()

  // 1. Business fields
  const [businessName, setBusinessName] = useState('')
  const [legalName, setLegalName] = useState('')
  const [businessPhone, setBusinessPhone] = useState('')
  const [businessAddress, setBusinessAddress] = useState('')
  const [businessCity, setBusinessCity] = useState('Accra')
  const [businessCountry, setBusinessCountry] = useState('Ghana')

  // 2. Head-office branch fields
  const [branchName, setBranchName] = useState('')
  const [branchCode, setBranchCode] = useState('MAIN')
  const [branchAddress, setBranchAddress] = useState('')
  const [branchCity, setBranchCity] = useState('Accra')
  const [timezone, setTimezone] = useState('Africa/Accra')

  // 3. Owner fields
  const [ownerFullName, setOwnerFullName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPhone, setOwnerPhone] = useState('')
  const [ownerPassword, setOwnerPassword] = useState('')
  const [showPassword, setShowPassword] = useState(true)

  // 4. Trial subscription fields
  const [planCode, setPlanCode] = useState('trial')
  const [trialDays, setTrialDays] = useState('30')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [createdResult, setCreatedResult] = useState<{
    response: OnboardBusinessResponse
    temporaryPassword: string
  } | null>(null)

  // Stable Idempotency-Key per onboarding attempt (reused on retries of the same payload).
  const idempotencyKeyRef = useRef<string>(generateBusinessIdempotencyKey())

  const policy = checkPasswordPolicy(ownerPassword)
  const isPasswordValid =
    policy.length && policy.lower && policy.upper && policy.digit && policy.symbol

  const parsedTrialDays = trialDays.trim() ? Number(trialDays) : undefined
  const isTrialDaysValid =
    parsedTrialDays === undefined ||
    (Number.isInteger(parsedTrialDays) && parsedTrialDays >= 1 && parsedTrialDays <= 365)

  const step1Done = Boolean(businessName.trim())
  const step2Done = Boolean(
    ownerFullName.trim() && ownerEmail.trim() && isPasswordValid && branchName.trim(),
  )
  const step3Done = Boolean(planCode.trim() && isTrialDaysValid)
  const completedRequired = [
    businessName.trim(),
    branchName.trim(),
    ownerFullName.trim(),
    ownerEmail.trim(),
    isPasswordValid ? 'ok' : '',
  ].filter(Boolean).length

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPassword(true)
      window.setTimeout(() => setCopiedPassword(false), 2000)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const resetFormForNextBusiness = () => {
    idempotencyKeyRef.current = generateBusinessIdempotencyKey()
    setCreatedResult(null)
    setBusinessName('')
    setLegalName('')
    setBusinessPhone('')
    setBusinessAddress('')
    setBusinessCity('Accra')
    setBusinessCountry('Ghana')
    setBranchName('')
    setBranchCode('MAIN')
    setBranchAddress('')
    setBranchCity('Accra')
    setTimezone('Africa/Accra')
    setOwnerFullName('')
    setOwnerEmail('')
    setOwnerPhone('')
    setOwnerPassword('')
    setPlanCode('trial')
    setTrialDays('30')
    setError(null)
    setFieldErrors({})
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})

    const nextFieldErrors: Record<string, string> = {}
    if (!businessName.trim() || businessName.trim().length > 120) {
      nextFieldErrors['business.name'] = 'Business name must be between 1 and 120 characters.'
    }
    if (!branchName.trim() || branchName.trim().length > 120) {
      nextFieldErrors['branch.name'] = 'Head-office branch name must be 1–120 characters.'
    }
    if (branchCode.trim() && !/^[A-Za-z0-9-]{1,20}$/.test(branchCode.trim())) {
      nextFieldErrors['branch.code'] = 'Use up to 20 letters, digits, or hyphens (e.g. MAIN).'
    }
    if (!ownerFullName.trim()) {
      nextFieldErrors['owner.fullName'] = 'Enter the owner full name.'
    }
    if (!ownerEmail.trim()) {
      nextFieldErrors['owner.email'] = 'Enter a valid owner sign-in email.'
    }
    if (!isPasswordValid) {
      nextFieldErrors['owner.password'] =
        'Password must be 8–72 characters with lowercase, uppercase, a number, and a symbol.'
    }
    if (!isTrialDaysValid) {
      nextFieldErrors.trialDays = 'Trial length must be a whole number between 1 and 365 days.'
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      setError('Please fix the highlighted fields before onboarding this business.')
      return
    }

    const token = session?.token
    if (!token) {
      setError('Your session expired. Please sign in again.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await onboardBusiness(
        token,
        {
          business: {
            name: businessName,
            legalName,
            phone: businessPhone,
            address: businessAddress,
            city: businessCity,
            country: businessCountry,
          },
          branch: {
            name: branchName,
            code: branchCode,
            address: branchAddress,
            city: branchCity,
            timezone,
          },
          owner: {
            fullName: ownerFullName,
            email: ownerEmail,
            phone: ownerPhone,
            password: ownerPassword,
          },
          planCode: planCode.trim() || 'trial',
          trialDays: parsedTrialDays,
        },
        idempotencyKeyRef.current,
      )

      setCreatedResult({
        response,
        temporaryPassword: ownerPassword,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'IDEMPOTENCY_CONFLICT') {
          // Body changed vs previous attempt with this key — rotate key so next click succeeds.
          idempotencyKeyRef.current = generateBusinessIdempotencyKey()
        } else if (err.code === 'EMAIL_UNAVAILABLE' || err.code === 'ACCOUNT_UNAVAILABLE') {
          setFieldErrors({ 'owner.email': err.message })
        } else if (err.code === 'PLAN_UNAVAILABLE') {
          setFieldErrors({ planCode: err.message })
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const field of err.details.fields) {
            if (field.path) mapped[field.path] = field.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, 'Could not onboard the business. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (createdResult) {
    const { response, temporaryPassword } = createdResult
    return (
      <div className="max-w-2xl space-y-5 pb-12">
        <Alert variant="success" className="text-sm">
          Business <strong>{response.business.name}</strong> and head-office branch{' '}
          <strong>{response.branch.name}</strong> ({response.branch.code}) are live.
        </Alert>

        <section className="rounded-2xl border border-divider bg-surface p-6 space-y-5">
          <div>
            <h1 className="font-heading text-lg font-bold text-ink">
              {response.owner.accountCreated
                ? 'Hand Over Owner Credentials'
                : 'Existing Owner Linked to Business'}
            </h1>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {response.owner.accountCreated ? (
                <>
                  A new owner account was created for <strong>{response.owner.email}</strong>.
                  RetailPOS emailed an account-created notice <strong>without</strong> the password.
                  Share the temporary password below securely — on first sign-in they will enter an
                  emailed 6-digit code and choose their own password.
                </>
              ) : (
                <>
                  <strong>{response.owner.email}</strong> already had an active RetailPOS account.
                  They have been attached as the business owner and keep their existing password
                  (the temporary password entered was ignored).
                </>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-app/60 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Business</span>
              <span className="font-semibold text-ink">
                {response.business.name}{' '}
                <span className="font-mono text-[11px] text-ink-muted">
                  ({response.business.id})
                </span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Head-Office Branch</span>
              <span className="font-semibold text-ink">
                {response.branch.name} ({response.branch.code})
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Subscription</span>
              <span className="font-semibold text-ink capitalize">
                {response.subscription.plan} · {response.subscription.status} (ends{' '}
                {formatDate(response.subscription.trialEndsAt)})
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
              <span className="text-ink-muted">Owner Sign-In Email</span>
              <span className="font-mono font-semibold text-ink">{response.owner.email}</span>
            </div>

            {response.owner.accountCreated && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">Temporary Password</span>
                <div className="flex items-center gap-2">
                  <code className="rounded-md bg-surface border border-divider px-2.5 py-1 font-mono text-xs font-bold text-ink">
                    {temporaryPassword}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy(temporaryPassword)}
                    className="inline-flex h-7 items-center rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    {copiedPassword ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              to="/platform/companies"
              className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Done — Back to Companies</span>
            </Link>
            <button
              type="button"
              onClick={resetFormForNextBusiness}
              className="inline-flex h-9.5 items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Onboard Another Business
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Full-Width Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/platform/companies"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Companies"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Onboard Company
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Create a business, its head-office branch, owner membership, and trial subscription in
              one step
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-divider bg-surface px-3 py-1 text-xs font-semibold text-ink-muted tabular-nums">
            Required fields: <strong className="text-ink">{completedRequired} / 5</strong>
          </span>
        </div>
      </div>

      {/* Horizontal 3-Step Progress Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { num: 1, title: 'Business Profile', desc: 'Trading name, legal & contact info', done: step1Done },
          { num: 2, title: 'Owner & Head Office', desc: 'Owner login & first branch', done: step2Done },
          { num: 3, title: 'Trial Subscription', desc: 'Plan code & trial duration', done: step3Done },
        ].map((step) => (
          <div
            key={step.num}
            className="rounded-xl border border-divider bg-surface px-4 py-3 flex items-center gap-3"
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                step.done
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-app text-ink-muted border border-divider'
              }`}
            >
              {step.done ? <CheckCircleIcon className="h-4 w-4" /> : step.num}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-black truncate">{step.title}</p>
              <p className="text-[11px] text-ink-muted truncate">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {/* Full-Width 12-Column Workspace Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Business Profile */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Business Profile
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Core company details (currency defaults to GHS; timezone follows the head-office
                branch)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="biz-name" className="text-xs font-semibold text-ink">
                  Business Name *
                </label>
                <input
                  id="biz-name"
                  type="text"
                  required
                  maxLength={120}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Ama Mart"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors['business.name'] && (
                  <p className="text-xs text-rose-700">{fieldErrors['business.name']}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-legal" className="text-xs font-semibold text-ink">
                  Legal Name <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="biz-legal"
                  type="text"
                  maxLength={160}
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="e.g. Ama Mart Ltd"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors['business.legalName'] && (
                  <p className="text-xs text-rose-700">{fieldErrors['business.legalName']}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-phone" className="text-xs font-semibold text-ink">
                  Business Phone <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="biz-phone"
                  type="tel"
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder="+233 30 123 4567"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors['business.phone'] && (
                  <p className="text-xs text-rose-700">{fieldErrors['business.phone']}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-address" className="text-xs font-semibold text-ink">
                  Street Address <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="biz-address"
                  type="text"
                  maxLength={300}
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="12 Oxford St, Osu"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors['business.address'] && (
                  <p className="text-xs text-rose-700">{fieldErrors['business.address']}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-city" className="text-xs font-semibold text-ink">
                  City <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="biz-city"
                  type="text"
                  maxLength={80}
                  value={businessCity}
                  onChange={(e) => setBusinessCity(e.target.value)}
                  placeholder="Accra"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-country" className="text-xs font-semibold text-ink">
                  Country <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="biz-country"
                  type="text"
                  maxLength={80}
                  value={businessCountry}
                  onChange={(e) => setBusinessCountry(e.target.value)}
                  placeholder="Ghana"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Owner & Head-Office Branch */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Owner &amp; Head-Office Branch
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                If the owner email already belongs to an active retail account, they keep their
                existing password
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left sub-column: Primary Owner */}
              <div className="space-y-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Business Owner
                </p>

                <div className="space-y-1.5">
                  <label htmlFor="owner-name" className="text-xs font-semibold text-ink">
                    Full Name *
                  </label>
                  <input
                    id="owner-name"
                    type="text"
                    required
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    placeholder="e.g. Ama Mensah"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  {fieldErrors['owner.fullName'] && (
                    <p className="text-xs text-rose-700">{fieldErrors['owner.fullName']}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="owner-email" className="text-xs font-semibold text-ink">
                    Sign-In Email *
                  </label>
                  <input
                    id="owner-email"
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="ama@example.com"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  {fieldErrors['owner.email'] && (
                    <p className="text-xs text-rose-700">{fieldErrors['owner.email']}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="owner-phone" className="text-xs font-semibold text-ink">
                    Phone Number <span className="font-normal text-ink-muted">(optional)</span>
                  </label>
                  <input
                    id="owner-phone"
                    type="tel"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+233 20 123 4567"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="owner-password" className="text-xs font-semibold text-ink">
                      Initial Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPassword(generateTemporaryPassword())
                        setShowPassword(true)
                      }}
                      className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Generate strong password
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="owner-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Temp#Pass2026"
                      autoComplete="new-password"
                      className="h-10 flex-1 rounded-lg border border-divider bg-surface px-3 font-mono text-xs sm:text-sm text-ink focus:border-primary focus:outline-none min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  {fieldErrors['owner.password'] && (
                    <p className="text-xs text-rose-700">{fieldErrors['owner.password']}</p>
                  )}
                  <div className="grid grid-cols-2 gap-1 pt-1 text-[11px]">
                    {[
                      { ok: policy.length, label: '8–72 chars' },
                      { ok: policy.lower, label: 'Lowercase' },
                      { ok: policy.upper, label: 'Uppercase' },
                      { ok: policy.digit, label: 'Number' },
                      { ok: policy.symbol, label: 'Symbol' },
                    ].map((rule) => (
                      <span
                        key={rule.label}
                        className={`flex items-center gap-1 ${
                          rule.ok ? 'text-emerald-700 font-semibold' : 'text-ink-muted'
                        }`}
                      >
                        <CheckCircleIcon
                          className={`h-3 w-3 shrink-0 ${
                            rule.ok ? 'text-emerald-600' : 'text-divider'
                          }`}
                        />
                        {rule.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right sub-column: Head-Office Branch */}
              <div className="space-y-3.5 md:border-l md:border-divider/70 md:pl-6">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Head-Office Branch
                </p>

                <div className="space-y-1.5">
                  <label htmlFor="hq-name" className="text-xs font-semibold text-ink">
                    Branch Name *
                  </label>
                  <input
                    id="hq-name"
                    type="text"
                    required
                    maxLength={120}
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g. Osu Branch"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  {fieldErrors['branch.name'] && (
                    <p className="text-xs text-rose-700">{fieldErrors['branch.name']}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hq-code" className="text-xs font-semibold text-ink">
                    Branch Code <span className="font-normal text-ink-muted">(default MAIN)</span>
                  </label>
                  <input
                    id="hq-code"
                    type="text"
                    maxLength={20}
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                    placeholder="MAIN"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  {fieldErrors['branch.code'] && (
                    <p className="text-xs text-rose-700">{fieldErrors['branch.code']}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hq-address" className="text-xs font-semibold text-ink">
                    Branch Address <span className="font-normal text-ink-muted">(optional)</span>
                  </label>
                  <input
                    id="hq-address"
                    type="text"
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder="12 Oxford St, Osu"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="hq-city" className="text-xs font-semibold text-ink">
                      City <span className="font-normal text-ink-muted">(optional)</span>
                    </label>
                    <input
                      id="hq-city"
                      type="text"
                      value={branchCity}
                      onChange={(e) => setBranchCity(e.target.value)}
                      placeholder="Accra"
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="hq-timezone" className="text-xs font-semibold text-ink">
                      Time Zone
                    </label>
                    <select
                      id="hq-timezone"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                    >
                      {TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Trial Subscription */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                3. Trial Subscription
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Choose a published plan that supports a trial and optionally override the trial
                length (1–365 days)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="plan-code" className="text-xs font-semibold text-ink">
                  Plan Code
                </label>
                <input
                  id="plan-code"
                  type="text"
                  value={planCode}
                  onChange={(e) => setPlanCode(e.target.value)}
                  placeholder="trial"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PLAN_PRESETS.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => setPlanCode(preset.code)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition cursor-pointer ${
                        planCode.trim().toLowerCase() === preset.code
                          ? 'bg-selected/60 border-primary/40 text-primary'
                          : 'bg-app/60 border-divider text-ink-muted hover:text-ink'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {fieldErrors.planCode && (
                  <p className="text-xs text-rose-700">{fieldErrors.planCode}</p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="trial-days" className="text-xs font-semibold text-ink">
                  Trial Length (Days, 1–365)
                </label>
                <input
                  id="trial-days"
                  type="number"
                  min={1}
                  max={365}
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                  placeholder="30"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink tabular-nums focus:border-primary focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['14', '30', '60', '90'].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setTrialDays(days)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition cursor-pointer ${
                        trialDays === days
                          ? 'bg-selected/60 border-primary/40 text-primary'
                          : 'bg-app/60 border-divider text-ink-muted hover:text-ink'
                      }`}
                    >
                      {days} days
                    </button>
                  ))}
                </div>
                {fieldErrors.trialDays && (
                  <p className="text-xs text-rose-700">{fieldErrors.trialDays}</p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Live Provisioning Summary */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="flex items-center gap-3 border-b border-divider/70 pb-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-selected text-primary font-heading text-sm font-bold">
              {companyInitials(businessName)}
            </div>
            <div className="min-w-0">
              <p className="font-heading text-sm font-bold text-ink truncate">
                {businessName.trim() || 'New Business'}
              </p>
              <p className="text-xs text-ink-muted truncate">
                {branchName.trim() || 'Head Office'} ({branchCode.trim() || 'MAIN'})
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Owner</span>
              <span className="font-semibold text-ink truncate">
                {ownerFullName.trim() || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Owner Email</span>
              <span className="font-semibold text-ink truncate">{ownerEmail.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Location</span>
              <span className="font-semibold text-ink truncate">
                {[businessCity.trim(), businessCountry.trim()].filter(Boolean).join(', ') || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Time Zone</span>
              <span className="font-semibold text-ink">{timezone}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Trial Plan</span>
              <span className="font-mono font-semibold text-ink">
                {planCode.trim() || 'trial'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Trial Period</span>
              <span className="font-semibold text-ink tabular-nums">
                {parsedTrialDays ? `${parsedTrialDays} days` : 'Plan default'}
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-app/70 p-3.5 text-[11px] text-ink-muted leading-relaxed">
            This request sends a unique <code className="font-mono text-ink">Idempotency-Key</code>{' '}
            so accidental double-clicks or retries will never create duplicate businesses.
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isSubmitting ? 'Onboarding Business...' : 'Onboard Business'}</span>
            </button>
            <Link
              to="/platform/companies"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default OnboardBusinessPage
