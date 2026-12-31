import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatMoney, fromMinor, toMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BoxesIcon,
  CheckCircleIcon,
  EyeIcon,
  MailIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import {
  SUPPLIER_PAYMENT_METHOD_LABELS,
  deleteSupplier,
  getSupplier,
  recordSupplierPayment,
  type LiveSupplierDetail,
  type SupplierPaymentMethod,
} from '../api/suppliersApi'

const PAYMENT_METHODS = Object.keys(SUPPLIER_PAYMENT_METHOD_LABELS) as SupplierPaymentMethod[]

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'SP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function formatDate(raw: string): string {
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatDateTime(raw: string): string {
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const role = session?.activeBusiness.role
  const canManage = can(role, 'stock.receive')
  const canDelete = role === 'business_owner'

  const [detail, setDetail] = useState<LiveSupplierDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setLoadError(null)
      await getSupplier(token, businessId, id, controller.signal)
        .then(setDetail)
        .catch((cause) => {
          if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Supplier not found.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [id, token, businessId, refreshTick])

  const supplier = detail
    ? { ...detail, outstandingBalance: fromMinor(detail.outstandingBalanceMinor) }
    : null

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<SupplierPaymentMethod>('bank_transfer')
  const [payRef, setPayRef] = useState('')
  const [payError, setPayError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ variant: 'success' | 'danger'; message: string } | null>(
    navNotice ? { variant: 'success', message: navNotice } : null,
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deliveriesPage, setDeliveriesPage] = useState(1)
  const [paymentsPage, setPaymentsPage] = useState(1)

  useEffect(() => {
    if (!confirmDelete) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmDelete])

  if (loading && !supplier) {
    return <div className="py-16 text-center text-sm text-ink-muted">Loading supplier…</div>
  }

  if (!supplier) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">{loadError || 'Supplier not found.'}</Alert>
        <Link
          to="/suppliers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Suppliers</span>
        </Link>
      </div>
    )
  }

  const supplierDeliveries = (supplier.deliveries ?? []).map((d) => ({
    id: d.id,
    reference: d.reference,
    deliveryReference: d.deliveryReference || '—',
    branchName: d.branch?.name || '—',
    status: d.status,
    receivedAt: d.receivedAt,
    totalCost: fromMinor(d.totalCostMinor),
  }))
  const payments = (supplier.payments ?? []).map((p) => ({
    id: p.id,
    amount: fromMinor(p.amountMinor),
    method: SUPPLIER_PAYMENT_METHOD_LABELS[p.method] || p.method,
    reference: p.reference,
    recordedAt: p.paidAt,
    recordedBy: p.recordedBy?.name || '—',
  }))
  const deliveryCount = supplier.deliveryCount ?? supplierDeliveries.length
  const totalSupplied = supplierDeliveries.reduce((sum, d) => sum + d.totalCost, 0)
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)
  const hasPayable = supplier.outstandingBalance > 0
  const receiveHref = `/inventory/receive?supplier=${encodeURIComponent(supplier.id)}`

  const deliveriesPageSize = 6
  const safeDeliveriesPage = Math.min(
    deliveriesPage,
    Math.max(1, Math.ceil(supplierDeliveries.length / deliveriesPageSize)),
  )
  const paginatedDeliveries = supplierDeliveries.slice(
    (safeDeliveriesPage - 1) * deliveriesPageSize,
    safeDeliveriesPage * deliveriesPageSize,
  )

  const paymentsPageSize = 6
  const safePaymentsPage = Math.min(
    paymentsPage,
    Math.max(1, Math.ceil(payments.length / paymentsPageSize)),
  )
  const paginatedPayments = payments.slice(
    (safePaymentsPage - 1) * paymentsPageSize,
    safePaymentsPage * paymentsPageSize,
  )

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault()
    setPayError(null)
    const amt = Number(payAmount)
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Enter a valid payment amount greater than zero.')
      return
    }
    const rounded = Number(amt.toFixed(2))
    const maxBalance = Number(supplier.outstandingBalance.toFixed(2))
    if (rounded > maxBalance) {
      setPayError(
        `Payment cannot exceed the outstanding balance (${currency} ${formatMoney(maxBalance)}).`,
      )
      return
    }

    setBusy(true)
    try {
      await recordSupplierPayment(token, businessId, supplier.id, {
        amountMinor: toMinor(rounded),
        method: payMethod,
        reference: payRef,
      })
      setPayAmount('')
      setPayRef('')
      setPaymentsPage(1)
      setNotice({
        variant: 'success',
        message: `Recorded a ${currency} ${formatMoney(rounded)} payment to ${supplier.name}.`,
      })
      setRefreshTick((t) => t + 1)
    } catch (cause) {
      setPayError(extractErrorMessage(cause, 'Could not record the payment.'))
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteSupplier = async () => {
    setBusy(true)
    try {
      await deleteSupplier(token, businessId, supplier.id)
      navigate('/suppliers', { state: { notice: `Deleted supplier "${supplier.name}".` } })
    } catch (cause) {
      setConfirmDelete(false)
      setNotice({ variant: 'danger', message: extractErrorMessage(cause, 'Could not delete the supplier.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/suppliers"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to suppliers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary font-heading text-sm font-bold">
            {getInitials(supplier.name)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
                {supplier.name}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  hasPayable
                    ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                }`}
              >
                {hasPayable ? 'Payable' : 'Settled'}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {supplier.paymentTerms} · Added {formatDate(supplier.createdAt)}
            </p>
          </div>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to={`/suppliers/${supplier.id}/edit`}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-indigo-200/80 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
            >
              <PencilSvg className="h-3.5 w-3.5" />
              <span>Edit</span>
            </Link>
            {canDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
            )}
            <Link
              to={receiveHref}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Receive Stock</span>
            </Link>
          </div>
        )}
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Total Supplied</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSupplied)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Across recent posted deliveries</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Payable Balance</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              hasPayable ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {currency} {formatMoney(supplier.outstandingBalance)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">{supplier.paymentTerms}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Deliveries</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {deliveryCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Posted goods received</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Payments Made</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              totalPaid > 0 ? 'text-emerald-700' : 'text-ink'
            }`}
          >
            {currency} {formatMoney(totalPaid)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {payments.length} recorded payment{payments.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Supplier Information & Record Payment Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Supplier Info & Notes */}
        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-black">Supplier Information</h2>
          </div>

          <div className="p-5 space-y-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Contact Person
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <UserIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                  <span className="truncate">{supplier.contactName || '—'}</span>
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Payment Terms
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">{supplier.paymentTerms}</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Phone
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink tabular-nums">
                  {supplier.phone ? (
                    <a href={`tel:${supplier.phone}`} className="hover:text-primary hover:underline">
                      {supplier.phone}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Email
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink truncate">
                  {supplier.email ? (
                    <a
                      href={`mailto:${supplier.email}`}
                      className="inline-flex items-center gap-1 text-primary hover:underline truncate max-w-full"
                    >
                      <MailIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{supplier.email}</span>
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>

            <div className="border-t border-divider/60 pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Notes
              </p>
              <p className="mt-1.5 text-xs sm:text-sm text-ink whitespace-pre-line leading-relaxed">
                {supplier.notes || (
                  <span className="text-ink-muted">No notes added for this supplier.</span>
                )}
              </p>
            </div>
          </div>
        </section>

        {/* Record Supplier Payment */}
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-black">Record Payment</h2>
            {hasPayable && canManage && (
              <button
                type="button"
                onClick={() => {
                  setPayAmount(supplier.outstandingBalance.toFixed(2))
                  setPayError(null)
                }}
                className="inline-flex h-7 items-center rounded-md border border-primary/40 bg-surface px-2.5 text-[11px] font-semibold text-primary hover:bg-selected/60 transition cursor-pointer"
              >
                Pay Full ({currency} {formatMoney(supplier.outstandingBalance)})
              </button>
            )}
          </div>

          <div className="p-5">
            {!hasPayable ? (
              <div className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-4 py-3.5 text-xs sm:text-sm text-emerald-900">
                <CheckCircleIcon className="h-5 w-5 text-emerald-700 shrink-0" />
                <div>
                  <p className="font-semibold">All balances settled</p>
                  <p className="text-xs text-emerald-800/85 mt-0.5">
                    There is currently no unpaid balance owed to {supplier.name}.
                  </p>
                </div>
              </div>
            ) : !canManage ? (
              <p className="text-xs sm:text-sm text-ink-muted">
                Current outstanding payable balance is{' '}
                <strong className="text-amber-700 tabular-nums">
                  {currency} {formatMoney(supplier.outstandingBalance)}
                </strong>
                . You do not have permission to record supplier payments.
              </p>
            ) : (
              <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-4">
                {payError && (
                  <Alert variant="danger" onDismiss={() => setPayError(null)} className="text-xs">
                    {payError}
                  </Alert>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="sup-pay-amt" className="text-xs font-semibold text-ink">
                      Amount ({currency}) *
                    </label>
                    <input
                      id="sup-pay-amt"
                      type="number"
                      min="0.01"
                      max={supplier.outstandingBalance}
                      step="0.01"
                      required
                      placeholder={supplier.outstandingBalance.toFixed(2)}
                      value={payAmount}
                      onChange={(e) => {
                        setPayAmount(e.target.value)
                        if (payError) setPayError(null)
                      }}
                      className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sup-pay-method" className="text-xs font-semibold text-ink">
                      Payment Method
                    </label>
                    <select
                      id="sup-pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as SupplierPaymentMethod)}
                      className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {SUPPLIER_PAYMENT_METHOD_LABELS[method]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sup-pay-ref" className="text-xs font-semibold text-ink">
                      Reference (Optional)
                    </label>
                    <input
                      id="sup-pay-ref"
                      type="text"
                      placeholder="e.g. TXN-99210"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    Remaining balance after payment:{' '}
                    <strong className="text-ink">
                      {currency}{' '}
                      {formatMoney(
                        Math.max(
                          0,
                          supplier.outstandingBalance -
                            (Number.isFinite(Number(payAmount)) && Number(payAmount) > 0
                              ? Number(payAmount)
                              : 0),
                        ),
                      )}
                    </strong>
                  </p>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>{busy ? 'Saving…' : 'Record Payment'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>

      {/* Payment History */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Payment History ({payments.length})
          </h2>
          {totalPaid > 0 && (
            <span className="text-xs font-semibold text-emerald-700 tabular-nums">
              Total Paid: {currency} {formatMoney(totalPaid)}
            </span>
          )}
        </div>

        {payments.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs sm:text-sm text-ink-muted">
            No payments recorded for this supplier yet.
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-divider/60 sm:hidden">
              {paginatedPayments.map((payment) => (
                <div key={payment.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">{payment.id}</span>
                    <span className="text-sm font-bold text-emerald-700 tabular-nums">
                      {currency} {formatMoney(payment.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span>{payment.method}</span>
                    <span>{formatDateTime(payment.recordedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span>By {payment.recordedBy}</span>
                    {payment.reference && <span className="font-mono">Ref: {payment.reference}</span>}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-2.5">Payment ID</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Method</th>
                    <th className="px-3 py-2.5">Reference</th>
                    <th className="px-3 py-2.5">Recorded By</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedPayments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-ink">
                        {payment.id}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-muted whitespace-nowrap">
                        {formatDateTime(payment.recordedAt)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full border border-divider bg-app/60 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                          {payment.method}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-muted">
                        {payment.reference || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink">{payment.recordedBy}</td>
                      <td className="px-5 py-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {currency} {formatMoney(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {payments.length > paymentsPageSize && (
              <TablePagination
                currentPage={safePaymentsPage}
                totalItems={payments.length}
                pageSize={paymentsPageSize}
                onPageChange={setPaymentsPage}
                itemLabel="payments"
              />
            )}
          </>
        )}
      </section>

      {/* Posted Deliveries */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Posted Deliveries ({supplierDeliveries.length})
          </h2>
          {canManage && (
            <Link
              to={receiveHref}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
            >
              <BoxesIcon className="h-3.5 w-3.5" />
              <span>New Delivery</span>
            </Link>
          )}
        </div>

        {supplierDeliveries.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-xs sm:text-sm text-ink-muted">
              No posted deliveries from this supplier yet.
            </p>
            {canManage && (
              <Link
                to={receiveHref}
                className="mt-3 inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Receive Stock</span>
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-divider/60 sm:hidden">
              {paginatedDeliveries.map((del) => (
                <div key={del.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink">{del.reference}</span>
                      <span className="text-xs font-semibold text-emerald-700 capitalize">{del.status}</span>
                    </div>
                    <p className="text-xs text-ink font-medium truncate">
                      {del.branchName} · Ref: {del.deliveryReference}
                    </p>
                    <p className="text-[11px] text-ink-muted">{formatDate(del.receivedAt)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <span className="text-xs font-bold text-ink tabular-nums">
                      {currency} {formatMoney(del.totalCost)}
                    </span>
                    <Link
                      to={`/inventory/deliveries/${del.id}`}
                      title={`View delivery ${del.id}`}
                      aria-label={`View delivery ${del.id}`}
                      className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
                    >
                      <EyeIcon className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-2.5">GRN / Ref</th>
                    <th className="px-3 py-2.5">Shop</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Total Cost</th>
                    <th className="px-5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedDeliveries.map((del) => (
                    <tr key={del.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-mono text-xs font-semibold text-ink">{del.reference}</div>
                        <div className="text-[11px] text-ink-muted">Ref: {del.deliveryReference}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-ink font-medium">{del.branchName}</div>
                        <div className="text-[11px] text-ink-muted">{formatDate(del.receivedAt)}</div>
                      </td>
                      <td className="px-3 py-3 text-center font-semibold text-emerald-700 capitalize">
                        {del.status}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {currency} {formatMoney(del.totalCost)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={`/inventory/deliveries/${del.id}`}
                          title={`View delivery ${del.id}`}
                          aria-label={`View delivery ${del.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {supplierDeliveries.length > deliveriesPageSize && (
              <TablePagination
                currentPage={safeDeliveriesPage}
                totalItems={supplierDeliveries.length}
                pageSize={deliveriesPageSize}
                onPageChange={setDeliveriesPage}
                itemLabel="deliveries"
              />
            )}
          </>
        )}
      </section>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-supplier-detail-title"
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
                  id="delete-supplier-detail-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  Delete Supplier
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

            <div className="p-5 space-y-3 text-sm text-ink">
              {deliveryCount > 0 || hasPayable ? (
                <Alert variant="warning" className="text-xs">
                  <strong>{supplier.name}</strong> cannot be deleted because it has{' '}
                  {deliveryCount > 0
                    ? `${deliveryCount} posted deliver${
                        deliveryCount === 1 ? 'y' : 'ies'
                      }`
                    : ''}
                  {deliveryCount > 0 && hasPayable ? ' and ' : ''}
                  {hasPayable
                    ? `an unpaid balance of ${currency} ${formatMoney(supplier.outstandingBalance)}`
                    : ''}
                  .
                </Alert>
              ) : (
                <p className="text-xs sm:text-sm text-ink-muted">
                  Remove <strong className="text-ink">{supplier.name}</strong> from your supplier
                  directory? This action cannot be undone.
                </p>
              )}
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
                disabled={busy || deliveryCount > 0 || payments.length > 0 || hasPayable}
                onClick={() => void handleDeleteSupplier()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete Supplier</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SupplierDetailPage
