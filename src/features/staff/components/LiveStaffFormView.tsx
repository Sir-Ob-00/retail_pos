import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { listBranches, type LiveBranch } from '../../branches/api/businessApi'
import {
  addStaffMember,
  getStaffMember,
  STAFF_ROLE_LABELS,
  STAFF_ROLES,
  updateStaffMember,
  type LiveStaffMember,
  type StaffMemberRole,
} from '../api/staffApi'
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

export function LiveStaffFormView() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const isEdit = Boolean(id)

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''

  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [existing, setExisting] = useState<LiveStaffMember | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(true)
  const [role, setRole] = useState<StaffMemberRole>('cashier')
  const [branchIds, setBranchIds] = useState<string[]>([])
  const [currentPassword, setCurrentPassword] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isStale, setIsStale] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [createdResult, setCreatedResult] = useState<{
    member: LiveStaffMember
    temporaryPassword: string
  } | null>(null)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const [branchRes, memberRes] = await Promise.all([
          listBranches(token, businessId, { status: 'active', limit: 100, signal: controller.signal }),
          isEdit && id ? getStaffMember(token, businessId, id, controller.signal) : Promise.resolve(null),
        ])
        if (!active) return
        setBranches(branchRes.branches)
        if (memberRes) {
          setExisting(memberRes)
          setFullName(memberRes.fullName)
          setEmail(memberRes.email)
          setRole(memberRes.role)
          setBranchIds(memberRes.branchIds)
        } else if (branchRes.branches.length > 0) {
          setBranchIds((prev) => (prev.length > 0 ? prev : [branchRes.branches[0].id]))
        }
        setError(null)
        setIsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load staff form data.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, isEdit, id, reloadTick])

  const policy = checkPasswordPolicy(password)
  const isPasswordValid =
    policy.length && policy.lower && policy.upper && policy.digit && policy.symbol

  const needsOwnerReauth =
    role === 'business_owner' && (!isEdit || existing?.role !== 'business_owner')

  const toggleBranch = (branchId: string) => {
    setBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((item) => item !== branchId) : [...prev, branchId],
    )
  }

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPassword(true)
      window.setTimeout(() => setCopiedPassword(false), 2000)
    } catch {
      // Ignore clipboard errors
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setIsStale(false)

    const nextFieldErrors: Record<string, string> = {}
    if (!fullName.trim() || fullName.trim().length > 120) {
      nextFieldErrors.fullName = 'Full name must be 1–120 characters.'
    }
    if (!isEdit && !email.trim()) {
      nextFieldErrors.email = 'Enter a valid email address.'
    }
    if (!isEdit && !isPasswordValid) {
      nextFieldErrors.password =
        'Password must be 8–72 characters with lowercase, uppercase, a number, and a symbol.'
    }
    if (role !== 'business_owner' && branchIds.length === 0) {
      nextFieldErrors.branchIds = 'Select at least one active branch for this role.'
    }
    if (needsOwnerReauth && !currentPassword) {
      nextFieldErrors.currentPassword =
        'Enter your current password to grant Business Owner access.'
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      return
    }

    setIsSubmitting(true)
    try {
      if (isEdit && id) {
        if (existing?.status === 'revoked') {
          setError('This membership is revoked. Restore it from the Staff list instead.')
          setIsSubmitting(false)
          return
        }
        const version = existing?.version
        if (typeof version !== 'number') {
          setError('Missing member version (If-Match). Reload and try again.')
          setIsStale(true)
          setIsSubmitting(false)
          return
        }

        const nameChanged = existing && fullName.trim() !== existing.fullName.trim()
        const updated = await updateStaffMember(token, businessId, id, version, {
          role,
          branchIds: role === 'business_owner' ? undefined : branchIds,
          currentPassword: needsOwnerReauth ? currentPassword : undefined,
          fullName: nameChanged ? fullName.trim() : undefined,
          mfaEnabled: true,
        })
        navigate(`/staff/${updated.membershipId}`, {
          state: { notice: `Updated ${updated.fullName} (${STAFF_ROLE_LABELS[updated.role]}).` },
        })
        return
      }

      const created = await addStaffMember(token, businessId, {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        branchIds: role === 'business_owner' ? undefined : branchIds,
        currentPassword: needsOwnerReauth ? currentPassword : undefined,
        mfaEnabled: true,
      })
      setCreatedResult({
        member: created,
        temporaryPassword: password,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'REAUTHENTICATION_FAILED') {
          setFieldErrors({ currentPassword: 'Your current password is incorrect.' })
        } else if (err.code === 'NAME_MANAGED_BY_USER') {
          setFieldErrors({
            fullName:
              'This person belongs to another business, so only they can change their account name.',
          })
        } else if (err.code === 'INVALID_BRANCH') {
          setFieldErrors({ branchIds: err.message })
        } else if (err.code === 'PRECONDITION_FAILED') {
          setIsStale(true)
        } else if (
          err.code === 'ALREADY_MEMBER' ||
          err.code === 'MEMBERSHIP_REVOKED' ||
          err.code === 'EMAIL_UNAVAILABLE' ||
          err.code === 'ACCOUNT_UNAVAILABLE'
        ) {
          setFieldErrors({ email: err.message })
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const f of err.details.fields) {
            if (f.path) mapped[f.path] = f.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, `Could not ${isEdit ? 'update' : 'add'} staff member.`))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (createdResult) {
    const { member, temporaryPassword } = createdResult
    return (
      <div className="max-w-2xl space-y-5 pb-12">
        <Alert variant="success" className="text-sm">
          Added <strong>{member.fullName}</strong> ({member.email}) as{' '}
          <strong>{STAFF_ROLE_LABELS[member.role]}</strong>.
        </Alert>

        <section className="rounded-2xl border border-divider bg-surface p-6 space-y-4">
          <div>
            <h1 className="font-heading text-lg font-bold text-ink">
              {member.accountCreated
                ? 'Hand Over Initial Credentials'
                : 'Existing Account Added to Business'}
            </h1>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {member.accountCreated ? (
                <>
                  A new RetailPOS account was created for <strong>{member.email}</strong>. The
                  temporary password is <strong>never emailed</strong> — share it securely with{' '}
                  {member.fullName}. On first sign-in they will enter an emailed 6-digit code and
                  choose their own password.
                </>
              ) : (
                <>
                  <strong>{member.email}</strong> already had a RetailPOS account. They keep their
                  existing name and password (the password entered was ignored) and have been
                  notified by email and in-app alert.
                </>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-app/60 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Sign-In Email</span>
              <span className="font-mono font-semibold text-ink">{member.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Role</span>
              <span className="font-semibold text-ink">{STAFF_ROLE_LABELS[member.role]}</span>
            </div>
            {member.accountCreated && (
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
              to="/staff"
              state={{ notice: `Added ${member.fullName} to your team.` }}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Done — Back to Staff</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedResult(null)
                setFullName('')
                setEmail('')
                setPassword('')
                setCurrentPassword('')
                setRole('cashier')
                setError(null)
                setFieldErrors({})
              }}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Add Another Staff Member
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to={isEdit && id ? `/staff/${id}` : '/staff'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Staff"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isEdit ? `Edit ${existing?.fullName || 'Staff Member'}` : 'Add Staff Member'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEdit
              ? 'Update role, assigned active branches, or name'
              : 'Directly add an active team member to your business'}
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {isStale && (
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true)
                  setReloadTick((n) => n + 1)
                }}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
              >
                Reload Latest
              </button>
            )}
          </div>
        </Alert>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-divider bg-surface p-8 text-center text-xs text-ink-muted">
          Loading...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="stf-name" className="text-xs font-semibold text-ink">
                Full Name *
              </label>
              <input
                id="stf-name"
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kofi Boateng"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-rose-700">{fieldErrors.fullName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="stf-email" className="text-xs font-semibold text-ink">
                Sign-In Email *
              </label>
              <input
                id="stf-email"
                type="email"
                required
                disabled={isEdit}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kofi@example.com"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
              />
              {fieldErrors.email && <p className="text-xs text-rose-700">{fieldErrors.email}</p>}
            </div>
          </div>

          {!isEdit && (
            <div className="space-y-2 pt-2 border-t border-divider/60">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="stf-password" className="text-xs font-semibold text-ink">
                  Initial Password * (never emailed; ignored if they already have an account)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generateTemporaryPassword())
                    setShowPassword(true)
                  }}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer shrink-0"
                >
                  Generate Password
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="stf-password"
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
                  className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-rose-700">{fieldErrors.password}</p>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 text-[11px]">
                {[
                  { ok: policy.length, label: '8–72 characters' },
                  { ok: policy.lower, label: 'Lowercase letter' },
                  { ok: policy.upper, label: 'Uppercase letter' },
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
                      className={`h-3.5 w-3.5 shrink-0 ${
                        rule.ok ? 'text-emerald-600' : 'text-divider'
                      }`}
                    />
                    {rule.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Role & Branch Assignment */}
          <div className="space-y-4 pt-2 border-t border-divider/60">
            <div className="space-y-1.5">
              <label htmlFor="stf-role" className="text-xs font-semibold text-ink">
                Role *
              </label>
              <select
                id="stf-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffMemberRole)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {STAFF_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            {role === 'business_owner' ? (
              <div className="rounded-xl border border-primary/25 bg-selected/30 p-3.5 text-xs text-ink">
                <strong>Business Owners</strong> automatically have access to all active branches
                and do not count against your plan&apos;s staff limit.
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-ink">Assigned Active Branches *</p>
                {branches.length === 0 ? (
                  <p className="text-xs text-rose-700">
                    No active branches available. Create an active branch first.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {branches.map((b) => {
                      const checked = branchIds.includes(b.id)
                      return (
                        <label
                          key={b.id}
                          className={`flex items-center gap-2.5 rounded-lg border p-3 text-xs cursor-pointer transition ${
                            checked
                              ? 'border-primary bg-selected/30 font-semibold text-ink'
                              : 'border-divider bg-surface text-ink-muted hover:bg-app/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBranch(b.id)}
                            className="h-4 w-4 accent-primary cursor-pointer"
                          />
                          <span className="truncate">
                            {b.name} ({b.code})
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
                {fieldErrors.branchIds && (
                  <p className="text-xs text-rose-700">{fieldErrors.branchIds}</p>
                )}
              </div>
            )}

            {needsOwnerReauth && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <label htmlFor="stf-current-pw" className="text-xs font-semibold text-amber-950">
                  Confirm Your Current Password * (required to grant Business Owner access)
                </label>
                <input
                  id="stf-current-pw"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-10 w-full rounded-lg border border-amber-300 bg-white px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {fieldErrors.currentPassword && (
                  <p className="text-xs text-rose-700">{fieldErrors.currentPassword}</p>
                )}
              </div>
            )}
          </div>

          {/* Read-Only MFA Info */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-divider/80 bg-app/40 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-ink">
                Email OTP 2-Step Verification (Always On)
              </p>
              <p className="text-[11px] text-ink-muted">
                Every member signs in with a 6-digit emailed verification code.
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
              Enforced
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-divider/70">
            <Link
              to={isEdit && id ? `/staff/${id}` : '/staff'}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>
                {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Staff Member'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
