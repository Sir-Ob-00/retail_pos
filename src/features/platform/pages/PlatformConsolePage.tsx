import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { PlatformInvoiceStatus, SubscriptionStatus } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon, PlusIcon, ReceiptIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

const SERVICES_HEALTH = [
  { name: 'POS Checkout Gateway', status: 'Operational', latency: '42 ms', uptime: '99.98%' },
  { name: 'Offline Sync Ingest', status: 'Operational', latency: '68 ms', uptime: '99.95%' },
  { name: 'Billing & Entitlements', status: 'Operational', latency: '51 ms', uptime: '99.99%' },
  { name: 'Receipt & GRN Storage', status: 'Operational', latency: '37 ms', uptime: '100.0%' },
]

export function PlatformConsolePage() {
  const {
    platformBusinesses,
    platformInvoices,
    platformSettings,
    supportSessions,
    plans,
    revokeSupportAccess,
    markPlatformInvoicePaid,
  } = useWorkspaceData()

  const [notice, setNotice] = useState<string | null>(null)

  const totalMrr = platformBusinesses.reduce((sum, b) => sum + b.mrr, 0)
  const totalArr = totalMrr * 12
  const activeCount = platformBusinesses.filter((b) => b.status === 'Active').length
  const trialCount = platformBusinesses.filter((b) => b.status === 'Trial').length
  const atRiskAccounts = platformBusinesses.filter(
    (b) => b.status === 'Past Due' || b.status === 'Grace Period' || b.status === 'Suspended',
  )
  const totalShops = platformBusinesses.reduce((sum, b) => sum + b.activeShops, 0)
  const totalTills = platformBusinesses.reduce((sum, b) => sum + b.activeTills, 0)
  const onlineTills = platformBusinesses.reduce((sum, b) => sum + b.onlineTills, 0)
  const activeSupportSessions = supportSessions.filter((s) => s.status === 'Active')

  const paidInvoices = platformInvoices.filter((i) => i.status === 'Paid')
  const pastDueInvoices = platformInvoices.filter((i) => i.status === 'Past Due')
  const pendingInvoices = platformInvoices.filter((i) => i.status === 'Pending')
  const collectedTotal = paidInvoices.reduce((s, i) => s + i.amount, 0)
  const overdueTotal = pastDueInvoices.reduce((s, i) => s + i.amount, 0)
  const billableTotal = collectedTotal + overdueTotal + pendingInvoices.reduce((s, i) => s + i.amount, 0)
  const collectionRate = billableTotal > 0 ? Math.round((collectedTotal / billableTotal) * 100) : 100

  const mrrTrendData = useMemo(() => {
    const multipliers = [
      { month: 'Jul', factor: 0.54 },
      { month: 'Aug', factor: 0.63 },
      { month: 'Sep', factor: 0.72 },
      { month: 'Oct', factor: 0.82 },
      { month: 'Nov', factor: 0.91 },
      { month: 'Dec', factor: 1.0 },
    ]
    return multipliers.map((m) => ({
      month: m.month,
      mrr: Math.round(totalMrr * m.factor),
    }))
  }, [totalMrr])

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

  const billingChartData = useMemo(
    () => [
      { status: 'Paid', amount: collectedTotal, color: '#059669' },
      { status: 'Pending', amount: pendingInvoices.reduce((s, i) => s + i.amount, 0), color: '#0284c7' },
      { status: 'Past Due', amount: overdueTotal, color: '#d97706' },
    ],
    [collectedTotal, pendingInvoices, overdueTotal],
  )

  const lifecycleBreakdown = useMemo(() => {
    const statuses: { label: SubscriptionStatus; bar: string }[] = [
      { label: 'Active', bar: 'bg-emerald-500' },
      { label: 'Trial', bar: 'bg-sky-500' },
      { label: 'Past Due', bar: 'bg-amber-500' },
      { label: 'Grace Period', bar: 'bg-amber-400' },
      { label: 'Suspended', bar: 'bg-rose-500' },
    ]
    const total = Math.max(1, platformBusinesses.length)
    return statuses.map((item) => {
      const count = platformBusinesses.filter((b) => b.status === item.label).length
      return { ...item, count, pct: Math.round((count / total) * 100) }
    })
  }, [platformBusinesses])

  const statusPill = (status: SubscriptionStatus) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Trial') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (status === 'Past Due' || status === 'Grace Period') {
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    }
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const invoicePill = (status: PlatformInvoiceStatus) => {
    if (status === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (status === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const handleExportSnapshot = () => {
    downloadCsvFile(`super_admin_snapshot_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Company', 'Owner', 'Plan', 'Cycle', 'Status', 'Shops', 'Tills Online', 'MRR', 'Health'],
      ...platformBusinesses.map((b) => [
        b.name,
        b.ownerName,
        b.planId,
        b.billingCycle || 'monthly',
        b.status,
        `${b.activeShops}/${b.maxShops}`,
        `${b.onlineTills}/${b.activeTills}`,
        b.mrr,
        b.healthStatus,
      ]),
    ])
    setNotice(`Exported platform snapshot for ${platformBusinesses.length} companies.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Super Admin Overview
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            SaaS revenue, tenant health, billing collections, and platform infrastructure
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportSnapshot}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/invoices/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            <ReceiptIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Issue Invoice</span>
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

      {platformSettings.maintenanceBanner.trim() && (
        <Alert variant="warning" className="text-sm">
          <strong>Maintenance Notice Active:</strong> {platformSettings.maintenanceBanner}
        </Alert>
      )}

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Total Companies</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {platformBusinesses.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activeCount} active · {trialCount} trial · {atRiskAccounts.length} at risk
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

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Collected Revenue</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums truncate">
            GHS {formatMoney(collectedTotal)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {paidInvoices.length} paid invoices · {collectionRate}% collected
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 min-w-0 ${
            overdueTotal > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm sm:text-base font-bold text-black">Past Due Balance</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums truncate ${
              overdueTotal > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            GHS {formatMoney(overdueTotal)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {pastDueInvoices.length} overdue invoice{pastDueInvoices.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Fleet Online</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {onlineTills} / {totalTills}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            Tills online across {totalShops} shops
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Support Sessions</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {activeSupportSessions.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {activeSupportSessions.length > 0 ? 'Timed access currently active' : 'No active escalations'}
          </p>
        </div>
      </div>

      {/* 4 Live SaaS Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. MRR Trend */}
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
                  <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`GHS ${formatMoney(Number(v ?? 0))}`, 'MRR']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e5e7eb', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="mrr"
                  stroke="#1d4ed8"
                  strokeWidth={2.2}
                  fill="url(#mrrGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Plan Distribution */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              MRR by Subscription Tier
            </h2>
            <Link to="/platform/plans" className="text-xs font-semibold text-primary hover:underline">
              Manage plans &rarr;
            </Link>
          </div>
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planBreakdownData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="plan" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`GHS ${formatMoney(Number(v ?? 0))}`, 'MRR']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e5e7eb', fontSize: 12 }}
                />
                <Bar dataKey="mrr" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={46} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Invoice Collection Status */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Billing &amp; Invoice Status
            </h2>
            <Link to="/platform/subscriptions" className="text-xs font-semibold text-primary hover:underline">
              Billing ledger &rarr;
            </Link>
          </div>
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={billingChartData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`GHS ${formatMoney(Number(v ?? 0))}`, 'Total']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e5e7eb', fontSize: 12 }}
                />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={52}>
                  {billingChartData.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Company Lifecycle Breakdown */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Subscription Lifecycle Split
            </h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {platformBusinesses.length} total tenants
            </span>
          </div>
          <div className="space-y-3.5 my-auto">
            {lifecycleBreakdown.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{row.label}</span>
                  <span className="text-ink-muted tabular-nums">
                    {row.count} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.bar} transition-all`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Attention Queue + Core Services Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Attention Required
            </h2>
            <Link to="/platform/support" className="text-xs font-semibold text-primary hover:underline">
              Support &amp; fleet &rarr;
            </Link>
          </div>

          {atRiskAccounts.length === 0 && activeSupportSessions.length === 0 ? (
            <p className="text-xs text-ink-muted py-4">
              All tenant accounts are in good standing with no active support escalations.
            </p>
          ) : (
            <div className="divide-y divide-divider/60">
              {atRiskAccounts.map((biz) => (
                <div key={biz.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="text-xs sm:text-sm font-semibold text-ink hover:text-primary hover:underline truncate block"
                    >
                      {biz.name}
                    </Link>
                    <p className="text-xs text-ink-muted truncate">
                      {biz.ownerName} · {biz.planId} plan · Renewal {biz.renewalDate || '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(biz.status)}`}>
                      {biz.status}
                    </span>
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="inline-flex items-center h-7.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition"
                    >
                      Resolve
                    </Link>
                  </div>
                </div>
              ))}

              {activeSupportSessions.map((sess) => (
                <div key={sess.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                      Support Session: {sess.businessName}
                    </p>
                    <p className="text-xs text-ink-muted truncate">
                      {sess.reason} · {sess.durationMinutes} min grant
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      revokeSupportAccess(sess.id)
                      setNotice(`Revoked support session ${sess.id} for ${sess.businessName}.`)
                    }}
                    className="inline-flex items-center h-7.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Platform Services Health
            </h2>
            <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              All Operational
            </span>
          </div>
          <div className="divide-y divide-divider/60">
            {SERVICES_HEALTH.map((svc) => (
              <div key={svc.name} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-ink">{svc.name}</p>
                  <p className="text-[11px] text-ink-muted">Latency {svc.latency}</p>
                </div>
                <div className="text-right">
                  <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    {svc.status}
                  </span>
                  <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">{svc.uptime}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Summary Tables: Recent Companies + Recent Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Recent Companies
            </h2>
            <Link to="/platform/companies" className="text-xs font-semibold text-primary hover:underline">
              View all ({platformBusinesses.length}) &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Company</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">MRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {platformBusinesses.slice(0, 5).map((biz) => (
                  <tr key={biz.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-2.5 px-4">
                      <Link
                        to={`/platform/businesses/${biz.id}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {biz.name}
                      </Link>
                      <div className="text-[11px] text-ink-muted">{biz.ownerName}</div>
                    </td>
                    <td className="py-2.5 px-3 capitalize font-medium text-ink">{biz.planId}</td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(biz.status)}`}>
                        {biz.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-ink tabular-nums">
                      {biz.currency} {formatMoney(biz.mrr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Recent SaaS Invoices
            </h2>
            <Link to="/platform/subscriptions" className="text-xs font-semibold text-primary hover:underline">
              View all ({platformInvoices.length}) &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Invoice / Company</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {platformInvoices.slice(0, 5).map((inv) => (
                  <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-ink">{inv.id}</div>
                      <div className="text-[11px] text-ink-muted truncate max-w-[170px]">{inv.businessName}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${invoicePill(inv.status)}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {inv.currency} {formatMoney(inv.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {inv.status === 'Pending' || inv.status === 'Past Due' ? (
                        <button
                          type="button"
                          onClick={() => {
                            markPlatformInvoicePaid(inv.id)
                            setNotice(`Marked ${inv.id} Paid and synced ${inv.businessName}.`)
                          }}
                          className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <Link
                          to={`/platform/businesses/${inv.businessId}`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Company
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}

export default PlatformConsolePage
