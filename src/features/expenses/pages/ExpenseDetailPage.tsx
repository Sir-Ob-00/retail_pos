import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatMoney } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  PrinterIcon,
  ReceiptIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { deleteExpense, getExpense, listExpenses, markExpensePaid } from '../api/expensesApi'
import {
  METHOD_KEY,
  expenseStatusPill,
  formatExpenseDate,
  toExpenseRecord,
  type ExpenseRecord,
} from '../lib/expenseHelpers'

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

export function ExpenseDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'

  const [expense, setExpense] = useState<ExpenseRecord | undefined>(undefined)
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const [notice, setNotice] = useState<string | null>(navNotice)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setLoadError(null)
      await getExpense(token, businessId, id, controller.signal)
        .then((e) => setExpense(toExpenseRecord(e)))
        .catch((cause) => {
          if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Expense not found.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [id, token, businessId, refreshTick])

  // Recent expenses for the "related" panel (best effort).
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    listExpenses(token, businessId, { limit: 100, signal: controller.signal })
      .then((page) => setExpenses(page.items.map(toExpenseRecord)))
      .catch(() => {})
    return () => controller.abort()
  }, [token, businessId, refreshTick])
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!confirmDelete) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmDelete])

  const related = useMemo(() => {
    if (!expense) return { vendorCount: 0, vendorTotal: 0, items: [] as typeof expenses }
    const sameVendor = expenses.filter(
      (e) => e.vendor.toLowerCase() === expense.vendor.toLowerCase(),
    )
    const vendorTotal = sameVendor.reduce((sum, e) => sum + e.amount, 0)
    const items = expenses
      .filter(
        (e) =>
          e.id !== expense.id &&
          (e.vendor.toLowerCase() === expense.vendor.toLowerCase() ||
            e.category === expense.category),
      )
      .slice(0, 4)
    return { vendorCount: sameVendor.length, vendorTotal, items }
  }, [expenses, expense])

  if (loading && !expense) {
    return <div className="py-16 text-center text-sm text-ink-muted">Loading expense…</div>
  }

  if (!expense) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">{loadError || 'Expense not found.'}</Alert>
        <Link
          to="/expenses"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Expenses</span>
        </Link>
      </div>
    )
  }

  const handleMarkPaid = async () => {
    setBusy(true)
    setActionError(null)
    try {
      await markExpensePaid(token, businessId, expense.id, {
        paymentMethod: expense.paymentMethod ? METHOD_KEY[expense.paymentMethod] : undefined,
      })
      setNotice(`Marked "${expense.title}" as Paid.`)
      setRefreshTick((t) => t + 1)
    } catch (cause) {
      setActionError(extractErrorMessage(cause, 'Could not mark the expense paid.'))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setActionError(null)
    try {
      await deleteExpense(token, businessId, expense.id)
      navigate('/expenses', { state: { notice: `Deleted expense "${expense.title}".` } })
    } catch (cause) {
      setConfirmDelete(false)
      setActionError(extractErrorMessage(cause, 'Could not delete the expense.'))
    } finally {
      setBusy(false)
    }
  }

  const statusValueColor =
    expense.status === 'Paid'
      ? 'text-emerald-700'
      : expense.status === 'Unpaid'
        ? 'text-amber-700'
        : 'text-primary'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/expenses"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition print:hidden"
            aria-label="Back to expenses"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ReceiptIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
                {expense.title}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${expenseStatusPill(
                  expense.status,
                )}`}
              >
                {expense.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              <span className="font-mono">{expense.id}</span> · {formatExpenseDate(expense.date)} ·{' '}
              {expense.branchName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {expense.status === 'Unpaid' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleMarkPaid()}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
            >
              <CheckCircleIcon className="h-3.5 w-3.5" />
              <span>Mark Paid</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-violet-200/80 bg-violet-50 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition cursor-pointer"
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>Print Voucher</span>
          </button>
          <Link
            to={`/expenses/${encodeURIComponent(expense.id)}/edit`}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-indigo-200/80 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            <PencilSvg className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Link>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm print:hidden">
          {notice}
        </Alert>
      )}

      {actionError && (
        <Alert variant="danger" onDismiss={() => setActionError(null)} className="text-sm print:hidden">
          {actionError}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Amount</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-rose-700 tabular-nums truncate">
            {currency} {formatMoney(expense.amount)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">{expense.paymentMethod || "—"}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Status</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight ${statusValueColor}`}
          >
            {expense.status}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {expense.status === 'Paid'
              ? 'Payment settled'
              : expense.status === 'Unpaid'
                ? 'Awaiting payment'
                : 'Fixed monthly bill'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Category</p>
          <p className="mt-1 font-heading text-sm sm:text-base font-extrabold leading-tight text-ink truncate">
            {expense.category}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Operating expense</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Shop</p>
          <p className="mt-1 font-heading text-sm sm:text-base font-extrabold leading-tight text-ink truncate">
            {expense.branchName}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">{formatExpenseDate(expense.date)}</p>
        </div>
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Expense Details & Notes */}
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-black">Expense Information</h2>
          </div>

          <div className="p-5 space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Vendor / Payee
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">{expense.vendor}</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Expense ID
                </dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-ink">{expense.id}</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Payment Method
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">{expense.paymentMethod || "—"}</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Receipt / Bill Reference
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium text-ink">
                  {expense.reference || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Expense Date
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {formatExpenseDate(expense.date)}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Recorded By
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">{expense.createdBy}</dd>
              </div>
            </dl>

            <div className="border-t border-divider/60 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Notes
              </p>
              <p className="mt-1.5 text-xs sm:text-sm text-ink whitespace-pre-line leading-relaxed">
                {expense.notes || (
                  <span className="text-ink-muted">No notes recorded for this expense.</span>
                )}
              </p>
            </div>
          </div>
        </section>

        {/* Vendor Summary & Related Expenses */}
        <aside className="lg:col-span-5 space-y-5 print:hidden">
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Vendor Spend Summary</h2>
            </div>
            <div className="p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink truncate">{expense.vendor}</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  {related.vendorCount} recorded expense{related.vendorCount === 1 ? '' : 's'}
                </p>
              </div>
              <p className="font-heading text-base font-extrabold text-ink tabular-nums shrink-0">
                {currency} {formatMoney(related.vendorTotal)}
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Related Expenses</h2>
            </div>

            {related.items.length === 0 ? (
              <p className="px-5 py-6 text-xs text-ink-muted text-center">
                No other expenses for this vendor or category yet.
              </p>
            ) : (
              <div className="divide-y divide-divider/60">
                {related.items.map((item) => (
                  <Link
                    key={item.id}
                    to={`/expenses/${encodeURIComponent(item.id)}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-app/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {formatExpenseDate(item.date)} · {item.branchName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-ink tabular-nums">
                        {currency} {formatMoney(item.amount)}
                      </p>
                      <span
                        className={`mt-0.5 inline-flex rounded-full px-2 py-0.2 text-[10px] font-semibold ${expenseStatusPill(
                          item.status,
                        )}`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-expense-detail-title"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2
                  id="delete-expense-detail-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  Delete Expense
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted">
              <p>
                Remove <strong className="text-ink">{expense.title}</strong> ({currency}{' '}
                {formatMoney(expense.amount)})? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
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

export default ExpenseDetailPage
