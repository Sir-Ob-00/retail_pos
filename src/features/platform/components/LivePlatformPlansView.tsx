import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney, toMinorUnits } from '../../catalogue/api/catalogueApi'
import {
  archiveSuperAdminPlan,
  createSuperAdminPlan,
  listSuperAdminPlans,
  publishSuperAdminPlan,
  type LivePlatformPlan,
  type PlanStatus,
} from '../api/platformBillingApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { PlusIcon, XIcon } from '../../../shared/ui/icons'

function planStatusTone(status: PlanStatus): string {
  if (status === 'published') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'retired') return 'bg-app text-ink-muted border border-divider'
  return 'bg-amber-50 text-amber-900 border border-amber-200/80'
}

export function LivePlatformPlansView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()
  const token = session?.token || ''

  const [statusFilter, setStatusFilter] = useState<'' | PlanStatus>('')
  const [plans, setPlans] = useState<LivePlatformPlan[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Create draft plan modal
  const [createOpen, setCreateOpen] = useState(false)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [monthlyPrice, setMonthlyPrice] = useState('100.00')
  const [maxBranches, setMaxBranches] = useState('3')
  const [maxStaff, setMaxStaff] = useState('10')
  const [maxTills, setMaxTills] = useState('3')
  const [featuresText, setFeaturesText] = useState('Multi-branch inventory\nPOS & shift tracking')
  const [createReason, setCreateReason] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Publish / Archive modal
  const [statusTarget, setStatusTarget] = useState<{
    plan: LivePlatformPlan
    action: 'publish' | 'archive'
  } | null>(null)
  const [statusReason, setStatusReason] = useState('')
  const [statusBusy, setStatusBusy] = useState(false)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listSuperAdminPlans(token, {
          status: statusFilter || undefined,
          limit: 50,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setPlans(res.plans)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load subscription plans.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, statusFilter, refreshTick])

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (createBusy) return
    setCreateError(null)
    const normalizedCode = code.trim().toLowerCase()
    if (!/^[a-z0-9_-]{2,40}$/.test(normalizedCode)) {
      setCreateError('Code must be 2–40 lowercase letters, digits, _ or - (e.g. basic_1234).')
      return
    }
    const priceMinor = toMinorUnits(monthlyPrice, 2)
    if (priceMinor === null || priceMinor <= 0) {
      setCreateError('Monthly price must be greater than 0.')
      return
    }
    setCreateBusy(true)
    try {
      const created = await createSuperAdminPlan(token, {
        code: normalizedCode,
        name,
        description: description || null,
        monthlyPriceMinor: priceMinor,
        maxBranches: Number.parseInt(maxBranches, 10) || 1,
        maxStaff: Number.parseInt(maxStaff, 10) || 2,
        maxTills: Number.parseInt(maxTills, 10) || 1,
        features: featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
        reason: createReason,
      })
      setPlans((prev) => [...prev, created])
      setCreateOpen(false)
      setCode('')
      setName('')
      setDescription('')
      setCreateReason('')
      setNotice(`Draft plan "${created.name}" (${created.code}) created. Publish it when ready.`)
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'Unable to create plan.'))
    } finally {
      setCreateBusy(false)
    }
  }

  const handleStatusSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!statusTarget || !statusReason.trim() || statusBusy) return
    setError(null)
    setStatusBusy(true)
    try {
      const updated =
        statusTarget.action === 'publish'
          ? await publishSuperAdminPlan(token, statusTarget.plan.id, statusReason.trim())
          : await archiveSuperAdminPlan(token, statusTarget.plan.id, statusReason.trim())
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      setStatusTarget(null)
      setStatusReason('')
      setNotice(
        updated.status === 'published'
          ? `Plan "${updated.name}" published.`
          : `Plan "${updated.name}" retired.`,
      )
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to change plan status.'))
    } finally {
      setStatusBusy(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Subscription Plans</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Create, edit, publish, and retire RetailPOS subscription tiers (annual billing is 15% off automatically).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
          >
            <PlusIcon className="h-4 w-4" />
            <span>New Plan</span>
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="flex items-center gap-2">
        {(['', 'published', 'draft', 'retired'] as Array<'' | PlanStatus>).map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => {
              setStatusFilter(st)
              setLoading(true)
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
              statusFilter === st
                ? 'bg-primary text-on-primary'
                : 'border border-divider bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            {st || 'All Plans'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
          Loading plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
          No subscription plans match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-xl border border-divider bg-surface p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-base text-ink">{plan.name}</div>
                    <div className="text-xs font-mono text-ink-muted">
                      {plan.code} · v{plan.version}
                      {plan.isTrial ? ` · Trial (${plan.trialDays ?? 30}d)` : ''}
                    </div>
                  </div>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${planStatusTone(plan.status)}`}
                  >
                    {plan.status}
                  </span>
                </div>

                {plan.description && (
                  <p className="text-xs text-ink-muted">{plan.description}</p>
                )}

                <div className="pt-1">
                  <div className="text-2xl font-bold tabular-nums text-ink">
                    {formatMinorMoney(plan.monthlyPriceMinor, plan.currency, 2)}
                    <span className="text-xs font-normal text-ink-muted"> / month</span>
                  </div>
                  {plan.prices?.annual && !plan.isTrial && (
                    <div className="text-xs text-ink-muted">
                      Annual: {formatMinorMoney(plan.prices.annual.billedMinor, plan.currency, 2)}/yr
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-app p-2.5 text-center text-xs">
                  <div>
                    <div className="font-bold text-ink">{plan.limits.branches}</div>
                    <div className="text-[11px] text-ink-muted">Branches</div>
                  </div>
                  <div>
                    <div className="font-bold text-ink">{plan.limits.staff}</div>
                    <div className="text-[11px] text-ink-muted">Staff</div>
                  </div>
                  <div>
                    <div className="font-bold text-ink">{plan.limits.tills}</div>
                    <div className="text-[11px] text-ink-muted">Tills</div>
                  </div>
                </div>

                {typeof plan.subscriptionCount === 'number' && (
                  <div className="text-xs text-ink-muted">
                    Active subscriptions: <strong className="text-ink">{plan.subscriptionCount}</strong>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
                <Link
                  to={`/platform/plans/${encodeURIComponent(plan.id)}/edit`}
                  className="rounded-lg border border-divider bg-app px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary"
                >
                  Edit
                </Link>
                {plan.status !== 'published' && (
                  <button
                    type="button"
                    onClick={() => setStatusTarget({ plan, action: 'publish' })}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                  >
                    Publish
                  </button>
                )}
                {plan.status !== 'retired' && !plan.isTrial && (
                  <button
                    type="button"
                    onClick={() => setStatusTarget({ plan, action: 'archive' })}
                    className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 cursor-pointer"
                  >
                    Retire
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={async () => {
              if (!nextCursor) return
              setLoadingMore(true)
              try {
                const res = await listSuperAdminPlans(token, {
                  status: statusFilter || undefined,
                  cursor: nextCursor,
                  limit: 50,
                })
                setPlans((prev) => [...prev, ...res.plans])
                setNextCursor(res.nextCursor)
                setHasMore(res.hasMore)
              } finally {
                setLoadingMore(false)
              }
            }}
            className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
          >
            {loadingMore ? 'Loading...' : 'Load more plans'}
          </button>
        </div>
      )}

      {/* Create Draft Plan Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create subscription plan"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-4">
              <h3 className="text-base font-semibold text-ink">Create Paid Plan (Draft)</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-5 space-y-3 text-sm">
              {createError && <Alert variant="danger">{createError}</Alert>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    Code * (lowercase, digits, _ or -)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    pattern="[a-z0-9_-]{2,40}"
                    value={code}
                    onChange={(e) =>
                      setCode(
                        e.target.value
                          .toLowerCase()
                          .replace(/\s+/g, '_')
                          .replace(/[^a-z0-9_-]/g, ''),
                      )
                    }
                    placeholder="basic_1234"
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Growth"
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="For shops with a few branches"
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    GHS / mo *
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step={0.01}
                    required
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Branches *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={maxBranches}
                    onChange={(e) => setMaxBranches(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Staff *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={maxStaff}
                    onChange={(e) => setMaxStaff(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Tills *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={maxTills}
                    onChange={(e) => setMaxTills(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Features (one per line)
                </label>
                <textarea
                  rows={3}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full rounded-lg border border-divider bg-app p-2.5 text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Audit Reason *
                </label>
                <input
                  type="text"
                  required
                  value={createReason}
                  onChange={(e) => setCreateReason(e.target.value)}
                  placeholder="e.g. Launch Q1 pricing tier"
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-9 rounded-lg border border-divider bg-surface px-4 text-xs text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {createBusy ? 'Creating...' : 'Create Draft Plan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Publish / Retire Modal */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Update plan status"
        >
          <form
            onSubmit={handleStatusSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-ink">
              {statusTarget.action === 'publish' ? 'Publish' : 'Retire'} {statusTarget.plan.name}
            </h3>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Reason *</label>
              <input
                type="text"
                required
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Audit reason..."
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={statusBusy}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {statusBusy ? 'Saving...' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
