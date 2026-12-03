import { useDemoReport } from '../../demo/context/useDemoReport'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardKpisProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
}

export function DashboardKpis({
  currency,
  selectedBranchId,
  datePreset,
  customStartDate,
  customEndDate,
}: DashboardKpisProps) {
  const { totals, sales, refunds, state } = useDemoReport(
    selectedBranchId,
    datePreset,
    customStartDate,
    customEndDate,
  )

  const balances = state.balances.filter(
    (b) => selectedBranchId === 'all' || b.branchId === selectedBranchId,
  )
  const totalUnits = balances.reduce((sum, b) => sum + Math.max(0, b.onHand), 0)
  const lowStockCount = balances.filter(
    (b) => b.initialized && b.onHand >= 0 && b.onHand <= b.reorder,
  ).length
  const negativeCount = balances.filter((b) => b.onHand < 0).length
  const avgSale = sales.length > 0 ? totals.net / sales.length : 0

  return (
    <section
      aria-label="Key metrics"
      className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-divider rounded-xl border border-divider bg-surface"
    >
      {/* 1. Net Sales */}
      <div className="p-4 sm:p-5 min-w-0">
        <p className="text-xs font-medium text-ink-muted">Net Sales</p>
        <p className="mt-1.5 font-heading text-lg sm:text-xl font-bold tracking-tight text-ink tabular-nums truncate">
          {currency} {formatMoney(totals.net)}
        </p>
        <p className="mt-1.5 text-xs text-ink-muted tabular-nums truncate">
          Tax {currency} {formatMoney(totals.tax)}
        </p>
      </div>

      {/* 2. Completed Orders */}
      <div className="p-4 sm:p-5 min-w-0">
        <p className="text-xs font-medium text-ink-muted">Transactions</p>
        <p className="mt-1.5 font-heading text-lg sm:text-xl font-bold tracking-tight text-ink tabular-nums">
          {sales.length}
        </p>
        <p className="mt-1.5 text-xs text-ink-muted tabular-nums truncate">
          Avg {currency} {formatMoney(avgSale)} / sale
        </p>
      </div>

      {/* 3. Refunds */}
      <div className="p-4 sm:p-5 min-w-0">
        <p className="text-xs font-medium text-ink-muted">Refunds</p>
        <p
          className={`mt-1.5 font-heading text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate ${
            totals.refunds > 0 ? 'text-rose-700' : 'text-ink'
          }`}
        >
          {currency} {formatMoney(totals.refunds)}
        </p>
        <p className="mt-1.5 text-xs text-ink-muted tabular-nums truncate">
          {refunds.length === 0
            ? `Gross ${currency} ${formatMoney(totals.gross)}`
            : `${refunds.length} refund${refunds.length > 1 ? 's' : ''} issued`}
        </p>
      </div>

      {/* 4. Inventory */}
      <div className="p-4 sm:p-5 min-w-0">
        <p className="text-xs font-medium text-ink-muted">Stock On Hand</p>
        <p className="mt-1.5 font-heading text-lg sm:text-xl font-bold tracking-tight text-ink tabular-nums">
          {totalUnits.toLocaleString()}
          <span className="ml-1 text-xs font-normal text-ink-muted">units</span>
        </p>
        <p className="mt-1.5 text-xs tabular-nums truncate">
          {negativeCount > 0 ? (
            <span className="font-medium text-rose-700">{negativeCount} negative</span>
          ) : lowStockCount > 0 ? (
            <span className="font-medium text-amber-700">{lowStockCount} low stock</span>
          ) : (
            <span className="text-ink-muted">All stock healthy</span>
          )}
        </p>
      </div>
    </section>
  )
}

export default DashboardKpis
