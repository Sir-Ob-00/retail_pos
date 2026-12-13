import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  createBranch,
  getBranch,
  updateBranch,
  type LiveBranch,
} from '../api/businessApi'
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

export function LiveBranchFormView() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const isEdit = Boolean(id)

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const defaultTimezone = session?.activeBusiness.timezone || 'Africa/Accra'

  const [existing, setExisting] = useState<LiveBranch | null>(null)
  const [isLoading, setIsLoading] = useState(isEdit)
  const [reloadTick, setReloadTick] = useState(0)

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [timezone, setTimezone] = useState(defaultTimezone)
  const [isHeadquarters, setIsHeadquarters] = useState(false)
  const [managerMembershipId, setManagerMembershipId] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isStale, setIsStale] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!isEdit || !id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const branch = await getBranch(token, businessId, id, controller.signal)
        if (!active) return
        setExisting(branch)
        setName(branch.name || '')
        setCode(branch.code || '')
        setAddress(branch.address || '')
        setCity(branch.city || '')
        setTimezone(branch.timezone || defaultTimezone)
        setIsHeadquarters(branch.isHeadquarters)
        setManagerMembershipId(branch.manager?.membershipId || '')
        setError(null)
        setIsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load branch details.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [isEdit, id, token, businessId, defaultTimezone, reloadTick])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setIsStale(false)

    const nextFieldErrors: Record<string, string> = {}
    if (!name.trim() || name.trim().length > 120) {
      nextFieldErrors.name = 'Branch name must be 1–120 characters.'
    }
    if (!code.trim() || !/^[A-Za-z0-9-]{1,20}$/.test(code.trim())) {
      nextFieldErrors.code = 'Use 1–20 letters, digits, or hyphens (e.g. TEMA).'
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      return
    }

    setIsSubmitting(true)
    try {
      if (isEdit && id) {
        if (existing?.status === 'archived') {
          setError('This branch is archived. Reactivate it before editing.')
          setIsSubmitting(false)
          return
        }
        const version = existing?.version
        if (typeof version !== 'number') {
          setError('Missing branch version (If-Match). Reload and try again.')
          setIsStale(true)
          setIsSubmitting(false)
          return
        }

        const updated = await updateBranch(token, businessId, id, version, {
          name,
          code,
          address: address.trim() || null,
          city: city.trim() || null,
          timezone,
          ...(isHeadquarters && !existing?.isHeadquarters ? { isHeadquarters: true as const } : {}),
          managerMembershipId: managerMembershipId.trim() || null,
        })
        navigate(`/branches/${updated.id}`, {
          state: { notice: `Updated branch ${updated.name} (${updated.code}).` },
        })
        return
      }

      const created = await createBranch(token, businessId, {
        name,
        code,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        timezone,
        isHeadquarters,
        managerMembershipId: managerMembershipId.trim() || undefined,
      })
      navigate('/branches', {
        state: { notice: `Created branch ${created.name} (${created.code}).` },
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_BRANCH_CODE') {
          setFieldErrors({ code: err.message })
        } else if (err.code === 'INVALID_MANAGER') {
          setFieldErrors({ managerMembershipId: err.message })
        } else if (err.code === 'PRECONDITION_FAILED') {
          setIsStale(true)
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const f of err.details.fields) {
            if (f.path) mapped[f.path] = f.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, `Could not ${isEdit ? 'update' : 'create'} branch.`))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to={isEdit && id ? `/branches/${id}` : '/branches'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Branches"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isEdit ? `Edit ${existing?.name || 'Branch'}` : 'Add Branch'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEdit
              ? 'Update branch details, time zone, head-office designation, or branch manager'
              : 'Create a new store location under your business plan limit'}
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
          Loading branch details...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="br-name" className="text-xs font-semibold text-ink">
                Branch Name *
              </label>
              <input
                id="br-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tema"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.name && <p className="text-xs text-rose-700">{fieldErrors.name}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="br-code" className="text-xs font-semibold text-ink">
                Branch Code *
              </label>
              <input
                id="br-code"
                type="text"
                required
                maxLength={20}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. TEMA"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.code && <p className="text-xs text-rose-700">{fieldErrors.code}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="br-address" className="text-xs font-semibold text-ink">
                Street Address <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="br-address"
                type="text"
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Community 1, Tema"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="br-city" className="text-xs font-semibold text-ink">
                City <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="br-city"
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Tema"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="br-tz" className="text-xs font-semibold text-ink">
                Time Zone
              </label>
              <select
                id="br-tz"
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

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="br-manager" className="text-xs font-semibold text-ink">
                Manager Membership ID{' '}
                <span className="font-normal text-ink-muted">
                  (optional — active branch manager or owner; leave blank to clear)
                </span>
              </label>
              <input
                id="br-manager"
                type="text"
                value={managerMembershipId}
                onChange={(e) => setManagerMembershipId(e.target.value)}
                placeholder="e.g. clx9member0005"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.managerMembershipId && (
                <p className="text-xs text-rose-700">{fieldErrors.managerMembershipId}</p>
              )}
            </div>
          </div>

          <label
            className={`flex items-start justify-between gap-3 rounded-xl border border-divider/80 bg-app/40 p-4 ${
              isEdit && existing?.isHeadquarters ? 'opacity-70' : 'cursor-pointer'
            }`}
          >
            <div>
              <p className="text-xs sm:text-sm font-semibold text-ink">
                Designate as Head Office (HQ)
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                {isEdit && existing?.isHeadquarters
                  ? 'This branch is already the head office. To move HQ, edit another active branch and mark it as Head Office.'
                  : 'Setting this as Head Office automatically replaces the previous head-office designation.'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={isHeadquarters}
              disabled={Boolean(isEdit && existing?.isHeadquarters)}
              onChange={(e) => setIsHeadquarters(e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary cursor-pointer"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-divider/70">
            <Link
              to={isEdit && id ? `/branches/${id}` : '/branches'}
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
                {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Branch'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
