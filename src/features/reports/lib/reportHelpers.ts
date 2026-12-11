import type { ExpenseRecord } from '../../../app/context/workspaceDataDef'
import { roundCash } from '../../sales/context/shiftLedger'
import type { SaleRecord } from '../../sales/types'
import { inRange, type DateRange } from '../../demo/lib/reporting'

export interface PeriodDelta {
  label: string
  direction: 'up' | 'down' | 'flat'
}

export function computePeriodDelta(current: number, previous: number): PeriodDelta {
  const diff = roundCash(current - previous)
  if (previous === 0) {
    if (current === 0) return { label: 'No change vs prior period', direction: 'flat' }
    return { label: 'New vs prior period', direction: 'up' }
  }
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100)
  if (pct === 0 || diff === 0) return { label: '0% vs prior period', direction: 'flat' }
  return {
    label: `${pct > 0 ? '+' : ''}${pct}% vs prior period`,
    direction: pct > 0 ? 'up' : 'down',
  }
}

export function formatChartTick(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`
  return String(Math.round(value))
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'CS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export interface PaymentMethodRow {
  method: string
  count: number
  amount: number
  share: number
}

export function summarizePaymentMethods(sales: SaleRecord[]): PaymentMethodRow[] {
  const map = new Map<string, { count: number; amount: number }>()
  let total = 0
  for (const sale of sales) {
    const key = sale.tender || 'Other'
    const entry = map.get(key) || { count: 0, amount: 0 }
    entry.count += 1
    entry.amount = roundCash(entry.amount + sale.totalAmount)
    total = roundCash(total + sale.totalAmount)
    map.set(key, entry)
  }
  return [...map.entries()]
    .map(([method, data]) => ({
      method,
      count: data.count,
      amount: data.amount,
      share: total > 0 ? Math.round((data.amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
}

export function summarizeScopedExpenses(
  expenses: ExpenseRecord[],
  range: DateRange,
  branchFilter: string,
): { total: number; paid: number; unpaid: number; count: number } {
  let total = 0
  let paid = 0
  let unpaid = 0
  let count = 0
  for (const exp of expenses) {
    if (branchFilter !== 'all' && exp.branchId !== branchFilter) continue
    if (!exp.date || !inRange(exp.date, range)) continue
    total = roundCash(total + exp.amount)
    if (exp.status === 'Unpaid') unpaid = roundCash(unpaid + exp.amount)
    else paid = roundCash(paid + exp.amount)
    count += 1
  }
  return { total, paid, unpaid, count }
}

export interface BranchChartRow {
  branchId: string
  branchName: string
  shortName: string
  netSales: number
  expenses: number
  profit: number
  orders: number
  share: number
}

export interface ExpenseVsSalesPoint {
  date: string
  label: string
  sales: number
  expenses: number
  profit: number
}

interface BranchLike {
  id: string
  name: string
}

interface DailyNetLike {
  date: string
  branchId: string
  branch: string
  net: number
}

interface RefundRecordLike {
  sale: SaleRecord
  refund: { totalRefunded: number }
}

export function summarizeByBranch(
  sales: SaleRecord[],
  refunds: RefundRecordLike[],
  expenses: ExpenseRecord[],
  branches: BranchLike[],
  range: DateRange,
  branchFilter: string,
): BranchChartRow[] {
  const map = new Map<
    string,
    { branchId: string; branchName: string; netSales: number; expenses: number; orders: number }
  >()

  const ensure = (branchId: string, branchName: string) => {
    const existing = map.get(branchId)
    if (existing) return existing
    const created = { branchId, branchName, netSales: 0, expenses: 0, orders: 0 }
    map.set(branchId, created)
    return created
  }

  for (const branch of branches) {
    if (branchFilter !== 'all' && branch.id !== branchFilter) continue
    ensure(branch.id, branch.name)
  }

  for (const sale of sales) {
    if (branchFilter !== 'all' && sale.branchId !== branchFilter) continue
    const row = ensure(sale.branchId, sale.branchName)
    row.netSales = roundCash(row.netSales + sale.totalAmount)
    row.orders += 1
  }

  for (const { sale, refund } of refunds) {
    if (branchFilter !== 'all' && sale.branchId !== branchFilter) continue
    const row = ensure(sale.branchId, sale.branchName)
    row.netSales = roundCash(row.netSales - refund.totalRefunded)
  }

  for (const exp of expenses) {
    if (branchFilter !== 'all' && exp.branchId !== branchFilter) continue
    if (!exp.date || !inRange(exp.date, range)) continue
    const row = ensure(exp.branchId, exp.branchName)
    row.expenses = roundCash(row.expenses + exp.amount)
  }

  const rows = [...map.values()]
  const totalSales = rows.reduce((sum, r) => sum + Math.max(0, r.netSales), 0)

  return rows
    .map((r) => ({
      branchId: r.branchId,
      branchName: r.branchName,
      shortName: r.branchName.length > 18 ? `${r.branchName.slice(0, 17)}…` : r.branchName,
      netSales: roundCash(Math.max(0, r.netSales)),
      expenses: roundCash(r.expenses),
      profit: roundCash(r.netSales - r.expenses),
      orders: r.orders,
      share: totalSales > 0 ? Math.round((Math.max(0, r.netSales) / totalSales) * 100) : 0,
    }))
    .sort((a, b) => b.netSales - a.netSales || b.expenses - a.expenses || a.branchName.localeCompare(b.branchName))
}

function formatShortDate(raw: string): string {
  const parsed = Date.parse(`${raw}T00:00:00`)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function buildExpenseVsSalesSeries(
  days: DailyNetLike[],
  expenses: ExpenseRecord[],
  range: DateRange,
  branchFilter: string,
): ExpenseVsSalesPoint[] {
  const byDate = new Map<string, { sales: number; expenses: number }>()
  const ensure = (date: string) => {
    const existing = byDate.get(date)
    if (existing) return existing
    const created = { sales: 0, expenses: 0 }
    byDate.set(date, created)
    return created
  }

  for (const day of days) {
    if (branchFilter !== 'all' && day.branchId !== branchFilter) continue
    const row = ensure(day.date)
    row.sales = roundCash(row.sales + day.net)
  }

  for (const exp of expenses) {
    if (branchFilter !== 'all' && exp.branchId !== branchFilter) continue
    if (!exp.date || !inRange(exp.date, range)) continue
    const row = ensure(exp.date)
    row.expenses = roundCash(row.expenses + exp.amount)
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      label: formatShortDate(date),
      sales: roundCash(Math.max(0, data.sales)),
      expenses: roundCash(data.expenses),
      profit: roundCash(data.sales - data.expenses),
    }))
}
