import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney, toMinorUnits } from '../../catalogue/api/catalogueApi'
import {
  generateBillingIdempotencyKey,
  getSuperAdminInvoice,
  listSuperAdminInvoices,
  markSuperAdminInvoicePaid,
  recordBusinessSubscriptionPayment,
  remindSuperAdminInvoice,
  voidSuperAdminInvoice,
  type InvoiceStatus,
  type LivePlatformInvoice,
  type SubscriptionPaymentMethod,
} from '../api/platformBillingApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, PlusIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'

function invoiceTone(status: InvoiceStatus): string {
  if (status === 'paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'past_due') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (status === 'void') return 'bg-app text-ink-muted border border-divider'
  return 'bg-amber-50 text-amber-900 border border-amber-200/80'
}

function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function LivePlatformInvoicesView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const [searchParams] = useSearchParams()
  const { session } = useAuth()
  const token = session?.token || ''

  const urlBusinessId = searchParams.get('businessId') || ''

  const [statusFilter, setStatusFilter] = useState<'' | InvoiceStatus>('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [invoices, setInvoices] = useState<LivePlatformInvoice[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Detail & action modal
  const [activeInv, setActiveInv] = useState<LivePlatformInvoice | null>(null)
  const [modalMode, setModalMode] = useState<'inspect' | 'pay' | 'mark_paid' | 'void'>('inspect')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<SubscriptionPaymentMethod>('mobile_money')
  const [payRef, setPayRef] = useState('')
  const [voidReason, setVoidReason] = useState('')
  const [idemKey, setIdemKey] = useState(() => generateBillingIdempotencyKey('pay'))
  const [modalBusy, setModalBusy] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listSuperAdminInvoices(token, {
          status: statusFilter || undefined,
          search: debouncedSearch || undefined,
          businessId: urlBusinessId || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setInvoices(res.invoices)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load platform invoices.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, statusFilter, debouncedSearch, urlBusinessId, refreshTick])

  const openInvoiceDetail = async (invoiceId: string) => {
    setModalError(null)
    setModalMode('inspect')
    setPayRef('')
    setVoidReason('')
    setIdemKey(generateBillingIdempotencyKey('pay'))
    try {
      const detail = await getSuperAdminInvoice(token, invoiceId)
      setActiveInv(detail)
      setPayAmount((detail.outstandingMinor / 100).toFixed(2))
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load invoice details.'))
    }
  }

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeInv || modalBusy) return
    setModalError(null)
    setModalBusy(true)
    try {
      let updated: LivePlatformInvoice
      if (modalMode === 'mark_paid') {
        updated = await markSuperAdminInvoicePaid(
          token,
          activeInv.id,
          { method: payMethod, externalReference: payRef },
          idemKey,
        )
      } else {
        const amountMinor = toMinorUnits(payAmount, 2)
        if (amountMinor === null || amountMinor <= 0) {
          setModalError('Payment amount must be greater than 0.')
          setModalBusy(false)
          return
        }
        updated = await recordBusinessSubscriptionPayment(
          token,
          activeInv.business.id,
          {
            invoiceId: activeInv.id,
            amountMinor,
            currency: activeInv.currency,
            method: payMethod,
            externalReference: payRef,
          },
          idemKey,
        )
      }
      const fresh = await getSuperAdminInvoice(token, activeInv.id).catch(() => updated)
      setActiveInv(fresh)
      setInvoices((prev) => prev.map((i) => (i.id === fresh.id ? fresh : i)))
      setModalMode('inspect')
      setPayRef('')
      setIdemKey(generateBillingIdempotencyKey('pay'))
      setNotice(`Payment recorded for ${fresh.number}.`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setIdemKey(generateBillingIdempotencyKey('pay'))
      }
      setModalError(extractErrorMessage(err, 'Unable to record payment.'))
    } finally {
      setModalBusy(false)
    }
  }

  const handleVoidSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeInv || !voidReason.trim() || modalBusy) return
    setModalError(null)
    setModalBusy(true)
    try {
      const updated = await voidSuperAdminInvoice(token, activeInv.id, voidReason.trim())
      setActiveInv(updated)
      setInvoices((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
      setModalMode('inspect')
      setVoidReason('')
      setNotice(`Invoice ${updated.number} voided.`)
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to void invoice.'))
    } finally {
      setModalBusy(false)
    }
  }

  const handleRemind = async () => {
    if (!activeInv || modalBusy) return
    setModalError(null)
    setModalBusy(true)
    try {
      await remindSuperAdminInvoice(token, activeInv.id)
      setNotice(`Reminder emailed & notified to owners of ${activeInv.business.name}.`)
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to send reminder.'))
    } finally {
      setModalBusy(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Invoices & Payments</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Issue manual subscription invoices, record payments, send reminders, and void unpaid drafts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          <Link
            to="/platform/invoices/new"
            className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Issue Invoice</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 bg-surface border border-divider rounded-xl p-3.5">
        <div className="relative sm:col-span-2">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLoading(true)
            }}
            placeholder="Search invoice number (e.g. INV-000003)..."
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | InvoiceStatus)
            setLoading(true)
          }}
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="past_due">Past Due</option>
          <option value="paid">Paid</option>
          <option value="void">Void</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    No invoices match your filters.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-app/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{inv.number}</div>
                      <div className="text-xs text-ink-muted max-w-xs truncate">
                        {inv.description}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink">{inv.business.name}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatMinorMoney(inv.amountMinor, inv.currency, 2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {formatMinorMoney(inv.outstandingMinor, inv.currency, 2)}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">{formatDate(inv.dueAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${invoiceTone(inv.status)}`}
                      >
                        {inv.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openInvoiceDetail(inv.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>Manage</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={async () => {
                if (!nextCursor) return
                setLoadingMore(true)
                try {
                  const res = await listSuperAdminInvoices(token, {
                    status: statusFilter || undefined,
                    search: debouncedSearch || undefined,
                    businessId: urlBusinessId || undefined,
                    cursor: nextCursor,
                    limit: 25,
                  })
                  setInvoices((prev) => [...prev, ...res.invoices])
                  setNextCursor(res.nextCursor)
                  setHasMore(res.hasMore)
                } finally {
                  setLoadingMore(false)
                }
              }}
              className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load more invoices'}
            </button>
          </div>
        )}
      </div>

      {/* Invoice Detail / Payment / Void Modal */}
      {activeInv && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between border-b border-divider px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-ink">{activeInv.number}</h3>
                <p className="text-xs text-ink-muted">
                  {activeInv.business.name} · {activeInv.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveInv(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-xs">
              {modalError && <Alert variant="danger">{modalError}</Alert>}

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-app p-3 text-center">
                <div>
                  <div className="text-ink-muted">Total</div>
                  <div className="font-bold text-ink">
                    {formatMinorMoney(activeInv.amountMinor, activeInv.currency, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Paid</div>
                  <div className="font-bold text-emerald-700">
                    {formatMinorMoney(activeInv.paidMinor, activeInv.currency, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Outstanding</div>
                  <div className="font-bold text-rose-700">
                    {formatMinorMoney(activeInv.outstandingMinor, activeInv.currency, 2)}
                  </div>
                </div>
              </div>

              {modalMode === 'inspect' && (
                <>
                  {activeInv.payments && activeInv.payments.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-ink">Recorded Payments</div>
                      <div className="divide-y divide-divider rounded-lg border border-divider px-3">
                        {activeInv.payments.map((p) => (
                          <div key={p.id} className="flex justify-between py-2">
                            <span>
                              <strong className="text-ink">
                                {formatMinorMoney(p.amountMinor, p.currency, 2)}
                              </strong>{' '}
                              ({p.method.replace('_', ' ')} · {p.externalReference})
                            </span>
                            <span className="text-ink-muted">{formatDate(p.receivedAt)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(activeInv.status === 'pending' || activeInv.status === 'past_due') && (
                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <button
                        type="button"
                        disabled={modalBusy}
                        onClick={() => void handleRemind()}
                        className="h-9 rounded-lg border border-divider bg-app px-3 font-semibold text-ink cursor-pointer"
                      >
                        Remind Owners
                      </button>
                      {activeInv.status === 'pending' && activeInv.paidMinor === 0 && (
                        <button
                          type="button"
                          onClick={() => setModalMode('void')}
                          className="h-9 rounded-lg border border-rose-300 bg-rose-50 px-3 font-semibold text-rose-800 cursor-pointer"
                        >
                          Void
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIdemKey(generateBillingIdempotencyKey('pay'))
                          setModalMode('pay')
                        }}
                        className="h-9 rounded-lg border border-divider bg-app px-3 font-semibold text-ink cursor-pointer"
                      >
                        Record Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIdemKey(generateBillingIdempotencyKey('paid'))
                          setModalMode('mark_paid')
                        }}
                        className="h-9 rounded-lg bg-primary px-4 font-semibold text-on-primary cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    </div>
                  )}
                </>
              )}

              {(modalMode === 'pay' || modalMode === 'mark_paid') && (
                <form onSubmit={handleRecordPayment} className="space-y-3">
                  {modalMode === 'pay' && (
                    <div>
                      <label className="block font-medium text-ink-muted mb-1">
                        Amount ({activeInv.currency}) *
                      </label>
                      <input
                        type="number"
                        min={0.01}
                        step={0.01}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-medium text-ink-muted mb-1">Method *</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as SubscriptionPaymentMethod)}
                      className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                    >
                      <option value="mobile_money">Mobile Money</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-ink-muted mb-1">
                      External Reference *
                    </label>
                    <input
                      type="text"
                      required
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g. MP261214.0912"
                      className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode('inspect')}
                      className="h-9 rounded-lg border border-divider bg-app px-3 text-ink cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={modalBusy}
                      className="h-9 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                    >
                      {modalBusy ? 'Saving...' : 'Confirm Payment'}
                    </button>
                  </div>
                </form>
              )}

              {modalMode === 'void' && (
                <form onSubmit={handleVoidSubmit} className="space-y-3">
                  <div>
                    <label className="block font-medium text-ink-muted mb-1">Void Reason *</label>
                    <input
                      type="text"
                      required
                      value={voidReason}
                      onChange={(e) => setVoidReason(e.target.value)}
                      placeholder="e.g. Issued in error"
                      className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode('inspect')}
                      className="h-9 rounded-lg border border-divider bg-app px-3 text-ink cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={modalBusy}
                      className="h-9 rounded-lg bg-rose-600 px-4 font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {modalBusy ? 'Voiding...' : 'Confirm Void'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
