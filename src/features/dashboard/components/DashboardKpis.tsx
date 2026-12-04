import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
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

type CardTone = 'neutral' | 'primary' | 'positive' | 'negative' | 'warning'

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
  const { deliveries, expenses } = useWorkspaceData()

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

  const operatingExpenses = expenses
    .filter((e) => selectedBranchId === 'all' || e.branchId === selectedBranchId)
    .reduce((sum, e) => sum + e.amount, 0)

  const grossProfit = totals.net - totalCogs - damagedLoss
  const netProfit = grossProfit - operatingExpenses
  const profitMargin = totals.net > 0 ? (netProfit / totals.net) * 100 : 0
  const avgSale = sales.length > 0 ? totals.net / sales.length : 0

  // Inventory metrics for selected branch(es)
  const balances = state.balances.filter(
    (b) => selectedBranchId === 'all' || b.branchId === selectedBranchId,
  )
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
    tone: CardTone
  }[] = [
    {
      label: 'Gross Sales',
      value: `${currency} ${formatMoney(totals.gross)}`,
      sub:
        totals.discount > 0
          ? `Discounts ${currency} ${formatMoney(totals.discount)}`
          : 'Before deductions',
      tone: 'neutral',
    },
    {
      label: 'Net Sales',
      value: `${currency} ${formatMoney(totals.net)}`,
      sub: `Avg ${currency} ${formatMoney(avgSale)} / sale`,
      tone: 'primary',
    },
    {
      label: 'Net Profit',
      value: `${currency} ${formatMoney(netProfit)}`,
      sub: `Gross ${currency} ${formatMoney(grossProfit)} · ${profitMargin.toFixed(1)}%`,
      tone: netProfit > 0 ? 'positive' : netProfit < 0 ? 'negative' : 'neutral',
    },
    {
      label: 'Expenses',
      value: `${currency} ${formatMoney(operatingExpenses)}`,
      sub: 'Operating bills & rent',
      tone: operatingExpenses > 0 ? 'warning' : 'neutral',
    },
    {
      label: 'Refund Loss',
      value: `${currency} ${formatMoney(totals.refunds)}`,
      sub:
        refunds.length === 0
          ? 'No refunds issued'
          : `${refunds.length} refund${refunds.length > 1 ? 's' : ''}${
              damagedLoss > 0 ? ` · ${currency} ${formatMoney(damagedLoss)} damaged` : ''
            }`,
      tone: totals.refunds > 0 ? 'negative' : 'neutral',
    },
    {
      label: 'Transactions',
      value: String(sales.length),
      sub: `${totalItemsSold} ${totalItemsSold === 1 ? 'unit' : 'units'} · Tax ${currency} ${formatMoney(totals.tax)}`,
      tone: 'neutral',
    },
    {
      label: 'Stock Value',
      value: `${currency} ${formatMoney(stockRetailValue)}`,
      sub: `${totalUnits.toLocaleString()} units on hand`,
      tone: 'neutral',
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
      tone: negativeCount > 0 ? 'negative' : lowStockCount > 0 ? 'warning' : 'positive',
    },
  ]

  const toneStyles: Record<CardTone, { card: string; value: string; sub: string }> = {
    neutral: {
      card: 'border-divider bg-surface',
      value: 'text-ink',
      sub: 'text-ink-muted',
    },
    primary: {
      card: 'border-primary/25 bg-selected/30',
      value: 'text-primary',
      sub: 'text-ink-muted',
    },
    positive: {
      card: 'border-emerald-200/80 bg-emerald-50/35',
      value: 'text-emerald-700',
      sub: 'text-emerald-800/80',
    },
    negative: {
      card: 'border-rose-200/80 bg-rose-50/35',
      value: 'text-rose-700',
      sub: 'text-rose-800/80',
    },
    warning: {
      card: 'border-amber-200/80 bg-amber-50/35',
      value: 'text-amber-800',
      sub: 'text-amber-900/80',
    },
  }

  return (
    <section aria-label="Key performance metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {metrics.map((metric) => {
        const style = toneStyles[metric.tone]
        return (
          <div
            key={metric.label}
            className={`rounded-xl border p-4 sm:p-5 min-w-0 transition-colors ${style.card}`}
          >
            <p className="text-sm sm:text-base font-bold text-black">{metric.label}</p>
            <p
              className={`mt-2 font-heading text-lg sm:text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums truncate ${style.value}`}
            >
              {metric.value}
            </p>
            <p className={`mt-1.5 text-xs tabular-nums truncate ${style.sub}`}>{metric.sub}</p>
          </div>
        )
      })}
    </section>
  )
}

export default DashboardKpis
