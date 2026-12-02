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

export function DashboardKpis({ currency, selectedBranchId, datePreset, customStartDate, customEndDate }: DashboardKpisProps) {
  const { totals, sales, state } = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const balances = state.balances.filter((b) => selectedBranchId === 'all' || b.branchId === selectedBranchId)
  const cards = [
    ['Gross sales', `${currency} ${formatMoney(totals.gross)}`, 'border-l-emerald-500'],
    ['Refunds', `${currency} ${formatMoney(totals.refunds)}`, 'border-l-amber-500'],
    ['Net sales', `${currency} ${formatMoney(totals.net)}`, 'border-l-primary'],
    ['Tax (net of refunds)', `${currency} ${formatMoney(totals.tax)}`, 'border-l-blue-500'],
    ['Completed sales', String(sales.length), 'border-l-indigo-500'],
    ['Current stock units', String(balances.reduce((sum, b) => sum + b.onHand, 0)), 'border-l-teal-500'],
    ['Low-stock products', String(balances.filter((b) => b.initialized && b.onHand >= 0 && b.onHand <= b.reorder).length), 'border-l-amber-500'],
    ['Negative balances', String(balances.filter((b) => b.onHand < 0).length), 'border-l-rose-500'],
  ]
  return <div className="space-y-2.5">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">{cards.map(([label, value, accent]) => <div key={label} className={`rounded-xl border border-divider border-l-4 ${accent} bg-surface p-3.5 sm:p-4 shadow-2xs min-w-0`}><p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{label}</p><p className="mt-3 font-heading text-base sm:text-lg font-bold text-ink tabular-nums break-words">{value}</p></div>)}</div>
    <p className="text-xs text-ink-muted">Sales include recorded tax. Net sales deduct discounts and refunds. Stock figures show the current shop balances.</p>
  </div>
}

export default DashboardKpis
