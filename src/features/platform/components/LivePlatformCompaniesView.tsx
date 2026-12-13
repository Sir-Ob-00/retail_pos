import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import {
  listSuperAdminPlans,
  type LivePlatformPlan,
  type SubscriptionStatus,
} from '../api/platformBillingApi'
import {
  listSuperAdminBusinesses,
  type LivePlatformBusinessListItem,
  type PlatformBusinessHealthStatus,
  type PlatformBusinessStatus,
} from '../api/platformBusinessesApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'

function statusTone(status: PlatformBusinessStatus): string {
  if (status === 'active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'suspended') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  return 'bg-rose-50 text-rose-800 border border-rose-200/80'
}

function healthTone(status: PlatformBusinessHealthStatus): string {
  if (status === 'healthy') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'attention') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  if (status === 'at_risk') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  return 'bg-app text-ink-muted border border-divider'
}

export function LivePlatformCompaniesView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()
  const token = session?.token || ''

  const [plans, setPlans] = useState<LivePlatformPlan[]>([])
  const [statusFilter, setStatusFilter] = useState<'' | PlatformBusinessStatus>('')
  const [subStatusFilter, setSubStatusFilter] = useState<'' | SubscriptionStatus>('')
  const [planFilter, setPlanFilter] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [businesses, setBusinesses] = useState<LivePlatformBusinessListItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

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
        const res = await listSuperAdminBusinesses(token, {
          status: statusFilter || undefined,
          subscriptionStatus: subStatusFilter || undefined,
          planId: planFilter || undefined,
          search: debouncedSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setBusinesses(res.businesses)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load businesses.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, statusFilter, subStatusFilter, planFilter, debouncedSearch, refreshTick])

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Businesses</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Monitor merchant health, MRR, usage, subscriptions, and lifecycle governance across RetailPOS.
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
          <Link
            to="/platform/businesses/new"
            className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Onboard Business</span>
          </Link>
        </div>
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
            placeholder="Search business or owner..."
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | PlatformBusinessStatus)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All account statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="closed">Closed</option>
        </select>

        <select
          value={subStatusFilter}
          onChange={(e) => {
            setSubStatusFilter(e.target.value as '' | SubscriptionStatus)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All subscription states</option>
          <option value="trialing">Trialing</option>
          <option value="active">Active</option>
          <option value="past_due">Past Due</option>
          <option value="grace_period">Grace Period</option>
          <option value="suspended">Suspended</option>
          <option value="cancelled">Cancelled</option>
        </select>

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
      </div>

      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Business & Owner</th>
                <th className="px-4 py-3">Plan & State</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3 text-right">MRR</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    Loading businesses...
                  </td>
                </tr>
              ) : businesses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    No businesses match your filters.
                  </td>
                </tr>
              ) : (
                businesses.map((biz) => (
                  <tr key={biz.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        to={`/platform/businesses/${encodeURIComponent(biz.id)}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {biz.name}
                      </Link>
                      <div className="text-xs text-ink-muted">
                        {biz.owner ? `${biz.owner.fullName} · ${biz.owner.email}` : biz.city || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-ink">
                        {biz.subscription?.plan?.name || '—'}
                      </div>
                      <div className="capitalize text-ink-muted">
                        {biz.subscription?.status?.replace('_', ' ') || 'none'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted tabular-nums">
                      {biz.usage.branches}B · {biz.usage.staff}S · {biz.usage.tills}T
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatMinorMoney(biz.mrrMinor, biz.currency, 2)}
                      {biz.overdueInvoices > 0 && (
                        <div className="text-[11px] font-normal text-rose-700">
                          {biz.overdueInvoices} overdue
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${healthTone(biz.health.status)}`}
                      >
                        {biz.health.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${statusTone(biz.status)}`}
                      >
                        {biz.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/platform/businesses/${encodeURIComponent(biz.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>Manage</span>
                      </Link>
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
                  const res = await listSuperAdminBusinesses(token, {
                    status: statusFilter || undefined,
                    subscriptionStatus: subStatusFilter || undefined,
                    planId: planFilter || undefined,
                    search: debouncedSearch || undefined,
                    cursor: nextCursor,
                    limit: 25,
                  })
                  setBusinesses((prev) => [...prev, ...res.businesses])
                  setNextCursor(res.nextCursor)
                  setHasMore(res.hasMore)
                } finally {
                  setLoadingMore(false)
                }
              }}
              className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load more businesses'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
