import { useState } from 'react'
import { Link } from 'react-router'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { SearchIcon } from '../../../shared/ui/icons'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { businessDate, inRange } from '../../demo/lib/reporting'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardActivityTablesProps {
  currency: string
  selectedBranchId: string
  datePreset?: DatePreset
  customStartDate?: string
  customEndDate?: string
}

type TabType = 'sales' | 'inventory' | 'shifts' | 'lowStock'

export function DashboardActivityTables({
  currency,
  selectedBranchId,
  datePreset = 'today',
  customStartDate,
  customEndDate,
}: DashboardActivityTablesProps) {
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const [activeTab, setActiveTab] = useState<TabType>('sales')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  const branchMatches = (id: string) => selectedBranchId === 'all' || selectedBranchId === id
  const money = (value: number) => `${currency} ${formatMoney(value)}`
  const q = searchQuery.trim().toLowerCase()

  const salesRows = report.sales.filter((s) =>
    !q
      ? true
      : [s.id, s.branchName, s.cashierName, s.tender, s.status]
          .join(' ')
          .toLowerCase()
          .includes(q),
  )

  const movementRows = report.state.movements
    .filter(
      (m) =>
        branchMatches(m.branchId) &&
        inRange(businessDate(new Date(m.time), report.timezone), report.range),
    )
    .filter((m) =>
      !q
        ? true
        : [m.ref, m.productName, m.branchName, m.type].join(' ').toLowerCase().includes(q),
    )

  const shiftRows = report.state.shifts
    .filter(
      (s) =>
        branchMatches(s.branchId) &&
        inRange(businessDate(new Date(s.openedAt), report.timezone), report.range),
    )
    .filter((s) =>
      !q ? true : [s.id, s.cashierName, s.branchName].join(' ').toLowerCase().includes(q),
    )

  const lowStockRows = report.state.balances
    .filter((b) => b.initialized && b.onHand <= b.reorder && branchMatches(b.branchId))
    .filter((b) =>
      !q ? true : [b.productName, b.sku, b.branchName].join(' ').toLowerCase().includes(q),
    )

  const totalCount =
    activeTab === 'sales'
      ? salesRows.length
      : activeTab === 'inventory'
        ? movementRows.length
        : activeTab === 'shifts'
          ? shiftRows.length
          : lowStockRows.length

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(totalCount / pageSize)))
  const start = (safePage - 1) * pageSize

  const tabs: { key: TabType; label: string; count: number; alert?: boolean }[] = [
    { key: 'sales', label: 'Sales', count: report.sales.length },
    { key: 'inventory', label: 'Stock Movements', count: movementRows.length },
    { key: 'shifts', label: 'Cash Shifts', count: shiftRows.length },
    { key: 'lowStock', label: 'Low Stock', count: lowStockRows.length, alert: lowStockRows.length > 0 },
  ]

  const viewAllHref: Record<TabType, string> = {
    sales: '/sales',
    inventory: '/inventory',
    shifts: '/reports',
    lowStock: '/inventory',
  }

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Clean Underline Tab Bar + Search */}
      <div className="flex flex-col gap-3 border-b border-divider px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key)
                  setCurrentPage(1)
                }}
                className={`relative flex items-center gap-1.5 pb-3 pt-1 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                  active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    tab.alert ? 'font-semibold text-amber-700' : 'text-ink-muted'
                  }`}
                >
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2.5 pb-2.5 sm:pb-2">
          <div className="relative flex-1 sm:w-52">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              aria-label="Search activity"
              placeholder="Filter..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
          <Link
            to={viewAllHref[activeTab]}
            className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
          >
            View all
          </Link>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        {activeTab === 'sales' && (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5">Receipt</th>
                <th className="px-4 py-2.5">Shop</th>
                <th className="px-4 py-2.5">Cashier</th>
                <th className="px-4 py-2.5">Tender</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {salesRows.slice(start, start + pageSize).map((s) => (
                <tr key={s.id} className="hover:bg-app/40 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    <Link to="/sales" className="text-ink hover:text-primary hover:underline">
                      {s.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink">{s.branchName}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.cashierName}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.tender}</td>
                  <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">
                    {money(s.totalAmount)}
                    {s.refundedAmount > 0 && (
                      <span className="block text-[11px] font-normal text-rose-700">
                        -{money(s.refundedAmount)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.status === 'Confirmed'
                            ? 'bg-emerald-600'
                            : s.status === 'Refunded' || s.status === 'Partially Refunded'
                              ? 'bg-rose-600'
                              : 'bg-amber-500'
                        }`}
                      />
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'inventory' && (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Shop</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Change</th>
                <th className="px-4 py-2.5 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {movementRows.slice(start, start + pageSize).map((m) => (
                <tr key={m.ref} className="hover:bg-app/40 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">{m.ref}</td>
                  <td className="px-4 py-3 font-medium text-ink">{m.productName}</td>
                  <td className="px-4 py-3 text-ink-muted">{m.branchName}</td>
                  <td className="px-4 py-3 text-xs text-ink-muted">{m.type}</td>
                  <td
                    className={`px-4 py-3 text-right font-semibold tabular-nums ${
                      m.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                  </td>
                  <td className="px-4 py-3 text-right text-ink tabular-nums">{m.balanceAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'shifts' && (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5">Shift</th>
                <th className="px-4 py-2.5">Cashier</th>
                <th className="px-4 py-2.5">Shop</th>
                <th className="px-4 py-2.5 text-right">Expected Cash</th>
                <th className="px-4 py-2.5 text-right">Counted</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {shiftRows.slice(start, start + pageSize).map((s) => (
                <tr key={s.id} className="hover:bg-app/40 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    <Link to="/reports" className="text-ink hover:text-primary hover:underline">
                      {s.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink">{s.cashierName}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.branchName}</td>
                  <td className="px-4 py-3 text-right text-ink tabular-nums">
                    {money(expectedCash(s))}
                  </td>
                  <td className="px-4 py-3 text-right text-ink-muted tabular-nums">
                    {s.countedCash === undefined ? '—' : money(s.countedCash)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.closedAt ? 'bg-ink-muted' : 'bg-emerald-600'
                        }`}
                      />
                      {s.closedAt ? 'Closed' : 'Open'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'lowStock' && (
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Shop</th>
                <th className="px-4 py-2.5 text-right">On Hand</th>
                <th className="px-4 py-2.5 text-right">Reorder At</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {lowStockRows.slice(start, start + pageSize).map((item) => (
                <tr key={item.id} className="hover:bg-app/40 transition-colors">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <ThumbnailImage
                        src={item.image}
                        alt={item.productName}
                        className="h-8 w-8 rounded-md shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-ink truncate">{item.productName}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{item.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-ink-muted">{item.branchName}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                    {item.onHand}
                  </td>
                  <td className="px-4 py-2.5 text-right text-ink-muted tabular-nums">
                    {item.reorder}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      to={`/inventory/receive?item=${item.id}`}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Restock
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalCount === 0 && (
        <p className="px-4 py-8 text-center text-sm text-ink-muted">
          No records for the selected filters.
        </p>
      )}

      {totalCount > 0 && (
        <TablePagination
          currentPage={safePage}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setCurrentPage(1)
          }}
          itemLabel="records"
        />
      )}
    </section>
  )
}

export default DashboardActivityTables
