import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import {
  changeBusinessPlan,
  generateBillingIdempotencyKey,
  listSuperAdminPlans,
  listSuperAdminSubscriptions,
  transitionBusinessSubscription,
  type BillingCycle,
  type LivePlatformPlan,
  type LivePlatformSubscription,
  type SubscriptionStatus,
} from '../api/platformBillingApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { SearchIcon, XIcon } from '../../../shared/ui/icons'

function subStatusTone(status: SubscriptionStatus): string {
  switch (status) {
    case 'active':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'trialing':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'past_due':
    case 'grace_period':
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    default:
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }
}

export function LivePlatformSubscriptionsView() {
  const { session } = useAuth()
  const token = session?.token || ''

  const [plans, setPlans] = useState<LivePlatformPlan[]>([])
  const [planFilter, setPlanFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | SubscriptionStatus>('')
  const [cycleFilter, setCycleFilter] = useState<'' | BillingCycle>('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [subscriptions, setSubscriptions] = useState<LivePlatformSubscription[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Transition modal
  const [transitionTarget, setTransitionTarget] = useState<LivePlatformSubscription | null>(null)
  const [nextState, setNextState] = useState<Exclude<SubscriptionStatus, 'trialing'>>('active')
  const [graceEndsAt, setGraceEndsAt] = useState('')
  const [transitionReason, setTransitionReason] = useState('')
  const [busy, setBusy] = useState(false)

  // Plan change modal
  const [planChangeTarget, setPlanChangeTarget] = useState<LivePlatformSubscription | null>(null)
  const [targetPlanId, setTargetPlanId] = useState('')
  const [targetCycle, setTargetCycle] = useState<BillingCycle>('monthly')
  const [issueInvoice, setIssueInvoice] = useState(true)
  const [planChangeReason, setPlanChangeReason] = useState('')
  const [planChangeKey, setPlanChangeKey] = useState(() => generateBillingIdempotencyKey('pchange'))

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listSuperAdminPlans(token, { limit: 100, signal: controller.signal })
        if (!controller.signal.aborted) setPlans(res.plans)
      } catch {
        // Non-blocking
      }
    })()
    return () => controller.abort()
  }, [token])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listSuperAdminSubscriptions(token, {
          planId: planFilter || undefined,
          status: statusFilter || undefined,
          billingCycle: cycleFilter || undefined,
          search: debouncedSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setSubscriptions(res.subscriptions)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load subscriptions.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, planFilter, statusFilter, cycleFilter, debouncedSearch, refreshTick])

  const handleTransitionSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!transitionTarget?.business?.id || !transitionReason.trim() || busy) return
    setError(null)
    setBusy(true)
    try {
      const updated = await transitionBusinessSubscription(token, transitionTarget.business.id, {
        state: nextState,
        graceEndsAt: graceEndsAt ? new Date(graceEndsAt).toISOString() : undefined,
        reason: transitionReason.trim(),
      })
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)),
      )
      setTransitionTarget(null)
      setTransitionReason('')
      setGraceEndsAt('')
      setNotice(`Subscription moved to ${updated.status}.`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to transition subscription state.'))
    } finally {
      setBusy(false)
    }
  }

  const handlePlanChangeSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!planChangeTarget?.business?.id || !targetPlanId || !planChangeReason.trim() || busy) return
    setError(null)
    setBusy(true)
    try {
      const updated = await changeBusinessPlan(
        token,
        planChangeTarget.business.id,
        {
          planId: targetPlanId,
          billingCycle: targetCycle,
          invoice: issueInvoice,
          reason: planChangeReason.trim(),
        },
        planChangeKey,
      )
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)),
      )
      setPlanChangeTarget(null)
      setPlanChangeReason('')
      setPlanChangeKey(generateBillingIdempotencyKey('pchange'))
      setNotice(`Business moved to plan ${updated.plan.name}.`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to change business plan.'))
    } finally {
      setBusy(false)
    }
  }

  const paidPublishedPlans = plans.filter((p) => p.status === 'published' && !p.isTrial)

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Subscriptions</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Monitor merchant subscription health, transition states, and switch plans across all businesses.
          </p>
        </div>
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
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLoading(true)
            }}
            placeholder="Search business name..."
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink"
          />
        </div>

        <select
          value={planFilter}
          onChange={(e) => {
            setPlanFilter(e.target.value)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All plans</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | SubscriptionStatus)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All states</option>
          <option value="trialing">Trialing</option>
          <option value="active">Active</option>
          <option value="past_due">Past Due</option>
          <option value="grace_period">Grace Period</option>
          <option value="suspended">Suspended</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          value={cycleFilter}
          onChange={(e) => {
            setCycleFilter(e.target.value as '' | BillingCycle)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All billing cycles</option>
          <option value="monthly">Monthly</option>
          <option value="annual">Annual</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Plan & Cycle</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    Loading subscriptions...
                  </td>
                </tr>
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    No subscriptions match your filters.
                  </td>
                </tr>
              ) : (
                subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-app/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">
                        {sub.business?.name || sub.id}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {sub.access?.readOnly ? 'Read-only' : 'Full access'}
                        {sub.heldByPlatform ? ' · Held by platform' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{sub.plan?.name || '—'}</div>
                      <div className="text-xs capitalize text-ink-muted">
                        {sub.billingCycle || 'trial'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${subStatusTone(sub.status)}`}
                      >
                        {(sub.status || 'unknown').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {formatMinorMoney(sub.outstandingMinor, 'GHS', 2)}
                      {sub.overdueInvoices > 0 && (
                        <div className="text-[11px] text-rose-700">
                          {sub.overdueInvoices} overdue
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTransitionTarget(sub)
                          setNextState(sub.status === 'suspended' ? 'active' : 'suspended')
                        }}
                        className="rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        State
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlanChangeTarget(sub)
                          setTargetPlanId(paidPublishedPlans[0]?.id || '')
                          setPlanChangeKey(generateBillingIdempotencyKey('pchange'))
                        }}
                        className="rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        Change Plan
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={async () => {
                if (!nextCursor) return
                setLoadingMore(true)
                try {
                  const res = await listSuperAdminSubscriptions(token, {
                    planId: planFilter || undefined,
                    status: statusFilter || undefined,
                    billingCycle: cycleFilter || undefined,
                    search: debouncedSearch || undefined,
                    cursor: nextCursor,
                    limit: 25,
                  })
                  setSubscriptions((prev) => [...prev, ...res.subscriptions])
                  setNextCursor(res.nextCursor)
                  setHasMore(res.hasMore)
                } finally {
                  setLoadingMore(false)
                }
              }}
              className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load more subscriptions'}
            </button>
          </div>
        )}
      </div>

      {/* Transition State Modal */}
      {transitionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleTransitionSubmit} className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold text-ink">
                Transition State — {transitionTarget.business?.name}
              </h3>
              <button type="button" onClick={() => setTransitionTarget(null)} className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer">
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Target State *</label>
              <select
                value={nextState}
                onChange={(e) => setNextState(e.target.value as Exclude<SubscriptionStatus, 'trialing'>)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="active">Active</option>
                <option value="past_due">Past Due</option>
                <option value="grace_period">Grace Period</option>
                <option value="suspended">Suspended</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            {(nextState === 'grace_period' || nextState === 'past_due') && (
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Grace Ends At {nextState === 'grace_period' ? '*' : '(optional)'}
                </label>
                <input
                  type="datetime-local"
                  required={nextState === 'grace_period'}
                  value={graceEndsAt}
                  onChange={(e) => setGraceEndsAt(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Reason *</label>
              <input
                type="text"
                required
                value={transitionReason}
                onChange={(e) => setTransitionReason(e.target.value)}
                placeholder="e.g. Agreed on phone with owner"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTransitionTarget(null)} className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer">
                {busy ? 'Saving...' : 'Update State'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Plan Modal */}
      {planChangeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handlePlanChangeSubmit} className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold text-ink">
                Change Plan — {planChangeTarget.business?.name}
              </h3>
              <button type="button" onClick={() => setPlanChangeTarget(null)} className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer">
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Published Paid Plan *</label>
              <select
                required
                value={targetPlanId}
                onChange={(e) => setTargetPlanId(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="">Select plan...</option>
                {paidPublishedPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatMinorMoney(p.monthlyPriceMinor, p.currency, 2)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Billing Cycle *</label>
              <select
                value={targetCycle}
                onChange={(e) => setTargetCycle(e.target.value as BillingCycle)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual (15% off)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input type="checkbox" checked={issueInvoice} onChange={(e) => setIssueInvoice(e.target.checked)} className="h-4 w-4 rounded border-divider text-primary" />
              <span>Issue subscription invoice immediately</span>
            </label>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Reason *</label>
              <input
                type="text"
                required
                value={planChangeReason}
                onChange={(e) => setPlanChangeReason(e.target.value)}
                placeholder="e.g. Owner upgraded via phone"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPlanChangeTarget(null)} className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer">
                {busy ? 'Applying...' : 'Apply Plan Change'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
