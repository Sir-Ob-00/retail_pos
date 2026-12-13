import { useContext, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LivePlatformCompaniesView } from '../components/LivePlatformCompaniesView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

type ViewMode = 'list' | 'cards'
type SortOption = 'newest' | 'revenue_desc' | 'shops_desc' | 'name_asc'

function companyInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function PlatformCompaniesPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LivePlatformCompaniesView />
  }
  return <LegacyPlatformCompaniesPage />
}

function LegacyPlatformCompaniesPage() {
  const { platformBusinesses, plans, updatePlatformBusiness } = useWorkspaceData()

  const [viewMode, setViewMode] = useState<ViewMode>('cards')
  const [sortBy, setSortBy] = useState<SortOption>('newest')
  const [statusFilter, setStatusFilter] = useState<'All' | SubscriptionStatus>('All')
  const [planFilter, setPlanFilter] = useState<'All' | SubscriptionPlanId>('All')
  const [healthFilter, setHealthFilter] = useState<'All' | 'Healthy' | 'Degraded' | 'Critical'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [notice, setNotice] = useState<string | null>(null)

  const hasActiveFilters =
    statusFilter !== 'All' ||
    planFilter !== 'All' ||
    healthFilter !== 'All' ||
    searchQuery.trim() !== ''

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = platformBusinesses.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false
      if (planFilter !== 'All' && b.planId !== planFilter) return false
      if (healthFilter !== 'All' && b.healthStatus !== healthFilter) return false
      if (!q) return true
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.country.toLowerCase().includes(q)
      )
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'revenue_desc') return b.mrr - a.mrr
      if (sortBy === 'shops_desc') return b.activeShops - a.activeShops
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name)
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [platformBusinesses, statusFilter, planFilter, healthFilter, searchQuery, sortBy])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const monthlyRevenue = filtered
    .filter((b) => b.status === 'Active')
    .reduce((sum, b) => sum + b.mrr, 0)
  const activeCount = filtered.filter((b) => b.status === 'Active').length
  const trialCount = filtered.filter((b) => b.status === 'Trial').length
  const atRiskCount = filtered.filter(
    (b) => b.status === 'Past Due' || b.status === 'Grace Period' || b.status === 'Suspended',
  ).length
  const totalShops = filtered.reduce((s, b) => s + b.activeShops, 0)
  const onlineTills = filtered.reduce((s, b) => s + b.onlineTills, 0)
  const totalTills = filtered.reduce((s, b) => s + b.activeTills, 0)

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

  const resetFilters = () => {
    setStatusFilter('All')
    setPlanFilter('All')
    setHealthFilter('All')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const handleToggleSuspend = (bizId: string, bizName: string, currentStatus: SubscriptionStatus) => {
    const nextStatus: SubscriptionStatus = currentStatus === 'Suspended' ? 'Active' : 'Suspended'
    updatePlatformBusiness(
      bizId,
      { status: nextStatus, healthStatus: nextStatus === 'Suspended' ? 'Critical' : 'Healthy' },
      nextStatus === 'Suspended'
        ? 'Suspended from Companies directory'
        : 'Reactivated from Companies directory',
    )
    setNotice(`${bizName} is now ${nextStatus}.`)
  }

  const handleExport = () => {
    downloadCsvFile(`platform_companies_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Company', 'Owner', 'Email', 'Country', 'Plan', 'Cycle', 'Status', 'Shops', 'Tills Online', 'Monthly Revenue', 'Renewal', 'Health'],
      ...filtered.map((b) => [
        b.id,
        b.name,
        b.ownerName,
        b.ownerEmail,
        b.country,
        b.planId,
        b.billingCycle || 'monthly',
        b.status,
        `${b.activeShops}/${b.maxShops}`,
        `${b.onlineTills}/${b.activeTills}`,
        b.mrr,
        b.renewalDate || '',
        b.healthStatus,
      ]),
    ])
    setNotice(`Exported ${filtered.length} company records to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Companies
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            View and manage all onboarded businesses, plans, shops, and account status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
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

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Companies</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {filtered.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activeCount} active · {trialCount} trial
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Monthly Revenue</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(monthlyRevenue)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            From {activeCount} active paid
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Shops</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {totalShops}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {onlineTills} / {totalTills} tills online
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">At Risk</p>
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

      {/* Filters + Search + View Mode Toolbar */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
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
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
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

            <select
              aria-label="Filter by health"
              value={healthFilter}
              onChange={(e) => {
                setHealthFilter(e.target.value as 'All' | 'Healthy' | 'Degraded' | 'Critical')
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Health</option>
              <option value="Healthy">Healthy</option>
              <option value="Degraded">Degraded</option>
              <option value="Critical">Critical</option>
            </select>

            <select
              aria-label="Sort companies"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="newest">Sort: Newest</option>
              <option value="revenue_desc">Sort: Highest Revenue</option>
              <option value="shops_desc">Sort: Most Shops</option>
              <option value="name_asc">Sort: Name A–Z</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-60">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search company, owner, email..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>

            {/* Cards / List Segmented Switcher */}
            <div
              role="group"
              aria-label="Companies view mode"
              className="inline-flex rounded-lg border border-divider bg-app/70 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex items-center gap-1.5 h-7.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex items-center gap-1.5 h-7.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {paginated.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No companies found</p>
            <p className="text-xs text-ink-muted">
              Try adjusting your filters or onboard a new company.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          /* LIST VIEW (TABLE) */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Company</th>
                  <th className="py-2.5 px-3">Plan &amp; Fee</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Shops &amp; Tills</th>
                  <th className="py-2.5 px-3 text-center">Health</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((biz) => {
                  const shopPct = Math.min(100, Math.round((biz.activeShops / Math.max(1, biz.maxShops)) * 100))
                  return (
                    <tr key={biz.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app border border-divider font-heading text-xs font-bold text-ink">
                            {companyInitials(biz.name)}
                          </div>
                          <div className="min-w-0">
                            <Link
                              to={`/platform/businesses/${biz.id}`}
                              className="font-semibold text-ink hover:text-primary hover:underline block truncate"
                            >
                              {biz.name}
                            </Link>
                            <div className="text-xs text-ink-muted truncate">
                              {biz.ownerName} · {biz.ownerEmail}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="capitalize font-semibold text-ink">
                          {biz.planId}{' '}
                          <span className="text-[11px] font-normal text-ink-muted">
                            ({biz.billingCycle || 'monthly'})
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {biz.currency} {formatMoney(biz.mrr)}/mo
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(biz.status)}`}>
                          {biz.status}
                        </span>
                        <div className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                          {biz.status === 'Trial' ? 'Ends ' : 'Renews '}
                          {biz.renewalDate || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 min-w-[150px]">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-semibold text-ink">
                            {biz.activeShops}/{biz.maxShops} shops
                          </span>
                          <span className="text-ink-muted">
                            {biz.onlineTills}/{biz.activeTills} tills
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-app overflow-hidden">
                          <div
                            className={`h-full rounded-full ${shopPct >= 90 ? 'bg-amber-500' : 'bg-primary'}`}
                            style={{ width: `${shopPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${healthPill(biz.healthStatus)}`}>
                          {biz.healthStatus}
                        </span>
                        {biz.pendingSyncEvents > 0 && (
                          <div className="text-[10px] text-amber-800 mt-0.5 tabular-nums">
                            {biz.pendingSyncEvents} queued
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/platform/businesses/${biz.id}`}
                            title="Manage company"
                            aria-label={`Manage ${biz.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </Link>
                          <Link
                            to={`/platform/invoices/new?businessId=${biz.id}`}
                            title="Issue invoice"
                            aria-label={`Issue invoice for ${biz.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition"
                          >
                            <ReceiptIcon className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(biz.id, biz.name, biz.status)}
                            title={biz.status === 'Suspended' ? 'Activate company' : 'Suspend company'}
                            aria-label={
                              biz.status === 'Suspended'
                                ? `Activate ${biz.name}`
                                : `Suspend ${biz.name}`
                            }
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                              biz.status === 'Suspended'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50'
                            }`}
                          >
                            {biz.status === 'Suspended' ? (
                              <CheckCircleIcon className="h-4 w-4" />
                            ) : (
                              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                <circle cx="12" cy="12" r="9" />
                                <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* CARDS VIEW */
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-app/30">
            {paginated.map((biz) => {
              const shopPct = Math.min(100, Math.round((biz.activeShops / Math.max(1, biz.maxShops)) * 100))
              return (
                <div
                  key={biz.id}
                  className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition"
                >
                  {/* Card Top: Identity & Status */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app border border-divider font-heading text-xs font-bold text-ink">
                          {companyInitials(biz.name)}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/platform/businesses/${biz.id}`}
                            className="font-heading text-sm font-bold text-ink hover:text-primary hover:underline block truncate"
                          >
                            {biz.name}
                          </Link>
                          <p className="text-xs text-ink-muted truncate">{biz.ownerName}</p>
                        </div>
                      </div>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${statusPill(biz.status)}`}>
                        {biz.status}
                      </span>
                    </div>

                    <p className="text-xs text-ink-muted truncate">
                      {biz.ownerEmail} · {biz.country}
                    </p>

                    {/* Key Metrics Row */}
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-app/70 p-2.5 text-center">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Monthly</p>
                        <p className="font-heading text-xs font-bold text-primary tabular-nums mt-0.5">
                          {biz.currency} {formatMoney(biz.mrr)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Shops</p>
                        <p className="font-heading text-xs font-bold text-ink tabular-nums mt-0.5">
                          {biz.activeShops} / {biz.maxShops}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Tills</p>
                        <p className="font-heading text-xs font-bold text-ink tabular-nums mt-0.5">
                          {biz.onlineTills} / {biz.activeTills}
                        </p>
                      </div>
                    </div>

                    {/* Shop Quota Progress */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="capitalize font-semibold text-ink">
                          {biz.planId} plan ({biz.billingCycle || 'monthly'})
                        </span>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${healthPill(biz.healthStatus)}`}>
                          {biz.healthStatus}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                        <div
                          className={`h-full rounded-full ${shopPct >= 90 ? 'bg-amber-500' : 'bg-primary'}`}
                          style={{ width: `${shopPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
                        <span>
                          {biz.status === 'Trial' ? 'Trial ends ' : 'Renews '}
                          {biz.renewalDate || '—'}
                        </span>
                        {biz.pendingSyncEvents > 0 && (
                          <span className="text-amber-800 font-medium">{biz.pendingSyncEvents} sync queued</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-divider/70">
                    <span className="text-[11px] text-ink-muted">
                      Active {biz.lastActivityAt}
                    </span>

                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/platform/businesses/${biz.id}`}
                        title="Manage company"
                        aria-label={`Manage ${biz.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                      >
                        <EyeIcon className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`/platform/invoices/new?businessId=${biz.id}`}
                        title="Issue invoice"
                        aria-label={`Issue invoice for ${biz.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition"
                      >
                        <ReceiptIcon className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(biz.id, biz.name, biz.status)}
                        title={biz.status === 'Suspended' ? 'Activate company' : 'Suspend company'}
                        aria-label={
                          biz.status === 'Suspended'
                            ? `Activate ${biz.name}`
                            : `Suspend ${biz.name}`
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                          biz.status === 'Suspended'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50'
                        }`}
                      >
                        {biz.status === 'Suspended' ? (
                          <CheckCircleIcon className="h-4 w-4" />
                        ) : (
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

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

export default PlatformCompaniesPage
