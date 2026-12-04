import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformCompaniesPage() {
  const { platformBusinesses, plans } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | SubscriptionStatus>('All')
  const [planFilter, setPlanFilter] = useState<'All' | SubscriptionPlanId>('All')
  const [healthFilter, setHealthFilter] = useState<'All' | 'Healthy' | 'Degraded' | 'Critical'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformBusinesses.filter((b) => {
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
  }, [platformBusinesses, statusFilter, planFilter, healthFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalMrr = filtered.reduce((sum, b) => sum + b.mrr, 0)
  const activeCount = filtered.filter((b) => b.status === 'Active').length
  const trialCount = filtered.filter((b) => b.status === 'Trial').length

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

  const handleExport = () => {
    downloadCsvFile(`platform_companies_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Company', 'Owner', 'Email', 'Country', 'Plan', 'Cycle', 'Status', 'Shops', 'Tills Online', 'MRR', 'Renewal', 'Health'],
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Companies Directory
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage all onboarded businesses, plan quotas, billing cycles, and fleet telemetry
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

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Matching Companies</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-ink tabular-nums">
            {filtered.length}
          </p>
          <p className="text-xs text-ink-muted">{activeCount} active · {trialCount} trial</p>
        </div>
        <div className="rounded-xl border border-primary/25 bg-selected/25 p-4">
          <p className="text-sm font-bold text-black">Filtered MRR</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(totalMrr)}
          </p>
          <p className="text-xs text-ink-muted">Recurring monthly value</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Total Active Shops</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-ink tabular-nums">
            {filtered.reduce((s, b) => s + b.activeShops, 0)}
          </p>
          <p className="text-xs text-ink-muted">
            {filtered.reduce((s, b) => s + b.onlineTills, 0)} / {filtered.reduce((s, b) => s + b.activeTills, 0)} tills online
          </p>
        </div>
      </div>

      {/* Directory Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
          </div>

          <div className="relative w-full lg:w-64">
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
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Company &amp; Owner</th>
                <th className="py-2.5 px-3">Plan &amp; MRR</th>
                <th className="py-2.5 px-3">Status &amp; Renewal</th>
                <th className="py-2.5 px-3">Shop Quota</th>
                <th className="py-2.5 px-3 text-center">Fleet Health</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    No companies match the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((biz) => {
                  const shopPct = Math.min(100, Math.round((biz.activeShops / Math.max(1, biz.maxShops)) * 100))
                  return (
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
                          {biz.status === 'Trial' ? 'Trial ends ' : 'Renews '}
                          {biz.renewalDate || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 w-36">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-semibold text-ink">
                            {biz.activeShops}/{biz.maxShops} shops
                          </span>
                          <span className="text-ink-muted">{biz.onlineTills}/{biz.activeTills} tills</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-app overflow-hidden">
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
                            {biz.pendingSyncEvents} sync queued
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/platform/businesses/${biz.id}`}
                          className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-selected/50 transition"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  )
                })
              )}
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

export default PlatformCompaniesPage
