import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  PlatformInvoiceStatus,
  SubscriptionPlanId,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformSubscriptionsPage() {
  const {
    platformBusinesses,
    platformInvoices,
    plans,
    markPlatformInvoicePaid,
    voidPlatformInvoice,
    extendPlatformTrial,
    updatePlatformBusiness,
  } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | PlatformInvoiceStatus>('All')
  const [planFilter, setPlanFilter] = useState<'All' | SubscriptionPlanId>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformInvoices.filter((inv) => {
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false
      if (planFilter !== 'All' && inv.planId !== planFilter) return false
      if (!q) return true
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.businessName.toLowerCase().includes(q) ||
        (inv.notes || '').toLowerCase().includes(q)
      )
    })
  }, [platformInvoices, statusFilter, planFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredInvoices.length / pageSize)))
  const paginated = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize)

  const collected = platformInvoices
    .filter((i) => i.status === 'Paid')
    .reduce((s, i) => s + i.amount, 0)
  const pastDue = platformInvoices
    .filter((i) => i.status === 'Past Due')
    .reduce((s, i) => s + i.amount, 0)
  const pending = platformInvoices
    .filter((i) => i.status === 'Pending')
    .reduce((s, i) => s + i.amount, 0)
  const trialCompanies = platformBusinesses.filter((b) => b.status === 'Trial')
  const activePaidCompanies = platformBusinesses.filter((b) => b.status === 'Active')

  const invoicePill = (st: PlatformInvoiceStatus) => {
    if (st === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const handleExportCsv = () => {
    downloadCsvFile(`platform_invoices_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Invoice ID', 'Company', 'Plan', 'Cycle', 'Amount', 'Currency', 'Issued', 'Due', 'Paid At', 'Status', 'Payment Method'],
      ...filteredInvoices.map((inv) => [
        inv.id,
        inv.businessName,
        inv.planId,
        inv.billingCycle,
        inv.amount,
        inv.currency,
        inv.issuedAt,
        inv.dueAt,
        inv.paidAt || '',
        inv.status,
        inv.paymentMethod || '',
      ]),
    ])
    setNotice(`Exported ${filteredInvoices.length} SaaS invoices to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Subscriptions &amp; Billing
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Track SaaS invoices, recover past-due accounts, and convert active trials
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/invoices/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Issue Invoice</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Billing KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Collected Revenue</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums truncate">
            GHS {formatMoney(collected)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {platformInvoices.filter((i) => i.status === 'Paid').length} paid invoices
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            pastDue > 0 ? 'border-amber-200/80 bg-amber-50/35' : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm font-bold text-black">Past Due Balance</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums truncate ${
              pastDue > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            GHS {formatMoney(pastDue)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {platformInvoices.filter((i) => i.status === 'Past Due').length} overdue invoices
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Pending Invoices</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums truncate">
            GHS {formatMoney(pending)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {activePaidCompanies.length} active paid subscriptions
          </p>
        </div>

        <div className="rounded-xl border border-sky-200/80 bg-sky-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Active Trials</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-sky-800 tabular-nums">
            {trialCompanies.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Conversion pipeline</p>
        </div>
      </div>

      {/* Platform-Wide Invoices Ledger */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            SaaS Invoices Ledger ({filteredInvoices.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter invoices by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | PlatformInvoiceStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="Past Due">Past Due</option>
              <option value="Void">Void</option>
            </select>

            <select
              aria-label="Filter invoices by plan"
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

            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search invoice or company..."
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
          <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Invoice / Notes</th>
                <th className="py-2.5 px-3">Company</th>
                <th className="py-2.5 px-3">Plan / Cycle</th>
                <th className="py-2.5 px-3">Due Date</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                    No invoices match your filter.
                  </td>
                </tr>
              ) : (
                paginated.map((inv) => (
                  <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-ink">{inv.id}</div>
                      {inv.notes && (
                        <div className="text-[11px] text-ink-muted truncate max-w-[220px]">
                          {inv.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        to={`/platform/businesses/${inv.businessId}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {inv.businessName}
                      </Link>
                    </td>
                    <td className="py-3 px-3 capitalize whitespace-nowrap text-ink">
                      {inv.planId}{' '}
                      <span className="text-[11px] text-ink-muted">({inv.billingCycle})</span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                      {inv.dueAt}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoicePill(inv.status)}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {inv.currency} {formatMoney(inv.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                      {(inv.status === 'Pending' || inv.status === 'Past Due') ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              markPlatformInvoicePaid(inv.id)
                              setNotice(`Marked ${inv.id} Paid and synced ${inv.businessName} to Active.`)
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              voidPlatformInvoice(inv.id, 'Voided from Billing Ledger')
                              setNotice(`Voided invoice ${inv.id}.`)
                            }}
                            className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                          >
                            Void
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-ink-muted">
                          {inv.paidAt ? `Paid ${inv.paidAt}` : inv.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredInvoices.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filteredInvoices.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="invoices"
          />
        )}
      </section>

      {/* Active Trials & Conversion Queue */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Active Trials &amp; Conversion Pipeline ({trialCompanies.length})
          </h2>
        </div>
        {trialCompanies.length === 0 ? (
          <p className="p-5 text-xs text-ink-muted">No companies are currently on trial.</p>
        ) : (
          <div className="divide-y divide-divider/60">
            {trialCompanies.map((biz) => (
              <div
                key={biz.id}
                className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <Link
                    to={`/platform/businesses/${biz.id}`}
                    className="text-sm font-semibold text-ink hover:text-primary hover:underline"
                  >
                    {biz.name}
                  </Link>
                  <p className="text-xs text-ink-muted">
                    {biz.ownerName} ({biz.ownerEmail}) · <span className="capitalize">{biz.planId}</span> plan · Trial ends{' '}
                    <strong className="text-ink tabular-nums">{biz.trialEndsAt || biz.renewalDate || '—'}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      extendPlatformTrial(biz.id, 14, 'Trial extended from Subscriptions page')
                      setNotice(`Extended trial for ${biz.name} by 14 days.`)
                    }}
                    className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    Extend +14d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updatePlatformBusiness(biz.id, { status: 'Active' }, 'Converted trial to active paid plan')
                      setNotice(`Converted ${biz.name} from Trial to Active paid plan.`)
                    }}
                    className="inline-flex items-center h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                  >
                    Convert to Active
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default PlatformSubscriptionsPage
