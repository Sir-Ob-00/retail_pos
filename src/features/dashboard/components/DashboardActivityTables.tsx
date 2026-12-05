import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { EyeIcon, PlusIcon } from '../../../shared/ui/icons'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { useDemoReport, type DemoReportResult } from '../../demo/context/useDemoReport'
import { inRange, safeBusinessDate } from '../../demo/lib/reporting'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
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

export function DashboardActivityTables({
  currency,
  selectedBranchId,
  datePreset = 'today',
  customStartDate,
  customEndDate,
  report: providedReport,
}: DashboardActivityTablesProps) {
  const { customers } = useWorkspaceData()
  const fallbackReport = useDemoReport(
    selectedBranchId,
    datePreset,
    customStartDate,
    customEndDate,
  )
  const report = providedReport ?? fallbackReport

  const [activeTab, setActiveTab] = useState<LedgerTab>('sales')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 6

  const money = (value: number) => `${currency} ${formatMoney(value)}`

  const salesRows = report.sales

  const lowStockRows = useMemo(
    () =>
      report.state.balances.filter(
        (b) =>
          b.initialized &&
          b.onHand <= b.reorder &&
          (selectedBranchId === 'all' || selectedBranchId === b.branchId),
      ),
    [report.state.balances, selectedBranchId],
  )

  const movementRows = useMemo(
    () =>
      report.state.movements.filter((m) => {
        if (selectedBranchId !== 'all' && selectedBranchId !== m.branchId) return false
        const day = safeBusinessDate(m.time, report.timezone)
        return day ? inRange(day, report.range) : false
      }),
    [report.state.movements, report.timezone, report.range, selectedBranchId],
  )

  const shiftRows = useMemo(
    () =>
      report.state.shifts.filter((s) => {
        if (selectedBranchId !== 'all' && selectedBranchId !== s.branchId) return false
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

  const tabs: {
    id: LedgerTab
    label: string
    count: number
    warn?: boolean
    viewAllHref: string
    viewAllLabel: string
    itemLabel: string
  }[] = [
    {
      id: 'sales',
      label: 'Recent Sales',
      count: salesRows.length,
      viewAllHref: '/sales',
      viewAllLabel: 'View all sales',
      itemLabel: 'sales',
    },
    {
      id: 'low_stock',
      label: 'Low Stock',
      count: lowStockRows.length,
      warn: lowStockRows.length > 0,
      viewAllHref: '/inventory',
      viewAllLabel: 'Manage stock',
      itemLabel: 'items',
    },
    {
      id: 'movements',
      label: 'Stock Movements',
      count: movementRows.length,
      viewAllHref: '/inventory',
      viewAllLabel: 'View stock ledger',
      itemLabel: 'movements',
    },
    {
      id: 'shifts',
      label: 'Cash Shifts',
      count: shiftRows.length,
      viewAllHref: '/reports',
      viewAllLabel: 'View shift reports',
      itemLabel: 'shifts',
    },
    {
      id: 'customers',
      label: 'Customers',
      count: customerRows.length,
      viewAllHref: '/customers',
      viewAllLabel: 'View all customers',
      itemLabel: 'customers',
    },
  ]

  const currentTabMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0]
  const totalForActive = currentTabMeta.count
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(totalForActive / pageSize)))

  const handleSelectTab = (tab: LedgerTab) => {
    setActiveTab(tab)
    setCurrentPage(1)
  }

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Tab Header Bar */}
      <div className="px-4 sm:px-5 pt-3 border-b border-divider flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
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

      {/* Active Tab Content */}
      <div className="overflow-x-auto">
        {activeTab === 'sales' &&
          (salesRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No sales recorded for the selected period.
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
                {salesRows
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
          (lowStockRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              All products are above reorder levels.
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
                {lowStockRows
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
          (movementRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No stock movements for the selected period.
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
                {movementRows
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
          (shiftRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No cash shifts for the selected period.
            </p>
          ) : (
            <table className="w-full min-w-[580px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 sm:px-5 py-2.5">Shift &amp; Till</th>
                  <th className="px-3 py-2.5">Cashier &amp; Shop</th>
                  <th className="px-3 py-2.5 text-right">Expected Cash</th>
                  <th className="px-3 py-2.5 text-right">Counted Cash</th>
                  <th className="px-4 sm:px-5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {shiftRows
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
                        <div className="font-mono text-[11px] text-ink-muted">{s.tillCode}</div>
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
          (customerRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No customers saved yet.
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
                {customerRows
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
          onPageChange={setCurrentPage}
          itemLabel={currentTabMeta.itemLabel}
        />
      )}
    </section>
  )
}

export default DashboardActivityTables
