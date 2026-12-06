import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { EyeIcon, PlusIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { useDemoReport, type DemoReportResult } from '../../demo/context/useDemoReport'
import { inRange, safeBusinessDate } from '../../demo/lib/reporting'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
import { matchesCanonicalBranch } from '../lib/dashboardHelpers'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardActivityTablesProps {
  currency: string
  selectedBranchId: string
  datePreset?: DatePreset
  customStartDate?: string
  customEndDate?: string
  report?: DemoReportResult
}

type LedgerTab = 'sales' | 'low_stock' | 'movements' | 'shifts' | 'customers'

function DashboardActivityContent({
  currency,
  selectedBranchId,
  report,
}: {
  currency: string
  selectedBranchId: string
  report: DemoReportResult
}) {
  const { customers = [] } = useWorkspaceData()
  const [activeTab, setActiveTab] = useState<LedgerTab>('sales')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)

  const money = (value: number) => `${currency} ${formatMoney(value)}`
  const query = searchQuery.trim().toLowerCase()

  const salesRows = report.sales

  const lowStockRows = useMemo(
    () =>
      report.state.balances.filter(
        (b) =>
          b.initialized &&
          b.onHand <= b.reorder &&
          matchesCanonicalBranch(b.branchId, selectedBranchId),
      ),
    [report.state.balances, selectedBranchId],
  )

  const movementRows = useMemo(
    () =>
      report.state.movements.filter((m) => {
        if (!matchesCanonicalBranch(m.branchId, selectedBranchId)) return false
        const day = safeBusinessDate(m.time, report.timezone)
        return day ? inRange(day, report.range) : false
      }),
    [report.state.movements, report.timezone, report.range, selectedBranchId],
  )

  const shiftRows = useMemo(
    () =>
      report.state.shifts.filter((s) => {
        if (!matchesCanonicalBranch(s.branchId, selectedBranchId)) return false
        const day = safeBusinessDate(s.openedAt, report.timezone)
        return day ? inRange(day, report.range) : false
      }),
    [report.state.shifts, report.timezone, report.range, selectedBranchId],
  )

  const customerRows = useMemo(() => {
    return customers
      .map((customer) => {
        const cleanPhone = customer.phone?.replace(/\s+/g, '')
        const matchingSales = report.sales.filter((s) => {
          if (s.customerName && s.customerName.toLowerCase() === customer.name.toLowerCase()) {
            return true
          }
          if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
            return true
          }
          return false
        })
        const spend = matchingSales.reduce(
          (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
          0,
        )
        const items = matchingSales.reduce(
          (sum, s) =>
            sum + s.lines.reduce((ls, l) => ls + Math.max(0, l.quantity - l.refundedQty), 0),
          0,
        )
        const lastSale = matchingSales[0]
        return {
          ...customer,
          orders: matchingSales.length,
          items,
          spend,
          lastPurchase: lastSale ? `${lastSale.dateLabel}, ${lastSale.time}` : '—',
        }
      })
      .sort((a, b) => b.spend - a.spend)
  }, [customers, report.sales])

  const filteredSales = useMemo(() => {
    if (!query) return salesRows
    return salesRows.filter((s) =>
      [s.id, s.branchName, s.cashierName, s.customerName || 'Walk-in', s.tender, s.status]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [salesRows, query])

  const filteredLowStock = useMemo(() => {
    if (!query) return lowStockRows
    return lowStockRows.filter((item) =>
      [item.productName, item.sku, item.branchName].join(' ').toLowerCase().includes(query),
    )
  }, [lowStockRows, query])

  const filteredMovements = useMemo(() => {
    if (!query) return movementRows
    return movementRows.filter((m) =>
      [m.productName, m.ref, m.branchName, m.actor, m.type].join(' ').toLowerCase().includes(query),
    )
  }, [movementRows, query])

  const filteredShifts = useMemo(() => {
    if (!query) return shiftRows
    return shiftRows.filter((s) =>
      [s.id, s.cashierName, s.branchName, s.closedAt ? 'Closed' : 'Open']
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [shiftRows, query])

  const filteredCustomers = useMemo(() => {
    if (!query) return customerRows
    return customerRows.filter((c) =>
      [c.name, c.company || '', c.phone || '', c.email || ''].join(' ').toLowerCase().includes(query),
    )
  }, [customerRows, query])

  const tabs: {
    id: LedgerTab
    label: string
    count: number
    filteredCount: number
    warn?: boolean
    viewAllHref: string
    viewAllLabel: string
    itemLabel: string
    placeholder: string
  }[] = [
    {
      id: 'sales',
      label: 'Recent Sales',
      count: salesRows.length,
      filteredCount: filteredSales.length,
      viewAllHref: '/sales',
      viewAllLabel: 'View all sales',
      itemLabel: 'sales',
      placeholder: 'Search receipt, customer, cashier...',
    },
    {
      id: 'low_stock',
      label: 'Low Stock',
      count: lowStockRows.length,
      filteredCount: filteredLowStock.length,
      warn: lowStockRows.length > 0,
      viewAllHref: '/inventory',
      viewAllLabel: 'Manage stock',
      itemLabel: 'items',
      placeholder: 'Search product, SKU, shop...',
    },
    {
      id: 'movements',
      label: 'Stock Movements',
      count: movementRows.length,
      filteredCount: filteredMovements.length,
      viewAllHref: '/inventory',
      viewAllLabel: 'View stock ledger',
      itemLabel: 'movements',
      placeholder: 'Search product, reference, actor...',
    },
    {
      id: 'shifts',
      label: 'Cash Shifts',
      count: shiftRows.length,
      filteredCount: filteredShifts.length,
      viewAllHref: '/reports',
      viewAllLabel: 'View shift reports',
      itemLabel: 'shifts',
      placeholder: 'Search shift ID, cashier, shop...',
    },
    {
      id: 'customers',
      label: 'Customers',
      count: customerRows.length,
      filteredCount: filteredCustomers.length,
      viewAllHref: '/customers',
      viewAllLabel: 'View all customers',
      itemLabel: 'customers',
      placeholder: 'Search customer name, company, phone...',
    },
  ]

  const currentTabMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0]
  const totalForActive = currentTabMeta.filteredCount
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(totalForActive / pageSize)))

  const handleSelectTab = (tab: LedgerTab) => {
    setActiveTab(tab)
    setSearchQuery('')
    setCurrentPage(1)
  }

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Tab Header Bar */}
      <div className="px-4 sm:px-5 pt-3 border-b border-divider flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Dashboard activity tables"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 pb-3 pt-1 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    tab.warn
                      ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                      : isActive
                        ? 'bg-selected/80 text-primary'
                        : 'bg-app border border-divider text-ink-muted'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        <Link
          to={currentTabMeta.viewAllHref}
          className="mb-2 text-xs font-semibold text-primary hover:underline whitespace-nowrap"
        >
          {currentTabMeta.viewAllLabel} &rarr;
        </Link>
      </div>

      {/* Inline Search Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/70 px-4 sm:px-5 py-2.5 bg-app/25">
        <div className="relative w-full sm:w-64">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setCurrentPage(1)
            }}
            placeholder={currentTabMeta.placeholder}
            aria-label={currentTabMeta.placeholder}
            className="h-8 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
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

        <span className="text-xs text-ink-muted tabular-nums">
          {totalForActive} {currentTabMeta.itemLabel}
        </span>
      </div>

      {/* Active Tab Content */}
      <div role="tabpanel" className="overflow-x-auto">
        {activeTab === 'sales' &&
          (filteredSales.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              {salesRows.length === 0
                ? 'No sales recorded for the selected period.'
                : 'No sales match your search.'}
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Receipt</th>
                  <th className="px-3 py-2.5">Shop &amp; Cashier</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Payment</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filteredSales
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 sm:px-5 py-2.5">
                        <Link
                          to={`/sales?receipt=${encodeURIComponent(s.id)}`}
                          className="font-mono text-xs font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {s.id}
                        </Link>
                        <div className="text-[11px] text-ink-muted">
                          {s.dateLabel}, {s.time}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-ink font-medium truncate max-w-[180px]">
                          {s.branchName}
                        </div>
                        <div className="text-[11px] text-ink-muted">{s.cashierName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted">
                        {s.customerName || 'Walk-in'}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink font-medium whitespace-nowrap">
                        {s.tender}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {money(s.totalAmount)}
                        {s.refundedAmount > 0 && (
                          <span className="block text-[11px] font-normal text-rose-700">
                            -{money(s.refundedAmount)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 sm:px-5 py-2.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            s.status === 'Confirmed'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : s.status === 'Refunded'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                                : s.status === 'Partially Refunded'
                                  ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                  : s.status === 'Pending Sync'
                                    ? 'bg-sky-50 text-sky-800 border border-sky-200/80'
                                    : 'bg-orange-50 text-orange-900 border border-orange-200/80'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}

        {activeTab === 'low_stock' &&
          (filteredLowStock.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              {lowStockRows.length === 0
                ? 'All products are above reorder levels.'
                : 'No low-stock items match your search.'}
            </p>
          ) : (
            <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Shop</th>
                  <th className="px-3 py-2.5 text-right">On Hand</th>
                  <th className="px-3 py-2.5 text-right">Reorder Level</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filteredLowStock
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((item) => (
                    <tr key={item.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 sm:px-5 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ThumbnailImage
                            src={item.image}
                            alt={item.productName}
                            className="h-8 w-8 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-ink truncate max-w-[220px]">
                              {item.productName}
                            </div>
                            <div className="font-mono text-[11px] text-ink-muted">{item.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted">{item.branchName}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 tabular-nums">
                          {item.onHand} left
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink-muted tabular-nums">
                        {item.reorder}
                      </td>
                      <td className="px-4 sm:px-5 py-2.5 text-right whitespace-nowrap">
                        <Link
                          to={`/inventory/receive?item=${item.id}`}
                          title={`Restock ${item.productName}`}
                          aria-label={`Restock ${item.productName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition"
                        >
                          <PlusIcon className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}

        {activeTab === 'movements' &&
          (filteredMovements.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              {movementRows.length === 0
                ? 'No stock movements for the selected period.'
                : 'No stock movements match your search.'}
            </p>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Shop &amp; Actor</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-right">Change</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filteredMovements
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((m) => (
                    <tr key={m.ref} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 sm:px-5 py-2.5">
                        <div className="font-medium text-ink truncate max-w-[220px]">
                          {m.productName}
                        </div>
                        <div className="font-mono text-[11px] text-ink-muted">{m.ref}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-xs text-ink">{m.branchName}</div>
                        <div className="text-[11px] text-ink-muted">{m.actor}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            m.qtyChange > 0
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : m.type === 'Damaged'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                                : 'bg-app text-ink border border-divider'
                          }`}
                        >
                          {m.type}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                          m.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                      </td>
                      <td className="px-4 sm:px-5 py-2.5 text-right font-medium text-ink tabular-nums">
                        {m.balanceAfter}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}

        {activeTab === 'shifts' &&
          (filteredShifts.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              {shiftRows.length === 0
                ? 'No cash shifts for the selected period.'
                : 'No cash shifts match your search.'}
            </p>
          ) : (
            <table className="w-full min-w-[580px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Shift ID</th>
                  <th className="px-3 py-2.5">Cashier &amp; Shop</th>
                  <th className="px-3 py-2.5 text-right">Expected Cash</th>
                  <th className="px-3 py-2.5 text-right">Counted Cash</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filteredShifts
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 sm:px-5 py-2.5">
                        <Link
                          to="/reports"
                          className="font-mono text-xs font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {s.id}
                        </Link>
                        <div className="text-[11px] text-ink-muted">
                          {s.saleCount} {s.saleCount === 1 ? 'sale' : 'sales'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-ink font-medium">{s.cashierName}</div>
                        <div className="text-[11px] text-ink-muted">{s.branchName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-ink tabular-nums whitespace-nowrap">
                        {money(expectedCash(s))}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink-muted tabular-nums whitespace-nowrap">
                        {s.countedCash === undefined ? '—' : money(s.countedCash)}
                      </td>
                      <td className="px-4 sm:px-5 py-2.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            s.closedAt
                              ? 'bg-app text-ink-muted border border-divider'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          }`}
                        >
                          {s.closedAt ? 'Closed' : 'Open'}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}

        {activeTab === 'customers' &&
          (filteredCustomers.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              {customerRows.length === 0
                ? 'No customers saved yet.'
                : 'No customers match your search.'}
            </p>
          ) : (
            <table className="w-full min-w-[660px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-center">Orders</th>
                  <th className="px-3 py-2.5 text-center">Items</th>
                  <th className="px-3 py-2.5 text-right">Total Spent</th>
                  <th className="px-3 py-2.5">Last Purchase</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filteredCustomers
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-app/40 transition-colors">
                      <td className="px-4 sm:px-5 py-2.5">
                        <Link
                          to={`/customers/${c.id}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {c.name}
                        </Link>
                        <div className="text-[11px] text-ink-muted">
                          {c.company || c.phone || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            c.company
                              ? 'bg-selected/60 text-primary border border-primary/20'
                              : 'bg-app text-ink-muted border border-divider'
                          }`}
                        >
                          {c.company ? 'Business' : 'Individual'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-ink tabular-nums">
                        {c.orders}
                      </td>
                      <td className="px-3 py-2.5 text-center text-ink-muted tabular-nums">
                        {c.items}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {money(c.spend)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted whitespace-nowrap">
                        {c.lastPurchase}
                      </td>
                      <td className="px-4 sm:px-5 py-2.5 text-right whitespace-nowrap">
                        <Link
                          to={`/customers/${c.id}`}
                          title={`View ${c.name}`}
                          aria-label={`View profile for ${c.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                        >
                          <EyeIcon className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}
      </div>

      {totalForActive > pageSize && (
        <TablePagination
          currentPage={safePage}
          totalItems={totalForActive}
          pageSize={pageSize}
          pageSizeOptions={[6, 12, 24]}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setCurrentPage(1)
          }}
          itemLabel={currentTabMeta.itemLabel}
        />
      )}
    </section>
  )
}

function DashboardActivityAuto(props: DashboardActivityTablesProps) {
  const report = useDemoReport(
    props.selectedBranchId,
    props.datePreset ?? '7days',
    props.customStartDate,
    props.customEndDate,
  )
  return (
    <DashboardActivityContent
      currency={props.currency}
      selectedBranchId={props.selectedBranchId}
      report={report}
    />
  )
}

export function DashboardActivityTables(props: DashboardActivityTablesProps) {
  if (props.report) {
    return (
      <DashboardActivityContent
        currency={props.currency}
        selectedBranchId={props.selectedBranchId}
        report={props.report}
      />
    )
  }
  return <DashboardActivityAuto {...props} />
}

export default DashboardActivityTables
