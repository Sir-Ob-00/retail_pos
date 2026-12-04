import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

const SERVICES_HEALTH = [
  { name: 'POS Checkout Gateway', status: 'Operational', latency: '42 ms', uptime: '99.98%' },
  { name: 'Offline Sync Ingest', status: 'Operational', latency: '68 ms', uptime: '99.95%' },
  { name: 'Billing & Entitlements', status: 'Operational', latency: '51 ms', uptime: '99.99%' },
  { name: 'Receipt & GRN Storage', status: 'Operational', latency: '37 ms', uptime: '100.0%' },
]

export function PlatformConsolePage() {
  const { platformBusinesses, supportSessions, plans, revokeSupportAccess } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | SubscriptionStatus>('All')
  const [planFilter, setPlanFilter] = useState<'All' | SubscriptionPlanId>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformBusinesses.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false
      if (planFilter !== 'All' && b.planId !== planFilter) return false
      if (!q) return true
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
      )
    })
  }, [platformBusinesses, statusFilter, planFilter, searchQuery])

  const totalMrr = platformBusinesses.reduce((sum, b) => sum + b.mrr, 0)
  const totalArr = totalMrr * 12
  const activeCount = platformBusinesses.filter((b) => b.status === 'Active').length
  const trialCount = platformBusinesses.filter((b) => b.status === 'Trial').length
  const atRiskCount = platformBusinesses.filter(
    (b) => b.status === 'Past Due' || b.status === 'Grace Period' || b.status === 'Suspended',
  ).length
  const totalShops = platformBusinesses.reduce((sum, b) => sum + b.activeShops, 0)
  const totalTills = platformBusinesses.reduce((sum, b) => sum + b.activeTills, 0)
  const onlineTills = platformBusinesses.reduce((sum, b) => sum + b.onlineTills, 0)

  // Live 6-month MRR trajectory anchored to live totalMrr
  const mrrTrendData = useMemo(() => {
    const multipliers = [
      { month: 'Jul', factor: 0.56 },
      { month: 'Aug', factor: 0.64 },
      { month: 'Sep', factor: 0.74 },
      { month: 'Oct', factor: 0.83 },
      { month: 'Nov', factor: 0.92 },
      { month: 'Dec', factor: 1.0 },
    ]
    return multipliers.map((m) => ({
      month: m.month,
      mrr: Math.round(totalMrr * m.factor),
    }))
  }, [totalMrr])

  // Live plan breakdown chart
  const planBreakdownData = useMemo(() => {
    return plans.map((plan) => {
      const matching = platformBusinesses.filter((b) => b.planId === plan.id)
      return {
        plan: plan.name,
        companies: matching.length,
        mrr: matching.reduce((sum, b) => sum + b.mrr, 0),
      }
    })
  }, [plans, platformBusinesses])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const statusPill = (status: SubscriptionStatus) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Trial') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (status === 'Past Due' || status === 'Grace Period') {
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    }
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const healthPill = (health: 'Healthy' | 'Degraded' | 'Critical') => {
    if (health === 'Healthy') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (health === 'Degraded') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleExportCompanies = () => {
    downloadCsvFile(`platform_companies_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Company', 'Owner', 'Email', 'Plan', 'Status', 'Active Shops', 'Max Shops', 'Online Tills', 'MRR', 'Health'],
      ...filtered.map((b) => [
        b.id,
        b.name,
        b.ownerName,
        b.ownerEmail,
        b.planId,
        b.status,
        b.activeShops,
        b.maxShops,
        `${b.onlineTills}/${b.activeTills}`,
        b.mrr,
        b.healthStatus,
      ]),
    ])
    setNotice(`Exported ${filtered.length} company accounts to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Super Admin Dashboard
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Onboard companies, manage SaaS plans, monitor till health, and audit support access
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCompanies}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/audit"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            <ShieldCheckIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Audit Log</span>
          </Link>
          <Link
            to="/platform/businesses/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Onboard Company</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Total Companies</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {platformBusinesses.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activeCount} active · {trialCount} trial
          </p>
        </div>

        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Monthly Recurring</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(totalMrr)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums truncate">
            ARR GHS {formatMoney(totalArr)}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Fleet Online</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {onlineTills} / {totalTills}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            Tills across {totalShops} shops
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 min-w-0 ${
            atRiskCount > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-emerald-200/80 bg-emerald-50/35'
          }`}
        >
          <p className="text-sm sm:text-base font-bold text-black">Billing Alerts</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums ${
              atRiskCount > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {atRiskCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {atRiskCount > 0 ? 'Past due or suspended' : 'All accounts healthy'}
          </p>
        </div>
      </div>

      {/* 2 SaaS Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* MRR Trend */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Platform MRR Growth
            </h2>
            <span className="text-xs text-ink-muted">Last 6 months (GHS)</span>
          </div>
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mrrTrendData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="platformMrrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.7} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#6B7280', fontSize: 11 }} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const val = Number(payload[0].value || 0)
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                          <p className="font-semibold text-ink">{label} 2026</p>
                          <p className="mt-0.5 font-semibold text-primary tabular-nums">
                            GHS {formatMoney(val)} MRR
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="mrr"
                  stroke="var(--color-primary, #6B336F)"
                  strokeWidth={2}
                  fill="url(#platformMrrGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* MRR & Companies by Plan */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Revenue by Plan Tier
            </h2>
            <span className="text-xs text-ink-muted">Live MRR (GHS)</span>
          </div>
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planBreakdownData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.7} />
                <XAxis dataKey="plan" tickLine={false} axisLine={false} tick={{ fill: '#4B5563', fontSize: 12 }} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload as { plan: string; companies: number; mrr: number }
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                          <p className="font-semibold text-ink">{d.plan} Plan</p>
                          <p className="mt-1 text-ink tabular-nums">GHS {formatMoney(d.mrr)} / mo</p>
                          <p className="text-ink-muted tabular-nums">
                            {d.companies} {d.companies === 1 ? 'company' : 'companies'}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar
                  dataKey="mrr"
                  fill="var(--color-primary, #6B336F)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={52}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Service Health Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {SERVICES_HEALTH.map((svc) => (
          <div
            key={svc.name}
            className="rounded-xl border border-divider bg-surface px-4 py-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate">{svc.name}</p>
              <p className="text-[11px] text-ink-muted tabular-nums">
                {svc.latency} · {svc.uptime}
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 shrink-0">
              {svc.status}
            </span>
          </div>
        ))}
      </div>

      {/* Active Support Sessions */}
      {supportSessions.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
          <h2 className="font-heading text-sm font-bold text-black">
            Time-Limited Support Access Sessions
          </h2>
          <div className="space-y-2">
            {supportSessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider bg-surface px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-ink">{sess.id}</span> ·{' '}
                  <strong>{sess.businessName}</strong> · {sess.durationMinutes} min ·{' '}
                  <span className="text-ink-muted">{sess.reason}</span>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    Expires {new Date(sess.expiresAt).toLocaleTimeString()} ·{' '}
                    <strong>{sess.status}</strong>
                  </div>
                </div>
                {sess.status === 'Active' && (
                  <button
                    type="button"
                    onClick={() => {
                      revokeSupportAccess(sess.id)
                      setNotice(`Support session ${sess.id} revoked.`)
                    }}
                    className="h-8 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Business Accounts Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-divider px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Onboarded Companies ({filtered.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by plan"
              value={planFilter}
              onChange={(e) => {
                setPlanFilter(e.target.value as 'All' | SubscriptionPlanId)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Plans</option>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="enterprise">Enterprise</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | SubscriptionStatus)
                setCurrentPage(1)
              }}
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
                placeholder="Search company or owner..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Company / Owner</th>
                <th className="py-2.5 px-3">Plan / MRR</th>
                <th className="py-2.5 px-3">Subscription</th>
                <th className="py-2.5 px-3 text-center">Shops / Tills</th>
                <th className="py-2.5 px-3 text-center">Health</th>
                <th className="py-2.5 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.map((biz) => (
                <tr key={biz.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-3 px-4">
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {biz.name}
                    </Link>
                    <div className="text-xs text-ink-muted">
                      {biz.ownerName} · {biz.ownerEmail}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="capitalize font-semibold text-ink">{biz.planId}</div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {biz.currency} {formatMoney(biz.mrr)}/mo
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                        biz.status,
                      )}`}
                    >
                      {biz.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                    <div className="font-semibold text-ink">
                      {biz.activeShops} / {biz.maxShops} shops
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {biz.onlineTills}/{biz.activeTills} tills online
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${healthPill(
                        biz.healthStatus,
                      )}`}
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
                      Inspect
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="companies"
          />
        )}
      </section>
    </div>
  )
}

export default PlatformConsolePage
