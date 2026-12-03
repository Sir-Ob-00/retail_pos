import { useState } from 'react'
import { Link } from 'react-router'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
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

export function DashboardActivityTables({
  currency,
  selectedBranchId,
  datePreset = 'today',
  customStartDate,
  customEndDate,
}: DashboardActivityTablesProps) {
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)

  const [salesPage, setSalesPage] = useState(1)
  const [stockPage, setStockPage] = useState(1)
  const [shiftsPage, setShiftsPage] = useState(1)
  const [lowStockPage, setLowStockPage] = useState(1)
  const pageSize = 5

  const branchMatches = (id: string) => selectedBranchId === 'all' || selectedBranchId === id
  const money = (value: number) => `${currency} ${formatMoney(value)}`

  const salesRows = report.sales
  const movementRows = report.state.movements.filter(
    (m) =>
      branchMatches(m.branchId) &&
      inRange(businessDate(new Date(m.time), report.timezone), report.range),
  )
  const shiftRows = report.state.shifts.filter(
    (s) =>
      branchMatches(s.branchId) &&
      inRange(businessDate(new Date(s.openedAt), report.timezone), report.range),
  )
  const lowStockRows = report.state.balances.filter(
    (b) => b.initialized && b.onHand <= b.reorder && branchMatches(b.branchId),
  )

  const safeSalesPage = Math.min(salesPage, Math.max(1, Math.ceil(salesRows.length / pageSize)))
  const safeStockPage = Math.min(stockPage, Math.max(1, Math.ceil(movementRows.length / pageSize)))
  const safeShiftsPage = Math.min(shiftsPage, Math.max(1, Math.ceil(shiftRows.length / pageSize)))
  const safeLowPage = Math.min(lowStockPage, Math.max(1, Math.ceil(lowStockRows.length / pageSize)))

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* 1. Sales Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">Sales</h2>
              <span className="text-xs text-ink-muted tabular-nums">{salesRows.length}</span>
            </div>
            <Link to="/sales" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>

          <div className="overflow-x-auto">
            {salesRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                No sales for the selected period.
              </p>
            ) : (
              <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Receipt</th>
                    <th className="px-3 py-2.5">Shop / Cashier</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {salesRows
                    .slice((safeSalesPage - 1) * pageSize, safeSalesPage * pageSize)
                    .map((s) => (
                      <tr key={s.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <Link
                            to="/sales"
                            className="font-mono text-xs font-semibold text-ink hover:text-primary hover:underline"
                          >
                            {s.id}
                          </Link>
                          <div className="text-[11px] text-ink-muted">{s.tender}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-ink font-medium truncate max-w-[160px]">
                            {s.branchName}
                          </div>
                          <div className="text-[11px] text-ink-muted">{s.cashierName}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                          {money(s.totalAmount)}
                          {s.refundedAmount > 0 && (
                            <span className="block text-[11px] font-normal text-rose-700">
                              -{money(s.refundedAmount)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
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
            )}
          </div>
        </div>

        {salesRows.length > pageSize && (
          <TablePagination
            currentPage={safeSalesPage}
            totalItems={salesRows.length}
            pageSize={pageSize}
            onPageChange={setSalesPage}
            itemLabel="sales"
          />
        )}
      </section>

      {/* 2. Stock Movements Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">Stock</h2>
              <span className="text-xs text-ink-muted tabular-nums">{movementRows.length}</span>
            </div>
            <Link to="/inventory" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>

          <div className="overflow-x-auto">
            {movementRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                No stock movements for the selected period.
              </p>
            ) : (
              <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5 text-right">Change</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {movementRows
                    .slice((safeStockPage - 1) * pageSize, safeStockPage * pageSize)
                    .map((m) => (
                      <tr key={m.ref} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-ink truncate max-w-[190px]">
                            {m.productName}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate max-w-[190px]">
                            <span className="font-mono">{m.ref}</span> · {m.branchName}
                          </div>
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
                        <td className="px-4 py-2.5 text-right font-medium text-ink tabular-nums">
                          {m.balanceAfter}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {movementRows.length > pageSize && (
          <TablePagination
            currentPage={safeStockPage}
            totalItems={movementRows.length}
            pageSize={pageSize}
            onPageChange={setStockPage}
            itemLabel="movements"
          />
        )}
      </section>

      {/* 3. Cash Shifts Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                Cash Shifts
              </h2>
              <span className="text-xs text-ink-muted tabular-nums">{shiftRows.length}</span>
            </div>
            <Link to="/reports" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>

          <div className="overflow-x-auto">
            {shiftRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                No cash shifts for the selected period.
              </p>
            ) : (
              <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Shift / Cashier</th>
                    <th className="px-3 py-2.5 text-right">Expected</th>
                    <th className="px-3 py-2.5 text-right">Counted</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {shiftRows
                    .slice((safeShiftsPage - 1) * pageSize, safeShiftsPage * pageSize)
                    .map((s) => (
                      <tr key={s.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <Link
                            to="/reports"
                            className="font-mono text-xs font-semibold text-ink hover:text-primary hover:underline"
                          >
                            {s.id}
                          </Link>
                          <div className="text-[11px] text-ink-muted truncate max-w-[180px]">
                            {s.cashierName} · {s.branchName}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-ink tabular-nums whitespace-nowrap">
                          {money(expectedCash(s))}
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-muted tabular-nums whitespace-nowrap">
                          {s.countedCash === undefined ? '—' : money(s.countedCash)}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              s.closedAt
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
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
            )}
          </div>
        </div>

        {shiftRows.length > pageSize && (
          <TablePagination
            currentPage={safeShiftsPage}
            totalItems={shiftRows.length}
            pageSize={pageSize}
            onPageChange={setShiftsPage}
            itemLabel="shifts"
          />
        )}
      </section>

      {/* 4. Low Stock Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden flex flex-col justify-between min-w-0">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">Low Stock</h2>
              <span
                className={`text-xs tabular-nums ${
                  lowStockRows.length > 0 ? 'font-semibold text-amber-700' : 'text-ink-muted'
                }`}
              >
                {lowStockRows.length}
              </span>
            </div>
            <Link to="/inventory" className="text-xs font-medium text-primary hover:underline">
              Manage
            </Link>
          </div>

          <div className="overflow-x-auto">
            {lowStockRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                All products are above reorder levels.
              </p>
            ) : (
              <table className="w-full min-w-[440px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">On Hand</th>
                    <th className="px-3 py-2.5 text-right">Reorder</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {lowStockRows
                    .slice((safeLowPage - 1) * pageSize, safeLowPage * pageSize)
                    .map((item) => (
                      <tr key={item.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ThumbnailImage
                              src={item.image}
                              alt={item.productName}
                              className="h-8 w-8 rounded-md shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-ink truncate max-w-[175px]">
                                {item.productName}
                              </div>
                              <div className="text-[11px] text-ink-muted truncate max-w-[175px]">
                                {item.branchName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <span className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 tabular-nums">
                            {item.onHand} left
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-muted tabular-nums">
                          {item.reorder}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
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
        </div>

        {lowStockRows.length > pageSize && (
          <TablePagination
            currentPage={safeLowPage}
            totalItems={lowStockRows.length}
            pageSize={pageSize}
            onPageChange={setLowStockPage}
            itemLabel="items"
          />
        )}
      </section>
    </div>
  )
}

export default DashboardActivityTables
