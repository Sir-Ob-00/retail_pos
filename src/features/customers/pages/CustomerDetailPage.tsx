import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowLeftIcon,
  DownloadIcon,
  EyeIcon,
  PrinterIcon,
  SearchIcon,
  ShoppingCartIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { RefundModal, type RefundSubmitPayload } from '../../sales/components/RefundModal'
import { SaleDetailDrawer } from '../../sales/components/SaleDetailDrawer'
import { useSales } from '../../sales/context/useSales'
import { formatMoney } from '../../sales/data/mockSales'
import { printSaleReceipt } from '../../sales/lib/printReceipt'
import type { PaymentTender, SaleRecord } from '../../sales/types'
import { useSettings } from '../../settings'

type PurchaseTab = 'all' | 'confirmed' | 'refunded'

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { session, user } = useAuth()
  const { settings } = useSettings()
  const { customers, addException } = useWorkspaceData()
  const { sales, reprintSale, refundSale, approveReview } = useSales()

  const currency = session?.activeBusiness.currency || 'GHS'
  const canRefund = can(session?.activeBusiness.role, 'refund')
  const canExport = can(session?.activeBusiness.role, 'export')
  const customer = customers.find((c) => c.id === id)

  const [purchaseTab, setPurchaseTab] = useState<PurchaseTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'details' | 'receipt'>('details')
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ variant: 'success' | 'info' | 'danger'; text: string } | null>(
    null,
  )

  const customerSales = useMemo(() => {
    if (!customer) return []
    const cleanPhone = customer.phone?.replace(/\s+/g, '')
    return sales.filter((s) => {
      if ((s.currency || 'GHS') !== currency) return false
      if (s.customerName && s.customerName.toLowerCase() === customer.name.toLowerCase()) {
        return true
      }
      if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
        return true
      }
      return false
    })
  }, [customer, sales, currency])

  // Aggregated products bought by this customer (useful for warranty & B2B repeat orders)
  const purchasedProducts = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string
        name: string
        sku: string
        image: string
        qty: number
        spend: number
        lastDate: string
      }
    >()
    for (const sale of customerSales) {
      for (const line of sale.lines) {
        const netQty = Math.max(0, line.quantity - line.refundedQty)
        const existing = map.get(line.productId)
        if (existing) {
          existing.qty += netQty
          existing.spend += netQty * line.unitPrice
        } else {
          map.set(line.productId, {
            productId: line.productId,
            name: line.name,
            sku: line.sku,
            image: line.image,
            qty: netQty,
            spend: netQty * line.unitPrice,
            lastDate: sale.date,
          })
        }
      }
    }
    return [...map.values()].sort((a, b) => b.spend - a.spend)
  }, [customerSales])

  // Payment method distribution
  const tenderStats = useMemo(() => {
    const total = customerSales.reduce((s, r) => s + r.totalAmount, 0)
    const methods: PaymentTender[] = ['Card', 'Mobile Money', 'Cash']
    return methods.map((method) => {
      const matching = customerSales.filter((s) => s.tender === method)
      const amount = matching.reduce((sum, s) => sum + s.totalAmount, 0)
      return {
        method,
        count: matching.length,
        amount,
        pct: total > 0 ? Number(((amount / total) * 100).toFixed(1)) : 0,
      }
    })
  }, [customerSales])

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return customerSales.filter((sale) => {
      if (purchaseTab === 'confirmed' && sale.status !== 'Confirmed') return false
      if (
        purchaseTab === 'refunded' &&
        sale.status !== 'Refunded' &&
        sale.status !== 'Partially Refunded'
      ) {
        return false
      }
      if (!q) return true
      return (
        sale.id.toLowerCase().includes(q) ||
        sale.branchName.toLowerCase().includes(q) ||
        sale.tender.toLowerCase().includes(q) ||
        sale.lines.some((l) => l.name.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q))
      )
    })
  }, [customerSales, purchaseTab, searchQuery])

  if (!customer) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Customer not found.</Alert>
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

  const totalSpent = customerSales.reduce(
    (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
    0,
  )
  const totalRefunded = customerSales.reduce((sum, s) => sum + s.refundedAmount, 0)
  const totalDiscounts = customerSales.reduce((sum, s) => sum + s.discountAmount, 0)
  const totalItems = customerSales.reduce(
    (sum, s) =>
      sum + s.lines.reduce((lineSum, l) => lineSum + Math.max(0, l.quantity - l.refundedQty), 0),
    0,
  )
  const avgOrder = customerSales.length > 0 ? totalSpent / customerSales.length : 0
  const lastSale = customerSales[0]
  const preferredTender = [...tenderStats].sort((a, b) => b.amount - a.amount)[0]

  const confirmedCount = customerSales.filter((s) => s.status === 'Confirmed').length
  const refundedCount = customerSales.filter(
    (s) => s.status === 'Refunded' || s.status === 'Partially Refunded',
  ).length

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedSales = filteredSales.slice((safePage - 1) * pageSize, safePage * pageSize)

  const selectedSale = customerSales.find((s) => s.id === selectedSaleId) || null
  const refundTargetSale = customerSales.find((s) => s.id === refundTargetId) || null

  const handlePrintReceipt = (sale: SaleRecord) => {
    try {
      const nextCount = reprintSale(sale.id)
      printSaleReceipt({ ...sale, reprintCount: nextCount }, currency, settings)
      setNotice({ variant: 'info', text: `Print dialog opened for receipt ${sale.id}.` })
    } catch {
      setNotice({ variant: 'danger', text: `Could not open print dialog for ${sale.id}.` })
    }
  }

  const handleConfirmRefund = (payload: RefundSubmitPayload) => {
    if (!refundTargetSale) return
    try {
      const refId = refundSale(refundTargetSale.id, payload, user?.fullName || 'Store Manager')
      setRefundTargetId(null)
      setNotice({
        variant: 'success',
        text: `Refund ${refId} (${currency} ${formatMoney(payload.totalRefunded)}) posted for ${refundTargetSale.id}.`,
      })
    } catch (err) {
      setRefundTargetId(null)
      setNotice({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Could not post refund.',
      })
    }
  }

  const handleExportPurchases = () => {
    downloadCsvFile(`customer_${customer.name.toLowerCase().replace(/\s+/g, '_')}_purchases.csv`, [
      [
        'Receipt',
        'Date',
        'Time',
        'Shop',
        'Cashier',
        'Tender',
        'Items',
        `Discount (${currency})`,
        `Total (${currency})`,
        `Refunded (${currency})`,
        'Status',
      ],
      ...customerSales.map((s) => [
        s.id,
        s.date,
        s.time,
        s.branchName,
        s.cashierName,
        s.tender,
        s.lines.map((l) => `${l.quantity}x ${l.name}`).join('; '),
        s.discountAmount,
        s.totalAmount,
        s.refundedAmount,
        s.status,
      ]),
    ])
    setNotice({ variant: 'success', text: `Exported ${customerSales.length} purchases to CSV.` })
  }

  const statusPillClass = (status: SaleRecord['status']) => {
    if (status === 'Confirmed') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Refunded') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    if (status === 'Partially Refunded') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-sky-50 text-sky-800 border border-sky-200/80'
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
          <Link
            to={`/customers/${customer.id}/edit`}
            className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
          >
            Edit Profile
          </Link>
          <Link
            to={`/pos?customer=${encodeURIComponent(customer.id)}`}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <ShoppingCartIcon className="h-3.5 w-3.5" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.text}
        </Alert>
      )}

      {/* 4 Uniform White Executive KPI Cards */}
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
            {customerSales.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {totalRefunded > 0
              ? `Refunded ${currency} ${formatMoney(totalRefunded)}`
              : `${confirmedCount} confirmed`}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Items Purchased</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {totalItems}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums truncate">
            {totalDiscounts > 0
              ? `Saved ${currency} ${formatMoney(totalDiscounts)} in discounts`
              : `${purchasedProducts.length} distinct products`}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Last Purchase</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink truncate">
            {lastSale ? lastSale.dateLabel : '—'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">
            {lastSale
              ? `${preferredTender?.amount ? `Prefers ${preferredTender.method}` : lastSale.branchName}`
              : 'No purchases yet'}
          </p>
        </div>
      </div>

      {/* 2-Column Customer Intelligence Row: Profile + Products Bought */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Profile & Payment Preferences */}
        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-5">
          <div>
            <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-3">
              Customer Profile
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Phone</dt>
                <dd className="mt-0.5 font-semibold text-ink tabular-nums">
                  {customer.phone || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Company</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {customer.company || 'Individual'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Email</dt>
                <dd className="mt-0.5 font-semibold text-ink break-all">
                  {customer.email || '—'}
                </dd>
              </div>
              {customer.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-muted">Notes</dt>
                  <dd className="mt-0.5 text-xs text-ink leading-relaxed">{customer.notes}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Payment Breakdown */}
          {customerSales.length > 0 && (
            <div className="pt-4 border-t border-divider/70 space-y-3">
              <h3 className="font-heading text-xs sm:text-sm font-bold text-black">
                Payment Breakdown
              </h3>
              <div className="space-y-2.5">
                {tenderStats
                  .filter((t) => t.count > 0)
                  .map((t) => (
                    <div key={t.method} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">
                          {t.method} ({t.count})
                        </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {currency} {formatMoney(t.amount)} · {t.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.method === 'Card'
                              ? 'bg-emerald-600'
                              : t.method === 'Mobile Money'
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

        {/* Right: Products Purchased Summary */}
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Products Purchased ({purchasedProducts.length})
            </h2>
            <span className="text-xs text-ink-muted">Itemized lifetime summary</span>
          </div>

          {purchasedProducts.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No products purchased yet.
            </p>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-center">Qty</th>
                    <th className="px-3 py-2.5 text-right">Total Spend</th>
                    <th className="px-4 py-2.5 text-right">Last Bought</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {purchasedProducts.map((prod) => (
                    <tr key={prod.productId} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ThumbnailImage
                            src={prod.image}
                            alt={prod.name}
                            className="h-8 w-8 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink truncate max-w-[220px]">
                              {prod.name}
                            </div>
                            <div className="font-mono text-[11px] text-ink-muted">{prod.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-ink tabular-nums">
                        {prod.qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {currency} {formatMoney(prod.spend)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs text-ink-muted whitespace-nowrap">
                        {prod.lastDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Complete Interactive Purchase History Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-divider px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'All Purchases', customerSales.length],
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
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="relative w-full sm:w-60 pb-2.5 sm:pb-2">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search receipt or product..."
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
              <p className="text-sm text-ink-muted">
                No purchases match this filter for {customer.name}.
              </p>
              <Link
                to={`/pos?customer=${encodeURIComponent(customer.id)}`}
                className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
              >
                Create a Sale at POS
              </Link>
            </div>
          ) : (
            <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Receipt / Date</th>
                  <th className="px-3 py-2.5">Items Purchased</th>
                  <th className="px-3 py-2.5">Shop &amp; Cashier</th>
                  <th className="px-3 py-2.5">Payment</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedSales.map((sale) => (
                  <tr
                    key={sale.id}
                    onClick={() => {
                      setDrawerTab('details')
                      setSelectedSaleId(sale.id)
                    }}
                    className="hover:bg-app/40 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-ink">{sale.id}</div>
                      <div className="text-[11px] text-ink-muted">
                        {sale.date} · {sale.time}
                      </div>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <ul className="space-y-1 text-xs text-ink">
                        {sale.lines.map((line) => (
                          <li key={line.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              <strong className="tabular-nums">{line.quantity}×</strong> {line.name}
                              {line.refundedQty > 0 && (
                                <span className="ml-1 text-rose-700">({line.refundedQty} ret)</span>
                              )}
                            </span>
                            <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                              {formatMoney(line.unitPrice * line.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-ink font-medium">{sale.branchName}</div>
                      <div className="text-[11px] text-ink-muted">{sale.cashierName}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-app border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                        {sale.tender}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      <div>
                        {currency} {formatMoney(sale.totalAmount)}
                      </div>
                      {sale.discountAmount > 0 && (
                        <div className="text-[11px] font-normal text-ink-muted">
                          Disc -{formatMoney(sale.discountAmount)}
                        </div>
                      )}
                      {sale.refundedAmount > 0 && (
                        <div className="text-[11px] font-semibold text-rose-700">
                          Ref -{formatMoney(sale.refundedAmount)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClass(
                          sale.status,
                        )}`}
                      >
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerTab('details')
                            setSelectedSaleId(sale.id)
                          }}
                          title="Inspect receipt"
                          aria-label={`Inspect ${sale.id}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition cursor-pointer"
                        >
                          <EyeIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintReceipt(sale)}
                          title="Print receipt"
                          aria-label={`Print ${sale.id}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-200/80 bg-violet-50 text-violet-700 hover:bg-violet-100 hover:border-violet-300 transition cursor-pointer"
                        >
                          <PrinterIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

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

      {/* Receipt Inspection & Reprint Drawer */}
      <SaleDetailDrawer
        sale={selectedSale}
        activeView={drawerTab}
        onChangeView={setDrawerTab}
        currency={selectedSale?.currency || currency}
        canRefund={canRefund}
        onReportDispute={(sale, reason) => {
          try {
            addException({
              type: 'Disputed Sale',
              severity: 'Medium',
              branchId: sale.branchId,
              branchName: sale.branchName,
              referenceId: sale.id,
              summary: `Customer dispute (${customer.name}): ${sale.id}`,
              details: reason,
              reportedBy: user?.fullName || 'Staff',
            })
            setSelectedSaleId(null)
            setNotice({ variant: 'info', text: 'Dispute recorded in Audit → Exceptions.' })
          } catch (err) {
            setNotice({
              variant: 'danger',
              text: err instanceof Error ? err.message : 'Unable to record dispute.',
            })
          }
        }}
        onClose={() => setSelectedSaleId(null)}
        onReprint={handlePrintReceipt}
        onOpenRefund={(sale) => setRefundTargetId(sale.id)}
        onApproveReview={(sale) => {
          try {
            approveReview(sale.id, 'Verified and confirmed by manager.')
            setNotice({ variant: 'success', text: `Receipt ${sale.id} verified and confirmed.` })
          } catch (err) {
            setNotice({
              variant: 'danger',
              text: err instanceof Error ? err.message : 'Could not verify this receipt.',
            })
          }
        }}
      />

      {/* Refund Modal */}
      {refundTargetSale && (
        <RefundModal
          sale={refundTargetSale}
          currency={refundTargetSale.currency || currency}
          onClose={() => setRefundTargetId(null)}
          onConfirmRefund={handleConfirmRefund}
        />
      )}
    </div>
  )
}

export default CustomerDetailPage
