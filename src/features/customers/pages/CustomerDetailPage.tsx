import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { formatDateTime, formatMoney, fromMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  ArrowLeftIcon,
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  ShoppingCartIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import type { LivePaymentMethod, LiveSale } from '../../sales/api/posSalesApi'
import {
  archiveCustomer,
  getCustomer,
  reactivateCustomer,
  type LiveCustomerDetail,
} from '../api/customersApi'

type PurchaseTab = 'all' | 'confirmed' | 'refunded'

const PAYMENT_LABELS: Record<LivePaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  card: 'Card',
}

function saleStatus(sale: LiveSale): 'Confirmed' | 'Refunded' | 'Partially Refunded' {
  if (sale.refundedMinor > 0 && sale.refundedMinor >= sale.totalMinor) return 'Refunded'
  if (sale.refundedMinor > 0) return 'Partially Refunded'
  return 'Confirmed'
}

function statusPillClass(status: ReturnType<typeof saleStatus>) {
  if (status === 'Confirmed') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Refunded') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  return 'bg-amber-50 text-amber-900 border border-amber-200/80'
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const canExport = can(session?.activeBusiness.role, 'export')

  const [customer, setCustomer] = useState<LiveCustomerDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const [purchaseTab, setPurchaseTab] = useState<PurchaseTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<{ variant: 'success' | 'info' | 'danger'; text: string } | null>(
    navNotice ? { variant: 'success', text: navNotice } : null,
  )
  const [statusReason, setStatusReason] = useState('')
  const [statusFormOpen, setStatusFormOpen] = useState(false)
  const [statusBusy, setStatusBusy] = useState(false)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setLoadError(null)
      await getCustomer(token, businessId, id, controller.signal)
        .then(setCustomer)
        .catch((cause) => {
          if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Customer not found.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [id, token, businessId, refreshTick])

  const customerSales = useMemo(() => customer?.recentSales ?? [], [customer])

  const tenderStats = useMemo(() => {
    const total = customerSales.reduce((s, r) => s + r.totalMinor, 0)
    return (Object.keys(PAYMENT_LABELS) as LivePaymentMethod[]).map((method) => {
      const matching = customerSales.filter((s) => s.payment?.method === method)
      const amountMinor = matching.reduce((sum, s) => sum + s.totalMinor, 0)
      return {
        method,
        label: PAYMENT_LABELS[method],
        count: matching.length,
        amount: fromMinor(amountMinor),
        pct: total > 0 ? Number(((amountMinor / total) * 100).toFixed(1)) : 0,
      }
    })
  }, [customerSales])

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return customerSales.filter((sale) => {
      const status = saleStatus(sale)
      if (purchaseTab === 'confirmed' && status !== 'Confirmed') return false
      if (purchaseTab === 'refunded' && status === 'Confirmed') return false
      if (!q) return true
      return (
        sale.receiptNumber.toLowerCase().includes(q) ||
        sale.branch?.name.toLowerCase().includes(q) ||
        (PAYMENT_LABELS[sale.payment?.method] || '').toLowerCase().includes(q)
      )
    })
  }, [customerSales, purchaseTab, searchQuery])

  const changeStatus = useCallback(async () => {
    if (!customer) return
    const reason = statusReason.trim()
    if (!reason) {
      setNotice({ variant: 'danger', text: 'Give a reason for this change.' })
      return
    }
    setStatusBusy(true)
    try {
      if (customer.status === 'archived') {
        await reactivateCustomer(token, businessId, customer.id, reason)
        setNotice({ variant: 'success', text: `${customer.name} is active again.` })
      } else {
        await archiveCustomer(token, businessId, customer.id, reason)
        setNotice({
          variant: 'success',
          text: `${customer.name} was archived. Their sales history is kept.`,
        })
      }
      setStatusFormOpen(false)
      setStatusReason('')
      setRefreshTick((t) => t + 1)
    } catch (cause) {
      setNotice({ variant: 'danger', text: extractErrorMessage(cause, 'Could not update this customer.') })
    } finally {
      setStatusBusy(false)
    }
  }, [customer, statusReason, token, businessId])

  if (loading && !customer) {
    return <div className="py-16 text-center text-sm text-ink-muted">Loading customer…</div>
  }

  if (!customer) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">{loadError || 'Customer not found.'}</Alert>
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Customers</span>
        </Link>
      </div>
    )
  }

  const archived = customer.status === 'archived'
  const totalSpent = fromMinor(customer.netSpendMinor)
  const orderCount = customer.orderCount ?? 0
  const totalRefunded = fromMinor(customerSales.reduce((sum, s) => sum + (s.refundedMinor || 0), 0))
  const totalDiscounts = fromMinor(customerSales.reduce((sum, s) => sum + (s.discountMinor || 0), 0))
  const avgOrder = orderCount > 0 ? totalSpent / orderCount : 0
  const lastSale = customerSales[0]
  const preferredTender = [...tenderStats].sort((a, b) => b.amount - a.amount)[0]
  const confirmedCount = customerSales.filter((s) => saleStatus(s) === 'Confirmed').length
  const refundedCount = customerSales.length - confirmedCount

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedSales = filteredSales.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportPurchases = () => {
    downloadCsvFile(`customer_${customer.name.toLowerCase().replace(/\s+/g, '_')}_purchases.csv`, [
      [
        'Receipt',
        'Completed',
        'Shop',
        'Cashier',
        'Payment',
        `Discount (${currency})`,
        `Total (${currency})`,
        `Refunded (${currency})`,
        'Status',
      ],
      ...customerSales.map((s) => [
        s.receiptNumber,
        s.completedAt,
        s.branch?.name || '',
        s.cashier?.name || '',
        PAYMENT_LABELS[s.payment?.method] || s.payment?.method || '',
        fromMinor(s.discountMinor),
        fromMinor(s.totalMinor),
        fromMinor(s.refundedMinor),
        saleStatus(s),
      ]),
    ])
    setNotice({ variant: 'success', text: `Exported ${customerSales.length} purchases to CSV.` })
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/customers"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to customers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
              {customer.name}
              {archived && (
                <span className="ml-2 align-middle inline-flex rounded-full border border-divider bg-app px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                  Archived
                </span>
              )}
            </h1>
            <p className="text-xs text-ink-muted truncate">
              {customer.company ? `${customer.company} · ` : ''}
              Customer since{' '}
              {Number.isNaN(Date.parse(customer.createdAt))
                ? customer.createdAt
                : new Date(customer.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={customerSales.length === 0}
              onClick={handleExportPurchases}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setStatusFormOpen((v) => !v)}
            className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
          >
            {archived ? 'Reactivate' : 'Archive'}
          </button>
          {!archived && (
            <Link
              to={`/customers/${customer.id}/edit`}
              className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
            >
              Edit Profile
            </Link>
          )}
          {!archived && (
            <Link
              to={`/pos?customer=${encodeURIComponent(customer.id)}`}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <ShoppingCartIcon className="h-3.5 w-3.5" />
              <span>New Sale</span>
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.text}
        </Alert>
      )}

      {statusFormOpen && (
        <section className="rounded-xl border border-divider bg-surface p-4 space-y-3">
          <p className="text-sm font-semibold text-ink">
            {archived
              ? `Reactivate ${customer.name}?`
              : `Archive ${customer.name}? They will be hidden from the list and the till; their sales stay.`}
          </p>
          <textarea
            rows={2}
            maxLength={500}
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Reason (required)"
            className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStatusFormOpen(false)}
              className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={statusBusy || !statusReason.trim()}
              onClick={() => void changeStatus()}
              className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {statusBusy ? 'Saving…' : archived ? 'Reactivate' : 'Archive'}
            </button>
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Total Spent</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSpent)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums truncate">
            Avg {currency} {formatMoney(avgOrder)} / order
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Orders</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {orderCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {totalRefunded > 0
              ? `Refunded ${currency} ${formatMoney(totalRefunded)}`
              : `${confirmedCount} confirmed recently`}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Items Purchased</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {customer.itemCount ?? '—'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums truncate">
            {totalDiscounts > 0
              ? `Saved ${currency} ${formatMoney(totalDiscounts)} in discounts`
              : 'Across all purchases'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Last Purchase</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink truncate">
            {customer.lastPurchaseAt ? formatDateTime(customer.lastPurchaseAt) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">
            {lastSale
              ? preferredTender?.amount
                ? `Prefers ${preferredTender.label}`
                : lastSale.branch?.name
              : 'No purchases yet'}
          </p>
        </div>
      </div>

      {/* Profile & Payment Preferences */}
      <section className="rounded-xl border border-divider bg-surface p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div>
          <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-3">Customer Profile</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div>
              <dt className="text-xs text-ink-muted">Phone</dt>
              <dd className="mt-0.5 font-semibold text-ink tabular-nums">{customer.phone || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Company</dt>
              <dd className="mt-0.5 font-semibold text-ink">{customer.company || 'Individual'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-muted">Email</dt>
              <dd className="mt-0.5 font-semibold text-ink break-all">{customer.email || '—'}</dd>
            </div>
            {customer.notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Notes</dt>
                <dd className="mt-0.5 text-xs text-ink leading-relaxed">{customer.notes}</dd>
              </div>
            )}
            {archived && customer.archivedReason && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Archived because</dt>
                <dd className="mt-0.5 text-xs text-ink leading-relaxed">{customer.archivedReason}</dd>
              </div>
            )}
          </dl>
        </div>

        {customerSales.length > 0 && (
          <div className="space-y-3 lg:border-l lg:border-divider/70 lg:pl-5">
            <h3 className="font-heading text-xs sm:text-sm font-bold text-black">
              Payment Breakdown (recent purchases)
            </h3>
            <div className="space-y-2.5">
              {tenderStats
                .filter((t) => t.count > 0)
                .map((t) => (
                  <div key={t.method} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">
                        {t.label} ({t.count})
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {currency} {formatMoney(t.amount)} · {t.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          t.method === 'card'
                            ? 'bg-emerald-600'
                            : t.method === 'mobile_money'
                              ? 'bg-sky-600'
                              : 'bg-primary'
                        }`}
                        style={{ width: `${Math.min(100, t.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* Purchase History */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-divider px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'Recent Purchases', customerSales.length],
                ['confirmed', 'Confirmed', confirmedCount],
                ['refunded', 'Refunded', refundedCount],
              ] as const
            ).map(([key, label, count]) => {
              const active = purchaseTab === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setPurchaseTab(key)
                    setCurrentPage(1)
                  }}
                  className={`relative flex items-center gap-1.5 pb-3 pt-1 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>{label}</span>
                  <span className="text-[11px] text-ink-muted tabular-nums">{count}</span>
                  {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />}
                </button>
              )
            })}
          </div>

          <div className="relative w-full sm:w-60 pb-2.5 sm:pb-2">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search receipt or shop..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-8 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setCurrentPage(1)
                }}
                aria-label="Clear search"
                className="absolute right-2 top-[calc(50%-4px)] -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {paginatedSales.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm text-ink-muted">No purchases match this filter for {customer.name}.</p>
              {!archived && (
                <Link
                  to={`/pos?customer=${encodeURIComponent(customer.id)}`}
                  className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
                >
                  Create a Sale at POS
                </Link>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Receipt / Date</th>
                  <th className="px-3 py-2.5">Shop &amp; Cashier</th>
                  <th className="px-3 py-2.5">Payment</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedSales.map((sale) => {
                  const status = saleStatus(sale)
                  return (
                    <tr key={sale.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-ink">{sale.receiptNumber}</div>
                        <div className="text-[11px] text-ink-muted">{formatDateTime(sale.completedAt)}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="text-ink font-medium">{sale.branch?.name}</div>
                        <div className="text-[11px] text-ink-muted">{sale.cashier?.name}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-app border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                          {PAYMENT_LABELS[sale.payment?.method] || sale.payment?.method || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        <div>
                          {sale.currency || currency} {formatMoney(fromMinor(sale.totalMinor))}
                        </div>
                        {sale.discountMinor > 0 && (
                          <div className="text-[11px] font-normal text-ink-muted">
                            Disc -{formatMoney(fromMinor(sale.discountMinor))}
                          </div>
                        )}
                        {sale.refundedMinor > 0 && (
                          <div className="text-[11px] font-semibold text-rose-700">
                            Ref -{formatMoney(fromMinor(sale.refundedMinor))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClass(status)}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/sales?search=${encodeURIComponent(sale.receiptNumber)}`}
                          title="Open in Sales to inspect, reprint or refund"
                          aria-label={`Open ${sale.receiptNumber} in Sales`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                        >
                          <EyeIcon className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {customer.hasMoreSales && (
          <p className="border-t border-divider px-4 py-2.5 text-xs text-ink-muted">
            Showing the most recent purchases.{' '}
            <Link
              to={`/sales?customerId=${encodeURIComponent(customer.id)}`}
              className="font-semibold text-primary hover:underline"
            >
              See all in Sales
            </Link>
          </p>
        )}

        {filteredSales.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filteredSales.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="purchases"
          />
        )}
      </section>
    </div>
  )
}

export default CustomerDetailPage
