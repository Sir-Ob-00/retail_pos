import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages } from '../../../shared/hooks/useAllPages'
import { formatMoney } from '../../../shared/lib/money'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  StoreIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { deleteExpense, listExpenses, markExpensePaid } from '../api/expensesApi'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  METHOD_KEY,
  expenseStatusPill,
  formatExpenseDate,
  toExpenseRecord,
  type ExpenseCategory,
  type ExpensePaymentMethodLabel,
  type ExpenseRecord,
  type ExpenseStatus,
} from '../lib/expenseHelpers'

type ExpenseSortBy = 'date_desc' | 'amount_desc' | 'amount_asc' | 'title_asc'
type ExpenseViewMode = 'cards' | 'list'

function GridSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

export function ExpensesPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const {
    items: liveExpenses,
    loading,
    error: loadError,
    truncated,
    reload,
  } = useAllPages(
    token && businessId ? `${businessId}:expenses` : null,
    (cursor, signal) => listExpenses(token, businessId, { cursor, limit: 100, signal }),
    'Unable to load expenses.',
  )
  const expenses = useMemo(() => liveExpenses.map(toExpenseRecord), [liveExpenses])
  const [busyId, setBusyId] = useState<string | null>(null)
  const currency = session?.activeBusiness.currency || 'GHS'
  const role = session?.activeBusiness.role
  const canExport = can(role, 'export')

  const [viewMode, setViewMode] = useState<ExpenseViewMode>('cards')
  const [branchFilter, setBranchFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All')
  const [paymentFilter, setPaymentFilter] = useState<'All' | ExpensePaymentMethodLabel>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | ExpenseStatus>('All')
  const [sortBy, setSortBy] = useState<ExpenseSortBy>('date_desc')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null)

  useEffect(() => {
    if (!deleteTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteTarget])

  // Build live shop filter options from workspace branches + session fallback + historical expenses
  const sessionBranches = session?.activeBusiness.branches
  const shopOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of sessionBranches || []) {
      map.set(b.id, b.name)
    }
    for (const exp of expenses) {
      if (exp.branchId && !map.has(exp.branchId)) {
        map.set(exp.branchId, exp.branchName)
      }
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }))
  }, [sessionBranches, expenses])

  // Apply non-status filters first so KPI cards always show accurate status breakdown
  const scopeFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return expenses.filter((e) => {
      if (branchFilter !== 'all' && e.branchId !== branchFilter) return false
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false
      if (paymentFilter !== 'All' && e.paymentMethod !== paymentFilter) return false
      if (!q) return true
      return [e.id, e.title, e.vendor, e.category, e.reference || '', e.branchName, e.notes || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [expenses, branchFilter, categoryFilter, paymentFilter, searchQuery])

  const totals = useMemo(() => {
    let all = 0
    let paid = 0
    let paidCount = 0
    let unpaid = 0
    let unpaidCount = 0
    let recurring = 0
    let recurringCount = 0

    for (const e of scopeFiltered) {
      all += e.amount
      if (e.status === 'Paid') {
        paid += e.amount
        paidCount += 1
      } else if (e.status === 'Unpaid') {
        unpaid += e.amount
        unpaidCount += 1
      } else {
        recurring += e.amount
        recurringCount += 1
      }
    }

    return {
      all,
      allCount: scopeFiltered.length,
      paid,
      paidCount,
      unpaid,
      unpaidCount,
      recurring,
      recurringCount,
    }
  }, [scopeFiltered])

  const filtered = useMemo(() => {
    const list =
      statusFilter === 'All'
        ? scopeFiltered
        : scopeFiltered.filter((e) => e.status === statusFilter)

    return [...list].sort((a, b) => {
      if (sortBy === 'date_desc') {
        const cmp = b.date.localeCompare(a.date)
        return cmp !== 0 ? cmp : b.id.localeCompare(a.id)
      }
      if (sortBy === 'amount_desc') return b.amount - a.amount
      if (sortBy === 'amount_asc') return a.amount - b.amount
      return a.title.localeCompare(b.title)
    })
  }, [scopeFiltered, statusFilter, sortBy])

  const hasFilters =
    branchFilter !== 'all' ||
    categoryFilter !== 'All' ||
    paymentFilter !== 'All' ||
    statusFilter !== 'All' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setBranchFilter('all')
    setCategoryFilter('All')
    setPaymentFilter('All')
    setStatusFilter('All')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsvFile(`expenses_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'ID',
        'Date',
        'Title',
        'Category',
        'Vendor',
        'Shop',
        'Payment Method',
        `Amount (${currency})`,
        'Status',
        'Reference',
        'Recorded By',
      ],
      ...filtered.map((e) => [
        e.id,
        e.date,
        e.title,
        e.category,
        e.vendor,
        e.branchName,
        e.paymentMethod,
        e.amount.toFixed(2),
        e.status,
        e.reference || '',
        e.createdBy,
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filtered.length} expense record${filtered.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await deleteExpense(token, businessId, deleteTarget.id)
      setFeedback({ variant: 'success', message: `Deleted expense "${deleteTarget.title}".` })
      reload()
    } catch (cause) {
      setFeedback({ variant: 'danger', message: extractErrorMessage(cause, 'Could not delete the expense.') })
    } finally {
      setBusyId(null)
      setDeleteTarget(null)
    }
  }

  const handleMarkPaid = async (exp: ExpenseRecord) => {
    setBusyId(exp.id)
    try {
      await markExpensePaid(token, businessId, exp.id, {
        paymentMethod: exp.paymentMethod ? METHOD_KEY[exp.paymentMethod] : undefined,
      })
      setFeedback({ variant: 'success', message: `Marked "${exp.title}" as Paid.` })
      reload()
    } catch (cause) {
      setFeedback({ variant: 'danger', message: extractErrorMessage(cause, 'Could not mark the expense paid.') })
    } finally {
      setBusyId(null)
    }
  }

  const renderActions = (exp: ExpenseRecord) => (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Link
        to={`/expenses/${encodeURIComponent(exp.id)}`}
        title={`View ${exp.title}`}
        aria-label={`View ${exp.title}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
      >
        <EyeIcon className="h-3.5 w-3.5" />
      </Link>

      {exp.status === 'Unpaid' && (
        <button
          type="button"
          disabled={busyId === exp.id}
          onClick={() => void handleMarkPaid(exp)}
          title={`Mark "${exp.title}" as Paid`}
          aria-label={`Mark ${exp.title} as paid`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
        >
          <CheckCircleIcon className="h-3.5 w-3.5" />
        </button>
      )}

      <Link
        to={`/expenses/${encodeURIComponent(exp.id)}/edit`}
        title={`Edit ${exp.title}`}
        aria-label={`Edit ${exp.title}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
      >
        <PencilSvg className="h-3.5 w-3.5" />
      </Link>

      <button
        type="button"
        onClick={() => setDeleteTarget(exp)}
        title={`Delete ${exp.title}`}
        aria-label={`Delete ${exp.title}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
      >
        <TrashIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Expenses &amp; Bills
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Track operating costs, unpaid bills, and recurring shop overhead
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          <Link
            to="/expenses/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Record Expense</span>
          </Link>
        </div>
      </div>

      {loadError && (
        <Alert variant="danger" className="text-sm">
          <span>{loadError}</span>{' '}
          <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}

      {truncated && (
        <Alert variant="warning" className="text-sm">
          Showing the first {expenses.length} expenses.
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('All')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 transition cursor-pointer ${
            statusFilter === 'All'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Total Expenses</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-rose-700 tabular-nums truncate">
            {currency} {formatMoney(totals.all)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {totals.allCount} recorded entr{totals.allCount === 1 ? 'y' : 'ies'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Paid' ? 'All' : 'Paid'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 transition cursor-pointer ${
            statusFilter === 'Paid'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Paid</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums truncate">
            {currency} {formatMoney(totals.paid)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">{totals.paidCount} settled</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Unpaid' ? 'All' : 'Unpaid'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 transition cursor-pointer ${
            statusFilter === 'Unpaid'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Unpaid Bills</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              totals.unpaid > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {currency} {formatMoney(totals.unpaid)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {totals.unpaidCount} pending payment
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Recurring' ? 'All' : 'Recurring'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 transition cursor-pointer ${
            statusFilter === 'Recurring'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Recurring</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(totals.recurring)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {totals.recurringCount} fixed overhead
          </p>
        </button>
      </div>

      {/* Directory Section */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Single Filter Toolbar */}
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search expense, vendor, ref..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
              <select
                aria-label="Filter expenses by shop"
                value={branchFilter}
                onChange={(e) => {
                  setBranchFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value="all">All Shops</option>
                {shopOptions.map((b) => (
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
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter expenses by payment method"
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value as 'All' | ExpensePaymentMethodLabel)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="All">All Methods</option>
              {EXPENSE_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort expenses"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as ExpenseSortBy)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="date_desc">Newest First</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
              <option value="title_asc">Description (A–Z)</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <XIcon className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-2.5 shrink-0">
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} expense{filtered.length === 1 ? '' : 's'}
            </span>

            <div
              className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                title="Card view"
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="List view"
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <ReceiptIcon className="h-5 w-5" />
            </div>
            <p className="mt-3 font-heading text-sm font-bold text-ink">
              {loading ? 'Loading expenses…' : expenses.length === 0 ? 'No expenses recorded yet' : 'No matching expenses'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {expenses.length === 0
                ? 'Log your first bill or operating expense to track shop overhead.'
                : 'Try adjusting your search or active filters.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <Link
                  to="/expenses/new"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Record Expense</span>
                </Link>
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* Compact 3-per-row Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
            {paginated.map((exp) => (
              <div
                key={exp.id}
                onClick={() => navigate(`/expenses/${encodeURIComponent(exp.id)}`)}
                className="relative rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
              >
                {/* Top-Right Status Pill */}
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${expenseStatusPill(
                    exp.status,
                  )}`}
                >
                  {exp.status}
                </span>

                {/* Header */}
                <div className="flex items-start gap-2.5 pr-18 min-w-0">
                  <div className="mt-0.5 flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ReceiptIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-ink truncate">
                      {exp.title}
                    </h3>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      {exp.category} · {formatExpenseDate(exp.date)}
                    </p>
                  </div>
                </div>

                {/* Amount Strip */}
                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-heading text-sm font-extrabold text-ink tabular-nums truncate">
                    {currency} {formatMoney(exp.amount)}
                  </span>
                  <span className="text-[11px] font-medium text-ink-muted shrink-0">
                    {exp.paymentMethod || '—'}
                  </span>
                </div>

                {/* Footer: Vendor + Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                  <span className="text-xs text-ink-muted truncate">
                    {exp.vendor} · {exp.branchName}
                  </span>
                  {renderActions(exp)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Simplified List View */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Expense</th>
                  <th className="px-3 py-2.5">Shop &amp; Date</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => navigate(`/expenses/${encodeURIComponent(exp.id)}`)}
                    className="hover:bg-app/40 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{exp.title}</div>
                      <div className="text-[11px] text-ink-muted">
                        {exp.vendor} · {exp.category}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-ink font-medium">{exp.branchName}</div>
                      <div className="text-[11px] text-ink-muted">
                        {formatExpenseDate(exp.date)} · {exp.paymentMethod || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(exp.amount)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${expenseStatusPill(
                          exp.status,
                        )}`}
                      >
                        {exp.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{renderActions(exp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            pageSizeOptions={[9, 18, 27]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="expenses"
          />
        )}
      </section>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-expense-title"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2 id="delete-expense-title" className="font-heading text-sm font-bold text-black">
                  Delete Expense
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted">
              <p>
                Remove <strong className="text-ink">{deleteTarget.title}</strong> ({currency}{' '}
                {formatMoney(deleteTarget.amount)})? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete Expense</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ExpensesPage
