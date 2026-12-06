import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useDemoReport, type DemoReportResult } from '../../demo/context/useDemoReport'
import { inRange, safeBusinessDate } from '../../demo/lib/reporting'
import { formatMoney } from '../../sales/data/mockSales'
import { matchesCanonicalBranch } from '../lib/dashboardHelpers'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardKpisProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
  report?: DemoReportResult
}

function formatPctDelta(
  current: number,
  previous: number,
): { label: string; positive: boolean } | null {
  if (previous <= 0 && current <= 0) return null
  if (previous <= 0) return { label: 'New vs prev', positive: true }
  const pct = ((current - previous) / previous) * 100
  if (Math.abs(pct) < 0.1) return { label: '0% vs prev', positive: true }
  const sign = pct > 0 ? '+' : ''
  return { label: `${sign}${pct.toFixed(1)}% vs prev`, positive: pct >= 0 }
}

function DashboardKpisContent({
  currency,
  selectedBranchId,
  report,
}: {
  currency: string
  selectedBranchId: string
  report: DemoReportResult
}) {
  const { totals, sales, refunds, state, range, timezone, previous } = report
  const { deliveries = [], expenses = [] } = useWorkspaceData()

  // Map latest known unit cost per product from posted deliveries (fallback to 76% of selling price)
  const unitCostByProduct = new Map<string, number>()
  for (const delivery of deliveries) {
    for (const line of delivery.lines) {
      if (!unitCostByProduct.has(line.productId)) {
        unitCostByProduct.set(line.productId, line.unitCost)
      }
    }
  }

  // Compute COGS for net units sold (sold minus refunded qty)
  let totalItemsSold = 0
  let totalCogs = 0
  for (const sale of sales) {
    for (const line of sale.lines) {
      const netQty = Math.max(0, line.quantity - line.refundedQty)
      totalItemsSold += netQty
      const unitCost = unitCostByProduct.get(line.productId) ?? line.unitPrice * 0.76
      totalCogs += netQty * unitCost
    }
  }

  // Damaged refund write-offs are direct inventory loss
  const damagedLoss = refunds.reduce(
    (sum, r) => (r.refund.disposition === 'damaged' ? sum + r.refund.totalRefunded : sum),
    0,
  )

  // Filter expenses accurately by canonical branch AND active report date range
  const matchingExpenses = expenses.filter((e) => {
    if (!matchesCanonicalBranch(e.branchId, selectedBranchId)) return false
    const expenseDay = safeBusinessDate(e.date, timezone)
    return expenseDay ? inRange(expenseDay, range) : false
  })
  const operatingExpenses = matchingExpenses.reduce((sum, e) => sum + e.amount, 0)

  const grossProfit = totals.net - totalCogs - damagedLoss
  const netProfit = grossProfit - operatingExpenses
  const profitMargin = totals.net > 0 ? (netProfit / totals.net) * 100 : 0
  const avgSale = sales.length > 0 ? totals.net / sales.length : 0

  // Period-over-period comparisons
  const netSalesDelta = formatPctDelta(totals.net, previous.totals.net)
  const txDiff = sales.length - previous.sales.length
  const txDelta =
    sales.length === 0 && previous.sales.length === 0
      ? null
      : {
          label: `${txDiff >= 0 ? '+' : ''}${txDiff} vs prev`,
          positive: txDiff >= 0,
        }

  // Inventory metrics using canonical branch matching
  const balances = state.balances.filter((b) => matchesCanonicalBranch(b.branchId, selectedBranchId))
  const priceByProduct = new Map(state.products.map((p) => [p.id, p.price]))
  const totalUnits = balances.reduce((sum, b) => sum + Math.max(0, b.onHand), 0)
  const stockRetailValue = balances.reduce((sum, b) => {
    const unitPrice = (b.productId ? priceByProduct.get(b.productId) : undefined) ?? 0
    return sum + Math.max(0, b.onHand) * unitPrice
  }, 0)
  const lowStockCount = balances.filter(
    (b) => b.initialized && b.onHand >= 0 && b.onHand <= b.reorder,
  ).length
  const negativeCount = balances.filter((b) => b.onHand < 0).length
  const totalAlerts = lowStockCount + negativeCount

  const metrics: {
    label: string
    value: string
    sub: string
    href: string
    valueClass: string
    delta?: { label: string; positive: boolean } | null
  }[] = [
    {
      label: 'Gross Sales',
      value: `${currency} ${formatMoney(totals.gross)}`,
      sub:
        totals.discount > 0
          ? `Discounts ${currency} ${formatMoney(totals.discount)}`
          : 'Before deductions',
      href: '/sales',
      valueClass: 'text-ink',
    },
    {
      label: 'Net Sales',
      value: `${currency} ${formatMoney(totals.net)}`,
      sub: `Avg ${currency} ${formatMoney(avgSale)} / sale`,
      href: '/sales',
      valueClass: 'text-primary',
      delta: netSalesDelta,
    },
    {
      label: 'Net Profit',
      value: `${currency} ${formatMoney(netProfit)}`,
      sub: `Gross ${currency} ${formatMoney(grossProfit)} · ${profitMargin.toFixed(1)}%`,
      href: '/reports',
      valueClass:
        netProfit > 0 ? 'text-emerald-700' : netProfit < 0 ? 'text-rose-700' : 'text-ink',
    },
    {
      label: 'Expenses',
      value: `${currency} ${formatMoney(operatingExpenses)}`,
      sub:
        matchingExpenses.length === 0
          ? 'No bills in this period'
          : `${matchingExpenses.length} ${matchingExpenses.length === 1 ? 'bill' : 'bills'} in period`,
      href: '/expenses',
      valueClass: operatingExpenses > 0 ? 'text-amber-800' : 'text-ink',
    },
    {
      label: 'Refunds',
      value: `${currency} ${formatMoney(totals.refunds)}`,
      sub:
        refunds.length === 0
          ? 'No refunds issued'
          : `${refunds.length} refund${refunds.length > 1 ? 's' : ''}${
              damagedLoss > 0 ? ` · ${currency} ${formatMoney(damagedLoss)} damaged` : ''
            }`,
      href: '/sales',
      valueClass: totals.refunds > 0 ? 'text-rose-700' : 'text-ink',
    },
    {
      label: 'Transactions',
      value: String(sales.length),
      sub: `${totalItemsSold} ${totalItemsSold === 1 ? 'unit' : 'units'} · Tax ${currency} ${formatMoney(totals.tax)}`,
      href: '/sales',
      valueClass: 'text-ink',
      delta: txDelta,
    },
    {
      label: 'Stock Value',
      value: `${currency} ${formatMoney(stockRetailValue)}`,
      sub: `${totalUnits.toLocaleString()} units on hand`,
      href: '/inventory',
      valueClass: 'text-ink',
    },
    {
      label: 'Stock Alerts',
      value: String(totalAlerts),
      sub:
        totalAlerts === 0
          ? 'All stock healthy'
          : [
              lowStockCount > 0 ? `${lowStockCount} low` : null,
              negativeCount > 0 ? `${negativeCount} negative` : null,
            ]
              .filter(Boolean)
              .join(' · '),
      href: '/inventory',
      valueClass:
        negativeCount > 0
          ? 'text-rose-700'
          : lowStockCount > 0
            ? 'text-amber-800'
            : 'text-emerald-700',
    },
  ]

  return (
    <section aria-label="Key performance metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {metrics.map((metric) => (
        <Link
          key={metric.label}
          to={metric.href}
          className="group rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-black truncate">{metric.label}</p>
            {metric.delta && (
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  metric.delta.positive
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                }`}
              >
                {metric.delta.label}
              </span>
            )}
          </div>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold tracking-tight leading-tight tabular-nums truncate ${metric.valueClass}`}
          >
            {metric.value}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums truncate">{metric.sub}</p>
        </Link>
      ))}
    </section>
  )
}

function DashboardKpisAuto(props: DashboardKpisProps) {
  const report = useDemoReport(
    props.selectedBranchId,
    props.datePreset,
    props.customStartDate,
    props.customEndDate,
  )
  return (
    <DashboardKpisContent
      currency={props.currency}
      selectedBranchId={props.selectedBranchId}
      report={report}
    />
  )
}

export function DashboardKpis(props: DashboardKpisProps) {
  if (props.report) {
    return (
      <DashboardKpisContent
        currency={props.currency}
        selectedBranchId={props.selectedBranchId}
        report={props.report}
      />
    )
  }
  return <DashboardKpisAuto {...props} />
}

export default DashboardKpis
