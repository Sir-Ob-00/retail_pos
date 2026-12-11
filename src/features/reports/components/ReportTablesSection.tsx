import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  BarChart3Icon,
  EyeIcon,
  ReceiptIcon,
  ShoppingCartIcon,
} from '../../../shared/ui/icons'
import { ShiftSummary } from '../../sales/components/CashierShiftPanel'
import { formatMoney } from '../../sales/data/mockSales'
import type { CashierShift } from '../../sales/types'
import { getInitials } from '../lib/reportHelpers'

export type ReportTab = 'shifts' | 'sales' | 'categories'

export interface ReportShiftRow {
  id: string
  branchId: string
  branchName: string
  till: string
  cashier: string
  float: number
  cashSales: number
  cashRefunds: number
  expected: number
  counted: number | null
  variance: number | null
  state: 'Open' | 'Balanced' | 'Variance'
  rawShift?: CashierShift
}

export interface ReportDailyRow {
  date: string
  branchId: string
  branch: string
  gross: number
  discount: number
  tax: number
  refunds: number
  net: number
}

export interface ReportCategoryRow {
  category: string
  units: number
  revenue: number
  share: number
}

interface ReportTablesSectionProps {
  activeTab: ReportTab
  onTabChange: (tab: ReportTab) => void
  currency: string
  timezone?: string
  shifts: ReportShiftRow[]
  dailyRows: ReportDailyRow[]
  categoryRows: ReportCategoryRow[]
  currentPage: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

export function ReportTablesSection({
  activeTab,
  onTabChange,
  currency,
  timezone,
  shifts,
  dailyRows,
  categoryRows,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: ReportTablesSectionProps) {
  const [expandedShiftId, setExpandedShiftId] = useState<string | null>(null)

  const activeTotal =
    activeTab === 'shifts'
      ? shifts.length
      : activeTab === 'sales'
        ? dailyRows.length
        : categoryRows.length

  const totalPages = Math.max(1, Math.ceil(activeTotal / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedShifts = shifts.slice(start, start + pageSize)
  const paginatedDaily = dailyRows.slice(start, start + pageSize)
  const paginatedCategories = categoryRows.slice(start, start + pageSize)

  const toggleShiftDetails = (id: string) => {
    setExpandedShiftId((prev) => (prev === id ? null : id))
  }

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Unified Full-Bleed Header Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between bg-gray-200/80 border-b border-divider px-4 sm:px-5 py-3">
        <div
          className="inline-flex rounded-lg border border-divider bg-surface/80 p-0.5 self-start overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Report breakdown views"
        >
          {(
            [
              ['shifts', 'Cash Shifts', shifts.length],
              ['sales', 'Sales Summary', dailyRows.length],
              ['categories', 'Category Mix', categoryRows.length],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => onTabChange(key)}
              className={`inline-flex h-7.5 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === key
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>{label}</span>
              <span
                className={`tabular-nums text-[11px] ${
                  activeTab === key ? 'opacity-90' : 'opacity-75'
                }`}
              >
                ({count})
              </span>
            </button>
          ))}
        </div>

        <span className="text-[11px] text-ink-muted">
          Net sales = gross &minus; discounts &minus; refunds
        </span>
      </div>

      {/* TAB 1: Cash Shifts */}
      {activeTab === 'shifts' &&
        (shifts.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <ShoppingCartIcon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              No cashier shifts in this period
            </p>
            <p className="text-xs text-ink-muted">
              Open and close a cash shift from POS to track drawer counts and variance here.
            </p>
            <div className="pt-1">
              <Link
                to="/pos"
                className="inline-flex h-8.5 items-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
              >
                Open POS Checkout
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Shift Cards */}
            <div className="divide-y divide-divider/60 md:hidden">
              {paginatedShifts.map((shift) => {
                const isExpanded = expandedShiftId === shift.id
                return (
                  <div key={shift.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary font-heading text-xs font-bold">
                          {getInitials(shift.cashier)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-ink text-sm truncate">
                            {shift.cashier}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate">
                            <span className="font-mono">{shift.id}</span> · {shift.branchName} ·{' '}
                            {shift.till}
                          </div>
                        </div>
                      </div>

                      {shift.state === 'Open' ? (
                        <Link
                          to="/pos"
                          className="inline-flex rounded-full border border-sky-200/80 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 shrink-0"
                        >
                          Open
                        </Link>
                      ) : (
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                            shift.state === 'Balanced'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                          }`}
                        >
                          {shift.state === 'Balanced'
                            ? 'Balanced'
                            : `${shift.variance && shift.variance > 0 ? '+' : ''}${formatMoney(
                                shift.variance ?? 0,
                              )}`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-divider/60 tabular-nums">
                      <span className="text-ink-muted">
                        Expected:{' '}
                        <strong className="text-ink">
                          {currency} {formatMoney(shift.expected)}
                        </strong>
                      </span>
                      <span className="text-ink-muted">
                        Counted:{' '}
                        <strong className="text-ink">
                          {shift.counted !== null ? `${currency} ${formatMoney(shift.counted)}` : '—'}
                        </strong>
                      </span>
                      {shift.rawShift && (
                        <button
                          type="button"
                          onClick={() => toggleShiftDetails(shift.id)}
                          aria-expanded={isExpanded}
                          aria-label={`View summary for ${shift.id}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isExpanded && shift.rawShift && (
                      <div className="pt-2 border-t border-divider/60">
                        <ShiftSummary shift={shift.rawShift} timezone={timezone} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Desktop Shifts Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-5">Cashier &amp; Shift</th>
                    <th className="py-2.5 px-3 text-right">Float</th>
                    <th className="py-2.5 px-3 text-right">Expected</th>
                    <th className="py-2.5 px-3 text-right">Counted</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                    <th className="py-2.5 px-5 text-right">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedShifts.map((shift) => {
                    const isExpanded = expandedShiftId === shift.id
                    return (
                      <Fragment key={shift.id}>
                        <tr className="hover:bg-app/40 transition-colors">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary font-heading text-[11px] font-bold">
                                {getInitials(shift.cashier)}
                              </div>
                              <div>
                                <div className="font-semibold text-ink">{shift.cashier}</div>
                                <div className="text-[11px] text-ink-muted">
                                  <span className="font-mono">{shift.id}</span> · {shift.branchName}{' '}
                                  · {shift.till}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right text-ink-muted tabular-nums whitespace-nowrap">
                            {currency} {formatMoney(shift.float)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                            {currency} {formatMoney(shift.expected)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                            {shift.counted !== null
                              ? `${currency} ${formatMoney(shift.counted)}`
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {shift.state === 'Open' ? (
                              <Link
                                to="/pos"
                                className="inline-flex rounded-full border border-sky-200/80 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                              >
                                Open · Manage at POS
                              </Link>
                            ) : (
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                  shift.state === 'Balanced'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                                    : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                }`}
                              >
                                {shift.state === 'Balanced'
                                  ? 'Balanced'
                                  : `${shift.variance && shift.variance > 0 ? '+' : ''}${formatMoney(
                                      shift.variance ?? 0,
                                    )}`}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            {shift.rawShift && (
                              <button
                                type="button"
                                onClick={() => toggleShiftDetails(shift.id)}
                                aria-expanded={isExpanded}
                                title={isExpanded ? 'Hide shift summary' : 'View shift summary'}
                                aria-label={
                                  isExpanded
                                    ? `Hide summary for ${shift.id}`
                                    : `View summary for ${shift.id}`
                                }
                                className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border transition cursor-pointer ${
                                  isExpanded
                                    ? 'border-sky-400 bg-sky-100 text-sky-800'
                                    : 'border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100'
                                }`}
                              >
                                <EyeIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                        {isExpanded && shift.rawShift && (
                          <tr className="bg-app/30">
                            <td colSpan={6} className="px-5 py-4">
                              <ShiftSummary shift={shift.rawShift} timezone={timezone} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        ))}

      {/* TAB 2: Sales Summary */}
      {activeTab === 'sales' &&
        (dailyRows.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <ReceiptIcon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              No daily sales recorded in this period
            </p>
            <p className="text-xs text-ink-muted">
              Try expanding the date range or selecting All Shops.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Daily Cards */}
            <div className="divide-y divide-divider/60 md:hidden">
              {paginatedDaily.map((d, idx) => (
                <div key={`${d.date}-${d.branchId}-${idx}`} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-ink">{d.date}</p>
                      <p className="text-xs text-ink-muted">{d.branch}</p>
                    </div>
                    <p className="font-heading text-sm font-extrabold text-primary tabular-nums">
                      {currency} {formatMoney(d.net)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-divider/60 text-xs tabular-nums">
                    <span className="text-ink-muted">
                      Gross: <strong className="text-ink">{formatMoney(d.gross)}</strong>
                    </span>
                    <span className="text-ink-muted text-right">
                      Discount:{' '}
                      <strong className="text-ink">
                        {d.discount > 0 ? `-${formatMoney(d.discount)}` : '0.00'}
                      </strong>
                    </span>
                    <span className="text-ink-muted">
                      Tax: <strong className="text-ink">{formatMoney(d.tax)}</strong>
                    </span>
                    <span className="text-ink-muted text-right">
                      Refunds:{' '}
                      <strong className={d.refunds > 0 ? 'text-rose-700' : 'text-ink'}>
                        {d.refunds > 0 ? `-${formatMoney(d.refunds)}` : '0.00'}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Sales Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-5">Date</th>
                    <th className="py-2.5 px-3">Shop</th>
                    <th className="py-2.5 px-3 text-right">Gross</th>
                    <th className="py-2.5 px-3 text-right">Discount</th>
                    <th className="py-2.5 px-3 text-right">Tax</th>
                    <th className="py-2.5 px-3 text-right">Refunds</th>
                    <th className="py-2.5 px-5 text-right">Net ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedDaily.map((d, idx) => (
                    <tr
                      key={`${d.date}-${d.branchId}-${idx}`}
                      className="hover:bg-app/40 transition-colors"
                    >
                      <td className="py-3 px-5 font-medium text-ink whitespace-nowrap tabular-nums">
                        {d.date}
                      </td>
                      <td className="py-3 px-3 text-ink whitespace-nowrap">{d.branch}</td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        {formatMoney(d.gross)}
                      </td>
                      <td className="py-3 px-3 text-right text-ink-muted tabular-nums whitespace-nowrap">
                        {d.discount > 0 ? `-${formatMoney(d.discount)}` : '0.00'}
                      </td>
                      <td className="py-3 px-3 text-right text-ink-muted tabular-nums whitespace-nowrap">
                        {formatMoney(d.tax)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right tabular-nums whitespace-nowrap ${
                          d.refunds > 0 ? 'text-rose-700 font-medium' : 'text-ink-muted'
                        }`}
                      >
                        {d.refunds > 0 ? `-${formatMoney(d.refunds)}` : '0.00'}
                      </td>
                      <td className="py-3 px-5 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                        {formatMoney(d.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ))}

      {/* TAB 3: Category Mix */}
      {activeTab === 'categories' &&
        (categoryRows.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <BarChart3Icon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              No category sales in this period
            </p>
            <p className="text-xs text-ink-muted">
              Completed sales will break down by product category here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-divider/60">
            {paginatedCategories.map((cat) => (
              <div
                key={cat.category}
                className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-app/35 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-ink truncate">{cat.category}</span>
                    <span className="font-bold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(cat.revenue)}{' '}
                      <span className="text-xs font-medium text-ink-muted">({cat.share}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, cat.share))}%` }}
                    />
                  </div>
                </div>
                <span className="text-xs font-semibold text-ink-muted shrink-0 tabular-nums">
                  {cat.units} net unit{cat.units === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        ))}

      {activeTotal > pageSize && (
        <TablePagination
          currentPage={safePage}
          totalItems={activeTotal}
          pageSize={pageSize}
          pageSizeOptions={[8, 16, 24]}
          onPageChange={onPageChange}
          onPageSizeChange={(size) => {
            onPageSizeChange(size)
            onPageChange(1)
          }}
          itemLabel="rows"
        />
      )}
    </section>
  )
}
