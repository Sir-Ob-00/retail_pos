import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionStatus } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  BuildingIcon,
  CheckCircleIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

const SERVICES_HEALTH = [
  { name: 'POS Checkout Gateway', status: 'Operational', latency: '42 ms', uptime: '99.98%' },
  { name: 'Offline Sync Ingest', status: 'Operational', latency: '68 ms', uptime: '99.95%' },
  { name: 'Billing & Entitlements', status: 'Operational', latency: '51 ms', uptime: '99.99%' },
  { name: 'Receipt & GRN Storage', status: 'Operational', latency: '37 ms', uptime: '100.0%' },
]

export function PlatformConsolePage() {
  const { platformBusinesses, supportSessions, revokeSupportAccess } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | SubscriptionStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformBusinesses.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false
      if (!q) return true
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
      )
    })
  }, [platformBusinesses, statusFilter, searchQuery])

  const totalMrr = platformBusinesses.reduce((sum, b) => sum + b.mrr, 0)
  const totalTills = platformBusinesses.reduce((sum, b) => sum + b.activeTills, 0)
  const onlineTills = platformBusinesses.reduce((sum, b) => sum + b.onlineTills, 0)
  const activeSupport = supportSessions.filter((s) => s.status === 'Active')

  const statusPill = (status: SubscriptionStatus) => {
    if (status === 'Active') return 'bg-emerald-100 text-emerald-800'
    if (status === 'Trial') return 'bg-sky-100 text-sky-900'
    if (status === 'Past Due' || status === 'Grace Period') return 'bg-amber-100 text-amber-900'
    return 'bg-rose-100 text-rose-800'
  }

  return (
    <div className="space-y-4 pb-8">
      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            Platform Operator Console
          </h1>
          <p className="text-xs text-ink-muted">
            Multi-tenant business accounts, plan entitlements, device/service health, and time-limited support access
          </p>
        </div>
        <Link
          to="/audit"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-selected/40 transition"
        >
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          <span>View Platform Audit Trail</span>
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Business Accounts</span>
            <BuildingIcon className="h-4 w-4 text-primary" />
          </div>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1.5">
            {platformBusinesses.length}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Monthly Recurring</span>
            <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1.5">
            GHS {formatMoney(totalMrr)}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Till Fleet Online</span>
            <RefreshCwIcon className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1.5">
            {onlineTills} / {totalTills}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Active Support Grants</span>
            <StoreIcon className="h-4 w-4 text-amber-600" />
          </div>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1.5">
            {activeSupport.length}
          </p>
        </div>
      </div>

      {/* Service Health Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SERVICES_HEALTH.map((svc) => (
          <div
            key={svc.name}
            className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink truncate">{svc.name}</p>
              <p className="text-[11px] text-ink-muted">
                {svc.latency} · {svc.uptime}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
              {svc.status}
            </span>
          </div>
        ))}
      </div>

      {/* Active Time-Limited Support Access Sessions */}
      {supportSessions.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
          <h2 className="font-heading text-sm font-bold text-amber-950">
            Time-Limited Support Access Sessions
          </h2>
          <div className="space-y-2">
            {supportSessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-surface px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-ink">{sess.id}</span> ·{' '}
                  <strong>{sess.businessName}</strong> · {sess.durationMinutes} min · Reason:{' '}
                  <span className="text-ink-muted">{sess.reason}</span>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    Expires: {new Date(sess.expiresAt).toLocaleTimeString()} · Status:{' '}
                    <strong>{sess.status}</strong>
                  </div>
                </div>
                {sess.status === 'Active' && (
                  <button
                    type="button"
                    onClick={() => {
                      revokeSupportAccess(sess.id)
                      setNotice(`Support session ${sess.id} revoked immediately.`)
                    }}
                    className="h-8 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                  >
                    Revoke Now
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Business Accounts Table */}
      <div className="rounded-xl border border-primary/15 bg-surface shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-primary/15 bg-selected/45 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
            Business Accounts ({filtered.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter businesses by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | SubscriptionStatus)}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              {(['All', 'Trial', 'Active', 'Past Due', 'Grace Period', 'Suspended', 'Cancelled'] as const).map(
                (st) => (
                  <option key={st} value={st}>
                    {st === 'All' ? 'All Statuses' : st}
                  </option>
                ),
              )}
            </select>
            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search business or owner..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-primary/15 bg-selected/30 text-[11px] font-bold uppercase tracking-wider text-primary">
                <th className="py-2.5 px-4">Business / Owner</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3">Subscription</th>
                <th className="py-2.5 px-3 text-center">Shops / Tills</th>
                <th className="py-2.5 px-3 text-center">Health</th>
                <th className="py-2.5 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {filtered.map((biz) => (
                <tr key={biz.id} className="even:bg-selected/20 hover:bg-selected/45 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink">{biz.name}</div>
                    <div className="text-xs text-ink-muted">
                      {biz.ownerName} · {biz.ownerEmail}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="capitalize font-semibold text-ink">{biz.planId}</span>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {biz.currency} {formatMoney(biz.mrr)}/mo
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusPill(biz.status)}`}>
                      {biz.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                    <div className="font-semibold text-ink">
                      {biz.activeShops}/{biz.maxShops} shops
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {biz.onlineTills}/{biz.activeTills} tills online
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        biz.healthStatus === 'Healthy'
                          ? 'bg-emerald-100 text-emerald-800'
                          : biz.healthStatus === 'Degraded'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {biz.healthStatus}
                    </span>
                    {biz.pendingSyncEvents > 0 && (
                      <div className="text-[10px] text-amber-800 mt-0.5">
                        {biz.pendingSyncEvents} queued
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-selected/50 transition"
                    >
                      Inspect →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default PlatformConsolePage
