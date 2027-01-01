import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import { createApprovalRequest } from '../../inventory/api/approvalsApi'
import {
  createRefund,
  generateSalesIdempotencyKey,
  getRefund,
  getRefundEligibility,
  getSale,
  getSaleReceipt,
  LIVE_REFUND_REASON_CODES,
  listRefunds,
  listSales,
  quoteRefund,
  reprintSaleReceipt,
  type LivePaymentMethod,
  type LiveRefund,
  type LiveRefundDisposition,
  type LiveRefundEligibility,
  type LiveRefundQuote,
  type LiveRefundReasonCode,
  type LiveSale,
  type LiveSaleReceipt,
} from '../api/posSalesApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, PrinterIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'

type SalesTab = 'sales' | 'refunds'

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function printSaleReceiptDoc(receipt: LiveSaleReceipt) {
  const sale = receipt.sale
  const cur = sale.currency
  const exp = sale.currencyExponent
  const rows = (sale.lines || [])
    .map(
      (l) => `
      <tr>
        <td>${escapeHtml(l.productName)} (${l.quantity} x ${escapeHtml(formatMinorMoney(l.unitPriceMinor, cur, exp))})</td>
        <td class="right">${escapeHtml(formatMinorMoney(l.totalMinor, cur, exp))}</td>
      </tr>`,
    )
    .join('')

  printHtmlDocument(
    `Receipt ${sale.receiptNumber}`,
    `
    <div class="doc">
      <h1>${escapeHtml(receipt.settings.heading || receipt.business.name)}</h1>
      <p><strong>Receipt:</strong> ${escapeHtml(sale.receiptNumber)}${receipt.copyNumber > 0 ? ` — REPRINT COPY #${receipt.copyNumber}` : ''}</p>
      <p><strong>Branch:</strong> ${escapeHtml(receipt.branch.name)} | <strong>Till:</strong> ${escapeHtml(sale.till.name)}</p>
      <table><tbody>${rows}</tbody></table>
      <p class="right bold">Total: ${escapeHtml(formatMinorMoney(sale.totalMinor, cur, exp))}</p>
      <p class="right">Paid (${escapeHtml(sale.payment.method)}): ${escapeHtml(formatMinorMoney(sale.payment.amountTenderedMinor, cur, exp))}</p>
    </div>`,
  )
}

export function LiveSalesView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)

  const activeTab: SalesTab = searchParams.get('tab') === 'refunds' ? 'refunds' : 'sales'
  // ?customerId= limits the sales list to one customer (linked from the customer profile).
  const customerFilter = searchParams.get('customerId') || ''
  const [branchId, setBranchId] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)

  // Sales list state
  // ?search= deep link (e.g. from a customer's purchase history) pre-fills the receipt search.
  const [saleSearch, setSaleSearch] = useState(() => searchParams.get('search') || '')
  const [debouncedSaleSearch, setDebouncedSaleSearch] = useState(() => searchParams.get('search') || '')
  const [paymentMethod, setPaymentMethod] = useState<'' | LivePaymentMethod>('')
  const [refundStatus, setRefundStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sales, setSales] = useState<LiveSale[]>([])
  const [salesCursor, setSalesCursor] = useState<string | null>(null)
  const [salesHasMore, setSalesHasMore] = useState(false)
  const [salesLoading, setSalesLoading] = useState(true)
  const [salesLoadingMore, setSalesLoadingMore] = useState(false)
  const [salesError, setSalesError] = useState<string | null>(null)

  // Refunds list state
  const [refundDisposition, setRefundDisposition] = useState<'' | LiveRefundDisposition>('')
  const [refundMethod, setRefundMethod] = useState<'' | LivePaymentMethod>('')
  const [refunds, setRefunds] = useState<LiveRefund[]>([])
  const [refundsCursor, setRefundsCursor] = useState<string | null>(null)
  const [refundsHasMore, setRefundsHasMore] = useState(false)
  const [refundsLoading, setRefundsLoading] = useState(false)
  const [refundsLoadingMore, setRefundsLoadingMore] = useState(false)
  const [refundsError, setRefundsError] = useState<string | null>(null)

  // Sale detail & Refund workflow modal
  const [activeSale, setActiveSale] = useState<LiveSale | null>(null)
  const [activeReceipt, setActiveReceipt] = useState<LiveSaleReceipt | null>(null)
  const [eligibility, setEligibility] = useState<LiveRefundEligibility | null>(null)
  const [refundQtyMap, setRefundQtyMap] = useState<Record<string, string>>({})
  const [disposition, setDisposition] = useState<LiveRefundDisposition>('sellable')
  const [refundQuote, setRefundQuote] = useState<LiveRefundQuote | null>(null)
  const [refundReasonCode, setRefundReasonCode] = useState<LiveRefundReasonCode>('customer_return')
  const [refundNote, setRefundNote] = useState('')
  const [payingShiftId, setPayingShiftId] = useState('')
  const [approvalRequestId, setApprovalRequestId] = useState('')
  const [refundIdemKey, setRefundIdemKey] = useState(() => generateSalesIdempotencyKey('rfnd'))
  const [reprintIdemKey, setReprintIdemKey] = useState(() => generateSalesIdempotencyKey('rprnt'))
  const [modalBusy, setModalBusy] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)

  // Inspected refund modal
  const [inspectedRefund, setInspectedRefund] = useState<LiveRefund | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSaleSearch(saleSearch.trim()), 280)
    return () => window.clearTimeout(t)
  }, [saleSearch])

  // Fetch Sales
  useEffect(() => {
    if (activeTab !== 'sales' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listSales(token, businessId, {
          branchId: branchId || undefined,
          paymentMethod: paymentMethod || undefined,
          refundStatus: refundStatus || undefined,
          customerId: customerFilter || undefined,
          search: debouncedSaleSearch || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setSales(res.sales)
        setSalesCursor(res.nextCursor)
        setSalesHasMore(res.hasMore)
        setSalesError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setSalesError(extractErrorMessage(err, 'Unable to load sales.'))
        }
      } finally {
        if (!controller.signal.aborted) setSalesLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    paymentMethod,
    refundStatus,
    customerFilter,
    debouncedSaleSearch,
    dateFrom,
    dateTo,
    refreshTick,
  ])

  // Fetch Refunds
  useEffect(() => {
    if (activeTab !== 'refunds' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listRefunds(token, businessId, {
          branchId: branchId || undefined,
          disposition: refundDisposition || undefined,
          method: refundMethod || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setRefunds(res.refunds)
        setRefundsCursor(res.nextCursor)
        setRefundsHasMore(res.hasMore)
        setRefundsError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setRefundsError(extractErrorMessage(err, 'Unable to load refunds.'))
        }
      } finally {
        if (!controller.signal.aborted) setRefundsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    refundDisposition,
    refundMethod,
    dateFrom,
    dateTo,
    refreshTick,
  ])

  const switchTab = (tab: SalesTab) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
    if (tab === 'sales') setSalesLoading(true)
    else setRefundsLoading(true)
  }

  const openSaleDetail = async (saleId: string) => {
    setModalError(null)
    setRefundQuote(null)
    setRefundNote('')
    setPayingShiftId('')
    setApprovalRequestId('')
    setRefundIdemKey(generateSalesIdempotencyKey('rfnd'))
    setReprintIdemKey(generateSalesIdempotencyKey('rprnt'))
    try {
      const [sale, rcpt, elig] = await Promise.all([
        getSale(token, businessId, saleId),
        getSaleReceipt(token, businessId, saleId).catch(() => null),
        getRefundEligibility(token, businessId, saleId).catch(() => null),
      ])
      setActiveSale(sale)
      setActiveReceipt(rcpt)
      setEligibility(elig)
      const map: Record<string, string> = {}
      for (const ln of elig?.lines || []) {
        map[ln.saleLineId] = '0'
      }
      setRefundQtyMap(map)
    } catch (err) {
      setSalesError(extractErrorMessage(err, 'Unable to load sale details.'))
    }
  }

  const handleReprint = async () => {
    if (!activeSale || modalBusy) return
    setModalError(null)
    setModalBusy('reprint')
    try {
      const reprinted = await reprintSaleReceipt(
        token,
        businessId,
        activeSale.id,
        { reason: 'Reprint requested from Sales history', destination: 'Browser print' },
        reprintIdemKey,
      )
      setActiveReceipt(reprinted)
      setReprintIdemKey(generateSalesIdempotencyKey('rprnt'))
      printSaleReceiptDoc(reprinted)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setReprintIdemKey(generateSalesIdempotencyKey('rprnt'))
      }
      setModalError(extractErrorMessage(err, 'Unable to reprint receipt.'))
    } finally {
      setModalBusy(null)
    }
  }

  const handleQuoteRefund = async () => {
    if (!activeSale || !eligibility || modalBusy) return
    setModalError(null)
    const lines: Array<{ saleLineId: string; quantity: number }> = []
    for (const ln of eligibility.lines) {
      const qty = Number.parseInt(refundQtyMap[ln.saleLineId] ?? '0', 10)
      if (Number.isFinite(qty) && qty > 0) {
        if (qty > ln.refundableQuantity) {
          setModalError(`${ln.productName}: Maximum refundable quantity is ${ln.refundableQuantity}.`)
          return
        }
        lines.push({ saleLineId: ln.saleLineId, quantity: qty })
      }
    }
    if (lines.length === 0) {
      setModalError('Enter a refund quantity greater than 0 for at least one line.')
      return
    }
    setModalBusy('quote')
    try {
      const quote = await quoteRefund(token, businessId, activeSale.id, { lines, disposition })
      setRefundQuote(quote)
      setRefundIdemKey(generateSalesIdempotencyKey('rfnd'))
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to quote refund.'))
    } finally {
      setModalBusy(null)
    }
  }

  const handleRequestRefundApproval = async () => {
    if (!activeSale || !refundQuote || modalBusy) return
    setModalError(null)
    setModalBusy('approval')
    try {
      const req = await createApprovalRequest(token, businessId, {
        branchId: activeSale.branch.id,
        kind: 'refund',
        reason: refundNote.trim() || `Refund for ${activeSale.receiptNumber}`,
        expectedVersion: refundQuote.saleVersion,
        target: {
          refundQuoteId: refundQuote.refundQuoteId,
          reasonCode: refundReasonCode,
        },
      })
      setApprovalRequestId(req.id)
      setNotice(
        `Refund approval request ${req.id} submitted. Once a manager approves it in Approvals, submit the refund.`,
      )
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to request refund approval.'))
    } finally {
      setModalBusy(null)
    }
  }

  const handleProcessRefund = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeSale || !refundQuote || !refundNote.trim() || modalBusy) return
    setModalError(null)
    setModalBusy('refund')
    try {
      const created = await createRefund(
        token,
        businessId,
        activeSale.id,
        {
          lines: refundQuote.lines.map((l) => ({
            saleLineId: l.saleLineId,
            quantity: l.quantity,
          })),
          disposition: refundQuote.disposition,
          reasonCode: refundReasonCode,
          note: refundNote.trim(),
          refundQuoteId: refundQuote.refundQuoteId,
          payingShiftId: payingShiftId.trim() || null,
          approvalRequestId: approvalRequestId.trim() || null,
        },
        refundIdemKey,
      )
      setNotice(
        `Refund ${created.number} posted (${formatMinorMoney(created.amountMinor, created.currency, currencyExponent)}).`,
      )
      setActiveSale(null)
      setRefundQuote(null)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setRefundIdemKey(generateSalesIdempotencyKey('rfnd'))
      }
      setModalError(extractErrorMessage(err, 'Unable to process refund.'))
    } finally {
      setModalBusy(null)
    }
  }

  const openRefundDetail = async (refundId: string) => {
    try {
      const detail = await getRefund(token, businessId, refundId)
      setInspectedRefund(detail)
    } catch (err) {
      setRefundsError(extractErrorMessage(err, 'Unable to load refund details.'))
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Sales & Refunds</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Inspect completed sales, reprint official receipts, and quote or process refunds.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'sales') setSalesLoading(true)
              else setRefundsLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          <Link
            to="/pos"
            className="inline-flex items-center h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
          >
            Open POS
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      {customerFilter && activeTab === 'sales' && (
        <Alert variant="info">
          <span>Showing sales for one customer.</span>{' '}
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams(searchParams)
              next.delete('customerId')
              setSearchParams(next)
            }}
            className="font-semibold underline cursor-pointer"
          >
            Show all sales
          </button>
        </Alert>
      )}

      {/* Tabs + Branch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchTab('sales')}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer ${
              activeTab === 'sales'
                ? 'bg-primary text-on-primary'
                : 'bg-surface text-ink-muted border border-divider'
            }`}
          >
            Sales & Receipts
          </button>
          <button
            type="button"
            onClick={() => switchTab('refunds')}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer ${
              activeTab === 'refunds'
                ? 'bg-primary text-on-primary'
                : 'bg-surface text-ink-muted border border-divider'
            }`}
          >
            Refunds
          </button>
        </div>

        <select
          value={branchId}
          onChange={(e) => {
            setBranchId(e.target.value)
            if (activeTab === 'sales') setSalesLoading(true)
            else setRefundsLoading(true)
          }}
          aria-label="Filter by branch"
          className="h-9 rounded-lg border border-divider bg-surface px-3 text-sm text-ink"
        >
          <option value="">All permitted branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>
      </div>

      {/* ── SALES TAB ─────────────────────────────────────────────────────── */}
      {activeTab === 'sales' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 bg-surface border border-divider rounded-xl p-3.5">
            <div className="relative lg:col-span-2">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={saleSearch}
                onChange={(e) => {
                  setSaleSearch(e.target.value)
                  setSalesLoading(true)
                }}
                placeholder="Search receipt number..."
                className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink"
              />
            </div>

            <select
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as '' | LivePaymentMethod)
                setSalesLoading(true)
              }}
              aria-label="Payment method"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All payment methods</option>
              <option value="cash">Cash</option>
              <option value="mobile_money">Mobile Money</option>
              <option value="card">Card</option>
            </select>

            <select
              value={refundStatus}
              onChange={(e) => {
                setRefundStatus(e.target.value)
                setSalesLoading(true)
              }}
              aria-label="Refund status"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All refund states</option>
              <option value="none">Not refunded</option>
              <option value="partial">Partially refunded</option>
              <option value="full">Fully refunded</option>
            </select>

            <div className="flex gap-1.5">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setSalesLoading(true)
                }}
                aria-label="Date from"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setSalesLoading(true)
                }}
                aria-label="Date to"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink"
              />
            </div>
          </div>

          {salesError && <Alert variant="danger">{salesError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Branch & Till</th>
                    <th className="px-4 py-3">Cashier</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Refunds</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {salesLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                        Loading sales...
                      </td>
                    </tr>
                  ) : sales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                        No sales match your filters.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr key={s.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{s.receiptNumber}</div>
                          <div className="text-xs text-ink-muted">
                            {formatDateTime(s.completedAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium text-ink">{s.branch.name}</div>
                          <div className="text-ink-muted">{s.till.name}</div>
                        </td>
                        <td className="px-4 py-3 text-ink">{s.cashier.name}</td>
                        <td className="px-4 py-3 capitalize text-xs text-ink-muted">
                          {s.payment.method.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {formatMinorMoney(s.totalMinor, s.currency, s.currencyExponent)}
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">
                          {s.refundStatus === 'none' ? (
                            <span className="text-ink-muted">None</span>
                          ) : (
                            <span className="font-medium text-rose-700">
                              {s.refundStatus} (
                              {formatMinorMoney(s.refundedMinor, s.currency, s.currencyExponent)})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openSaleDetail(s.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {salesHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={salesLoadingMore}
                  onClick={async () => {
                    if (!salesCursor) return
                    setSalesLoadingMore(true)
                    try {
                      const res = await listSales(token, businessId, {
                        branchId: branchId || undefined,
                        paymentMethod: paymentMethod || undefined,
                        refundStatus: refundStatus || undefined,
                        customerId: customerFilter || undefined,
                        search: debouncedSaleSearch || undefined,
                        dateFrom: dateFrom || undefined,
                        dateTo: dateTo || undefined,
                        cursor: salesCursor,
                        limit: 25,
                      })
                      setSales((prev) => [...prev, ...res.sales])
                      setSalesCursor(res.nextCursor)
                      setSalesHasMore(res.hasMore)
                    } finally {
                      setSalesLoadingMore(false)
                    }
                  }}
                  className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
                >
                  {salesLoadingMore ? 'Loading more...' : 'Load more sales'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── REFUNDS TAB ───────────────────────────────────────────────────── */}
      {activeTab === 'refunds' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
            <select
              value={refundDisposition}
              onChange={(e) => {
                setRefundDisposition(e.target.value as '' | LiveRefundDisposition)
                setRefundsLoading(true)
              }}
              aria-label="Disposition"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All dispositions</option>
              <option value="sellable">Sellable (restocked)</option>
              <option value="damaged">Damaged</option>
            </select>

            <select
              value={refundMethod}
              onChange={(e) => {
                setRefundMethod(e.target.value as '' | LivePaymentMethod)
                setRefundsLoading(true)
              }}
              aria-label="Refund method"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All methods</option>
              <option value="cash">Cash</option>
              <option value="mobile_money">Mobile Money</option>
              <option value="card">Card</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value)
                setRefundsLoading(true)
              }}
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value)
                setRefundsLoading(true)
              }}
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>

          {refundsError && <Alert variant="danger">{refundsError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Refund #</th>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Disposition</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Posted</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {refundsLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                        Loading refunds...
                      </td>
                    </tr>
                  ) : refunds.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                        No refunds found.
                      </td>
                    </tr>
                  ) : (
                    refunds.map((rf) => (
                      <tr key={rf.id} className="hover:bg-app/40">
                        <td className="px-4 py-3 font-semibold text-ink">{rf.number}</td>
                        <td className="px-4 py-3 text-xs font-mono text-ink-muted">
                          {rf.receiptNumber}
                        </td>
                        <td className="px-4 py-3 text-ink">{rf.branch.name}</td>
                        <td className="px-4 py-3 capitalize text-xs text-ink-muted">
                          {rf.disposition}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-rose-700">
                          -{formatMinorMoney(rf.amountMinor, rf.currency, currencyExponent)}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted">
                          {formatDateTime(rf.postedAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openRefundDetail(rf.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {refundsHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={refundsLoadingMore}
                  onClick={async () => {
                    if (!refundsCursor) return
                    setRefundsLoadingMore(true)
                    try {
                      const res = await listRefunds(token, businessId, {
                        branchId: branchId || undefined,
                        disposition: refundDisposition || undefined,
                        method: refundMethod || undefined,
                        dateFrom: dateFrom || undefined,
                        dateTo: dateTo || undefined,
                        cursor: refundsCursor,
                        limit: 25,
                      })
                      setRefunds((prev) => [...prev, ...res.refunds])
                      setRefundsCursor(res.nextCursor)
                      setRefundsHasMore(res.hasMore)
                    } finally {
                      setRefundsLoadingMore(false)
                    }
                  }}
                  className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
                >
                  {refundsLoadingMore ? 'Loading more...' : 'Load more refunds'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SALE DETAIL & REFUND MODAL ────────────────────────────────────── */}
      {activeSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sale details"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-2 border-b border-divider px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Receipt {activeSale.receiptNumber}
                </h2>
                <p className="text-xs text-ink-muted">
                  {activeSale.branch.name} · {activeSale.till.name} · {activeSale.cashier.name} ·{' '}
                  {formatDateTime(activeSale.completedAt)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {activeReceipt && (
                  <button
                    type="button"
                    disabled={Boolean(modalBusy)}
                    onClick={() => void handleReprint()}
                    className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-primary cursor-pointer"
                  >
                    <PrinterIcon className="h-3.5 w-3.5" />
                    <span>{modalBusy === 'reprint' ? 'Printing...' : 'Reprint'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveSale(null)}
                  className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-sm">
              {modalError && <Alert variant="danger">{modalError}</Alert>}

              {/* Sale Lines */}
              <div className="rounded-lg border border-divider overflow-hidden">
                <table className="min-w-full divide-y divide-divider text-xs">
                  <thead className="bg-app/70 text-left text-ink-muted">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {(activeSale.lines || []).map((ln) => (
                      <tr key={ln.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-ink">{ln.productName}</div>
                          <div className="text-ink-muted">
                            {ln.sku ? `${ln.sku} · ` : ''}
                            {formatMinorMoney(
                              ln.unitPriceMinor,
                              activeSale.currency,
                              activeSale.currencyExponent,
                            )}
                            {ln.refundedQuantity > 0 ? ` · ${ln.refundedQuantity} refunded` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{ln.quantity}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {formatMinorMoney(
                            ln.totalMinor,
                            activeSale.currency,
                            activeSale.currencyExponent,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="rounded-lg bg-app p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Total</span>
                  <span className="font-bold text-ink">
                    {formatMinorMoney(
                      activeSale.totalMinor,
                      activeSale.currency,
                      activeSale.currencyExponent,
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Payment ({activeSale.payment.method.replace('_', ' ')})</span>
                  <span>
                    Tendered{' '}
                    {formatMinorMoney(
                      activeSale.payment.amountTenderedMinor,
                      activeSale.currency,
                      activeSale.currencyExponent,
                    )}{' '}
                    · Change{' '}
                    {formatMinorMoney(
                      activeSale.payment.changeMinor,
                      activeSale.currency,
                      activeSale.currencyExponent,
                    )}
                  </span>
                </div>
              </div>

              {/* Refund Workflow */}
              {eligibility && eligibility.eligible && !restricted && (
                <div className="rounded-xl border border-divider p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                    Issue Refund (Max:{' '}
                    {formatMinorMoney(
                      eligibility.refundableMinor,
                      eligibility.currency,
                      activeSale.currencyExponent,
                    )}
                    )
                  </div>

                  {!refundQuote ? (
                    <div className="space-y-2.5">
                      {eligibility.lines
                        .filter((l) => l.refundableQuantity > 0)
                        .map((ln) => (
                          <div
                            key={ln.saleLineId}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span>
                              <span className="font-medium text-ink">{ln.productName}</span>{' '}
                              <span className="text-ink-muted">
                                (max {ln.refundableQuantity})
                              </span>
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={ln.refundableQuantity}
                              step={1}
                              value={refundQtyMap[ln.saleLineId] ?? '0'}
                              onChange={(e) =>
                                setRefundQtyMap((prev) => ({
                                  ...prev,
                                  [ln.saleLineId]: e.target.value,
                                }))
                              }
                              className="h-8 w-20 rounded-lg border border-divider bg-app px-2 text-right tabular-nums text-ink"
                            />
                          </div>
                        ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <select
                          value={disposition}
                          onChange={(e) => setDisposition(e.target.value as LiveRefundDisposition)}
                          className="h-9 rounded-lg border border-divider bg-app px-3 text-xs text-ink"
                        >
                          <option value="sellable">Sellable (return to stock)</option>
                          <option value="damaged">Damaged (do not restock)</option>
                        </select>
                        <button
                          type="button"
                          disabled={Boolean(modalBusy)}
                          onClick={() => void handleQuoteRefund()}
                          className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
                        >
                          {modalBusy === 'quote' ? 'Quoting...' : 'Quote Refund'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleProcessRefund} className="space-y-3">
                      <div className="rounded-lg bg-rose-50/60 border border-rose-200/80 p-3 text-xs flex justify-between">
                        <span className="font-semibold text-rose-900">
                          Quoted Refund ({refundQuote.disposition})
                        </span>
                        <span className="font-bold tabular-nums text-rose-900">
                          {formatMinorMoney(
                            refundQuote.amountMinor,
                            refundQuote.currency,
                            activeSale.currencyExponent,
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <select
                          value={refundReasonCode}
                          onChange={(e) =>
                            setRefundReasonCode(e.target.value as LiveRefundReasonCode)
                          }
                          className="h-9 rounded-lg border border-divider bg-app px-2.5 text-xs text-ink"
                        >
                          {LIVE_REFUND_REASON_CODES.map((rc) => (
                            <option key={rc.value} value={rc.value}>
                              {rc.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={refundNote}
                          onChange={(e) => setRefundNote(e.target.value)}
                          placeholder="Reason note *"
                          className="h-9 rounded-lg border border-divider bg-app px-2.5 text-xs text-ink"
                        />
                        {refundQuote.openShiftRequired && (
                          <input
                            type="text"
                            value={payingShiftId}
                            onChange={(e) => setPayingShiftId(e.target.value)}
                            placeholder="Open paying shift ID (required for cash)"
                            className="h-9 rounded-lg border border-divider bg-app px-2.5 text-xs font-mono text-ink"
                          />
                        )}
                        {refundQuote.approvalRequired && (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={approvalRequestId}
                              onChange={(e) => setApprovalRequestId(e.target.value)}
                              placeholder="Approved request ID"
                              className="h-9 flex-1 rounded-lg border border-divider bg-app px-2.5 text-xs font-mono text-ink"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRequestRefundApproval()}
                              className="h-9 rounded-lg border border-primary/50 bg-primary/10 px-2.5 text-xs font-semibold text-primary cursor-pointer"
                            >
                              Request
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRefundQuote(null)}
                          className="h-9 rounded-lg border border-divider bg-app px-3 text-xs text-ink cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={Boolean(modalBusy) || !refundNote.trim()}
                          className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                        >
                          {modalBusy === 'refund' ? 'Processing...' : 'Confirm Refund'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inspected Refund Modal */}
      {inspectedRefund && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Refund details"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">{inspectedRefund.number}</h3>
                <p className="text-xs text-ink-muted">
                  Receipt {inspectedRefund.receiptNumber} · {inspectedRefund.branch.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRefund(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-lg bg-app p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-ink-muted">Amount</span>
                <span className="font-bold text-rose-700">
                  -{formatMinorMoney(inspectedRefund.amountMinor, inspectedRefund.currency, currencyExponent)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Method / Disposition</span>
                <span className="capitalize text-ink">
                  {inspectedRefund.method.replace('_', ' ')} · {inspectedRefund.disposition}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Refunded By</span>
                <span className="text-ink">{inspectedRefund.refundedBy.name}</span>
              </div>
              <div className="pt-1 border-t border-divider">
                <div className="text-ink-muted">Note ({inspectedRefund.reasonCode})</div>
                <div className="text-ink">{inspectedRefund.note}</div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedRefund(null)}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
