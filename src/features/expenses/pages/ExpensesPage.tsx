import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { ExpenseCategory, ExpenseStatus } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, PlusIcon, SearchIcon, StoreIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

const CATEGORIES: ('All' | ExpenseCategory)[] = [
  'All',
  'Rent',
  'Utilities & Internet',
  'Staff Salaries',
  'Delivery & Logistics',
  'Marketing',
  'Shop Maintenance',
  'Other',
]

export function ExpensesPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const { expenses, markExpensePaid } = useWorkspaceData()
  const branches = session?.activeBusiness.branches || []
  const currency = session?.activeBusiness.currency || 'GHS'

  const [branchFilter, setBranchFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | ExpenseStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [feedback, setFeedback] = useState<string | null>(navNotice)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return expenses.filter((e) => {
      if (branchFilter !== 'all' && e.branchId !== branchFilter) return false
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false
      if (statusFilter !== 'All' && e.status !== statusFilter) return false
      if (!q) return true
      return [e.title, e.vendor, e.category, e.reference || '', e.branchName]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [expenses, branchFilter, categoryFilter, statusFilter, searchQuery])

  const totals = useMemo(() => {
    const all = filtered.reduce((s, e) => s + e.amount, 0)
    const paid = filtered.filter((e) => e.status === 'Paid').reduce((s, e) => s + e.amount, 0)
    const unpaid = filtered.filter((e) => e.status === 'Unpaid').reduce((s, e) => s + e.amount, 0)
    const recurring = filtered
      .filter((e) => e.status === 'Recurring')
      .reduce((s, e) => s + e.amount, 0)
    return { all, paid, unpaid, recurring }
  }, [filtered])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    downloadCsvFile(`expenses_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Date', 'Title', 'Category', 'Vendor', 'Shop', 'Payment', `Amount (${currency})`, 'Status', 'Reference'],
      ...filtered.map((e) => [
        e.id,
        e.date,
        e.title,
        e.category,
        e.vendor,
        e.branchName,
        e.paymentMethod,
        e.amount,
        e.status,
        e.reference || '',
      ]),
    ])
    setFeedback(`Exported ${filtered.length} expense records to CSV.`)
  }

  const statusPill = (status: ExpenseStatus) => {
    if (status === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Unpaid') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-selected/60 text-primary border border-primary/20'
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Expenses &amp; Bills
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/expenses/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Record Expense</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback}
        </Alert>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/35 p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Total Expenses</p>
          <p className="mt-2 font-heading text-lg sm:text-xl xl:text-2xl font-extrabold text-rose-700 tabular-nums truncate">
            {currency} {formatMoney(totals.all)}
          </p>
          <p className="mt-1 text-xs text-rose-800/80">{filtered.length} recorded entries</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Paid</p>
          <p className="mt-2 font-heading text-lg sm:text-xl xl:text-2xl font-extrabold text-ink tabular-nums truncate">
            {currency} {formatMoney(totals.paid)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Settled expenses</p>
        </div>
        <div
          className={`rounded-xl border p-4 sm:p-5 min-w-0 ${
            totals.unpaid > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm sm:text-base font-bold text-black">Unpaid Bills</p>
          <p
            className={`mt-2 font-heading text-lg sm:text-xl xl:text-2xl font-extrabold tabular-nums truncate ${
              totals.unpaid > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            {currency} {formatMoney(totals.unpaid)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Pending payment</p>
        </div>
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-black">Recurring</p>
          <p className="mt-2 font-heading text-lg sm:text-xl xl:text-2xl font-extrabold text-primary tabular-nums truncate">
            {currency} {formatMoney(totals.recurring)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Fixed monthly overhead</p>
        </div>
      </div>

      {/* Filters & Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-divider px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center sm:w-44">
              <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
              <select
                aria-label="Filter expenses by shop"
                value={branchFilter}
                onChange={(e) => {
                  setBranchFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="all">All Shops</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filter expenses by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as 'All' | ExpenseCategory)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter expenses by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | ExpenseStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              {(['All', 'Paid', 'Unpaid', 'Recurring'] as const).map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-60">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search expense, vendor..."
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
          {paginated.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No expenses match your filters.
            </p>
          ) : (
            <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Expense / Vendor</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Shop / Date</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((exp) => (
                  <tr key={exp.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{exp.title}</div>
                      <div className="text-xs text-ink-muted">
                        {exp.vendor}
                        {exp.reference ? ` · Ref ${exp.reference}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-xs text-ink">{exp.category}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-ink font-medium">{exp.branchName}</div>
                      <div className="text-[11px] text-ink-muted">
                        {exp.date} · {exp.paymentMethod}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(exp.amount)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                          exp.status,
                        )}`}
                      >
                        {exp.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {exp.status === 'Unpaid' && (
                          <button
                            type="button"
                            onClick={() => {
                              markExpensePaid(exp.id)
                              setFeedback(`Marked "${exp.title}" as Paid.`)
                            }}
                            className="h-8 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        <Link
                          to={`/expenses/${exp.id}/edit`}
                          className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                        >
                          Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
            itemLabel="expenses"
          />
        )}
      </section>
    </div>
  )
}

export default ExpensesPage
