import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  createPlatformOperator,
  listPlatformOperators,
  updatePlatformOperator,
  type PlatformOperator,
} from '../api/platformOperatorsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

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

  // Fisher-Yates shuffle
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

/** Loads the operator (from router state, or by paging the list since there is no GET by id). */
function PlatformOperatorEdit({ id }: { id: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { session } = useAuth()
  const token = session?.token || ''
  const passed = (location.state as { operator?: PlatformOperator } | null)?.operator
  const [operator, setOperator] = useState<PlatformOperator | null>(passed?.id === id ? passed : null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (operator || !token) return
    const controller = new AbortController()
    ;(async () => {
      try {
        let cursor: string | null = null
        for (let page = 0; page < 20; page += 1) {
          const result = await listPlatformOperators(token, { cursor, limit: 100, signal: controller.signal })
          const found = result.operators.find((op) => op.id === id)
          if (found) {
            setOperator(found)
            return
          }
          if (!result.hasMore || !result.nextCursor) break
          cursor = result.nextCursor
        }
        setLoadError('Platform operator not found.')
      } catch (err) {
        if (!controller.signal.aborted) setLoadError(extractErrorMessage(err, 'Could not load the operator.'))
      }
    })()
    return () => controller.abort()
  }, [id, operator, token])

  if (loadError) {
    return (
      <div className="space-y-4 pb-8 max-w-xl">
        <Alert variant="danger">{loadError}</Alert>
        <Link to="/platform/users" className="text-sm font-semibold text-primary hover:underline">
          Back to Platform Operators
        </Link>
      </div>
    )
  }
  if (!operator) return <div className="py-16 text-center text-sm text-ink-muted">Loading operator…</div>

  return (
    <PlatformOperatorEditForm
      key={operator.id}
      operator={operator}
      onSaved={(updated) =>
        navigate('/platform/users', { state: { notice: `Updated platform operator ${updated.fullName}.` } })
      }
    />
  )
}

function PlatformOperatorEditForm({
  operator,
  onSaved,
}: {
  operator: PlatformOperator
  onSaved: (operator: PlatformOperator) => void
}) {
  const { session } = useAuth()
  const [fullName, setFullName] = useState(operator.fullName)
  const [phone, setPhone] = useState(operator.phone || '')
  const [jobTitle, setJobTitle] = useState(operator.jobTitle || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!fullName.trim() || fullName.trim().length > 120) {
      setError('Full name must be between 1 and 120 characters.')
      return
    }
    if (jobTitle.trim().length > 80) {
      setError('Job title must be 80 characters or fewer.')
      return
    }
    const token = session?.token
    if (!token) {
      setError('Your session expired. Please sign in again.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const updated = await updatePlatformOperator(token, operator.id, operator.version, {
        fullName,
        phone,
        jobTitle,
      })
      onSaved(updated)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('This operator was changed by someone else. Go back and open it again.')
      } else {
        setError(extractErrorMessage(err, 'Could not update the operator.'))
      }
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none'

  return (
    <div className="max-w-xl space-y-5 pb-12">
      <Link
        to="/platform/users"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        <span>Back to Platform Operators</span>
      </Link>
      <form onSubmit={handleSubmit} className="rounded-2xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
        <div>
          <h1 className="font-heading text-lg font-bold text-ink">Edit {operator.fullName}</h1>
          <p className="text-xs text-ink-muted mt-1">{operator.email} · the email cannot be changed here.</p>
        </div>
        {error && (
          <Alert variant="danger" className="text-sm">
            {error}
          </Alert>
        )}
        <div className="space-y-1.5">
          <label htmlFor="edit-op-name" className="text-xs font-semibold text-ink">
            Full Name *
          </label>
          <input
            id="edit-op-name"
            value={fullName}
            maxLength={120}
            onChange={(e) => setFullName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="edit-op-phone" className="text-xs font-semibold text-ink">
            Phone
          </label>
          <input id="edit-op-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="edit-op-title" className="text-xs font-semibold text-ink">
            Job Title
          </label>
          <input
            id="edit-op-title"
            value={jobTitle}
            maxLength={80}
            onChange={(e) => setJobTitle(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9.5 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}

export function PlatformAdminFormPage() {
  const { id } = useParams<{ id: string }>()
  if (id) return <PlatformOperatorEdit id={id} />
  return <PlatformAdminCreateForm />
}

function PlatformAdminCreateForm() {
  const { session } = useAuth()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(true)
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [createdOperator, setCreatedOperator] = useState<{
    operator: PlatformOperator
    temporaryPassword: string
  } | null>(null)

  const policy = checkPasswordPolicy(password)
  const isPasswordValid =
    policy.length && policy.lower && policy.upper && policy.digit && policy.symbol

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPassword(true)
      window.setTimeout(() => setCopiedPassword(false), 2000)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})

    const nextFieldErrors: Record<string, string> = {}
    if (!fullName.trim() || fullName.trim().length > 120) {
      nextFieldErrors.fullName = 'Full name must be between 1 and 120 characters.'
    }
    if (!email.trim()) {
      nextFieldErrors.email = 'Enter a valid work email address.'
    }
    if (jobTitle.trim().length > 80) {
      nextFieldErrors.jobTitle = 'Job title must be 80 characters or fewer.'
    }
    if (!isPasswordValid) {
      nextFieldErrors.password =
        'Password must be 8–72 characters with lowercase, uppercase, a number, and a symbol.'
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      return
    }

    const token = session?.token
    if (!token) {
      setError('Your session expired. Please sign in again.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createPlatformOperator(token, {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        jobTitle: jobTitle.trim() || undefined,
        password,
      })
      setCreatedOperator({
        operator: created,
        temporaryPassword: password,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'EMAIL_IN_USE' || err.code === 'EMAIL_UNAVAILABLE') {
          setFieldErrors({ email: err.message })
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const field of err.details.fields) {
            if (field.path) mapped[field.path] = field.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, 'Could not create platform operator.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (createdOperator) {
    const { operator, temporaryPassword } = createdOperator
    return (
      <div className="max-w-2xl space-y-5 pb-12">
        <Alert variant="success" className="text-sm">
          Platform operator <strong>{operator.fullName}</strong> ({operator.email}) has been
          created.
        </Alert>

        <section className="rounded-2xl border border-divider bg-surface p-6 space-y-4">
          <div>
            <h1 className="font-heading text-lg font-bold text-ink">
              Hand Over Initial Credentials
            </h1>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              For security, RetailPOS sends an account-created email <strong>without</strong> the
              password. Share this temporary password securely with {operator.fullName}. On their
              first sign-in they will enter an emailed 6-digit code and be forced to set their own
              password.
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-app/60 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Sign-in Email</span>
              <span className="font-mono font-semibold text-ink">{operator.email}</span>
            </div>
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">First-Login Requirement</span>
              <span className="font-semibold text-ink">
                Email OTP verification + mandatory password change
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Link
              to="/platform/users"
              state={{ notice: `Added platform operator ${operator.fullName}.` }}
              className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Done — Back to Platform Operators</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedOperator(null)
                setFullName('')
                setEmail('')
                setPhone('')
                setJobTitle('')
                setPassword('')
                setError(null)
                setFieldErrors({})
              }}
              className="inline-flex h-9.5 items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Add Another Operator
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/users"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Platform Operators"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Add Platform Operator
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Create an internal RetailPOS Super Admin account (existing retail accounts cannot be
            promoted to operators)
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Operator Information */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Operator Information
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Contact and role title for this internal RetailPOS team member
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="adm-name" className="text-xs font-semibold text-ink">
                  Full Name *
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Kojo Asante"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors.fullName && (
                  <p className="text-xs text-rose-700">{fieldErrors.fullName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-email" className="text-xs font-semibold text-ink">
                  Work Email *
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kojo@retailpos.dev"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors.email && <p className="text-xs text-rose-700">{fieldErrors.email}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-phone" className="text-xs font-semibold text-ink">
                  Phone Number <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="adm-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233 20 123 4567"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors.phone && <p className="text-xs text-rose-700">{fieldErrors.phone}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-job-title" className="text-xs font-semibold text-ink">
                  Job Title <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id="adm-job-title"
                  type="text"
                  maxLength={80}
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Support engineer"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors.jobTitle && (
                  <p className="text-xs text-rose-700">{fieldErrors.jobTitle}</p>
                )}
              </div>
            </div>
          </section>

          {/* 2. Initial Password */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                  2. Initial Temporary Password
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Never emailed — hand this password over securely. They must change it on first
                  sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateTemporaryPassword())
                  setShowPassword(true)
                }}
                className="inline-flex h-8.5 shrink-0 items-center justify-center rounded-lg border border-divider bg-app px-3 text-xs font-semibold text-ink hover:bg-selected/40 transition cursor-pointer"
              >
                Generate Password
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="adm-password" className="text-xs font-semibold text-ink">
                First Password *
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="adm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Temp#Pass2026"
                  autoComplete="new-password"
                  className="h-10 flex-1 rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-rose-700">{fieldErrors.password}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-2 text-[11px]">
                {[
                  { ok: policy.length, label: '8–72 characters' },
                  { ok: policy.lower, label: 'Lowercase letter' },
                  { ok: policy.upper, label: 'Uppercase letter' },
                  { ok: policy.digit, label: 'Number' },
                  { ok: policy.symbol, label: 'Symbol' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${
                      rule.ok ? 'text-emerald-700 font-semibold' : 'text-ink-muted'
                    }`}
                  >
                    <CheckCircleIcon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        rule.ok ? 'text-emerald-600' : 'text-divider'
                      }`}
                    />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 3. Enforced Security Policy */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-3">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                3. Security &amp; Access Policy
              </h2>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Email OTP 2-Step Verification (Always On)
                </p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Every platform operator signs in with a 6-digit emailed verification code. Their
                  first sign-in verifies their email and requires choosing a personal password.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                Enforced
              </span>
            </div>
          </section>
        </div>

        {/* Sticky Access Summary */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="border-b border-divider/70 pb-3.5">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Operator Summary
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Role: <strong>Platform Operator (Super Admin)</strong>
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Full Name</span>
              <span className="font-semibold text-ink truncate">{fullName.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Email</span>
              <span className="font-semibold text-ink truncate">{email.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Job Title</span>
              <span className="font-semibold text-ink truncate">
                {jobTitle.trim() || 'Platform Operator'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">MFA</span>
              <span className="font-semibold text-emerald-700">Always On (Email OTP)</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Password Change</span>
              <span className="font-semibold text-ink">Required on first login</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isSubmitting ? 'Creating Operator...' : 'Create Platform Operator'}</span>
            </button>
            <Link
              to="/platform/users"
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

export default PlatformAdminFormPage
