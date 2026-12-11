import { roundCash } from '../../sales/context/shiftLedger'
import type { SaleRecord } from '../../sales/types'
import type { DemoState } from '../types'
import { refundableLineAmount } from './operations'

export interface DateRange { start: string; end: string }
export type Period = 'all' | 'today' | 'yesterday' | '7days' | 'mtd' | 'month' | '30days' | 'custom'

export function businessDate(date = new Date(), timezone = 'Africa/Accra') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function safeBusinessDate(value: string | undefined, timezone = 'Africa/Accra'): string | null {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const lower = value.trim().toLowerCase()
  if (lower === 'just now' || lower.startsWith('today')) return businessDate(new Date(), timezone)
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return businessDate(parsed, timezone)
}

export function previousDateRange(range: DateRange): DateRange {
  if (range.start === '0000-01-01' || range.end === '9999-12-31') return range
  const startMs = Date.parse(`${range.start}T12:00:00Z`)
  const endMs = Date.parse(`${range.end}T12:00:00Z`)
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return range
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
  const prevEnd = new Date(startMs - 86_400_000)
  const prevStart = new Date(startMs - spanDays * 86_400_000)
  return {
    start: prevStart.toISOString().slice(0, 10),
    end: prevEnd.toISOString().slice(0, 10),
  }
}

export function dateRange(period: Period, timezone = 'Africa/Accra', custom?: DateRange, now = new Date()): DateRange {
  const end = businessDate(now, timezone)
  const previous = (days: number) => { const date = new Date(`${end}T12:00:00Z`); date.setUTCDate(date.getUTCDate() - days); return date.toISOString().slice(0, 10) }
  if (period === 'all') return { start: '0000-01-01', end: '9999-12-31' }
  if (period === 'custom') return custom ?? { start: end, end }
  if (period === 'yesterday') return { start: previous(1), end: previous(1) }
  return { start: period === '7days' ? previous(6) : period === '30days' ? previous(29) : period === 'mtd' || period === 'month' ? `${end.slice(0, 7)}-01` : end, end }
}

export const inRange = (date: string, range: DateRange) => date >= range.start && date <= range.end
export const saleDate = (sale: SaleRecord, timezone: string) => sale.postedAt ? businessDate(new Date(sale.postedAt), timezone) : sale.date

export function reportData(state: DemoState, range: DateRange, branchId = 'all', timezone = 'Africa/Accra', currency?: string) {
  const branchSales = state.sales.filter((sale) => (branchId === 'all' || sale.branchId === branchId) && (!currency || (sale.currency || 'GHS') === currency))
  const sales = branchSales.filter((sale) => inRange(saleDate(sale, timezone), range))
  const refunds = branchSales.flatMap((sale) => sale.refunds.map((refund) => ({ sale, refund, date: businessDate(new Date(refund.refundedAt), timezone) }))).filter((r) => inRange(r.date, range))
  const daily = new Map<string, { date: string; branchId: string; branch: string; gross: number; discount: number; tax: number; refunds: number; net: number }>()
  const row = (date: string, sale: SaleRecord) => {
    const key = `${date}:${sale.branchId}`
    if (!daily.has(key)) daily.set(key, { date, branchId: sale.branchId, branch: sale.branchName, gross: 0, discount: 0, tax: 0, refunds: 0, net: 0 })
    return daily.get(key)!
  }
  const categories = new Map<string, { category: string; units: number; revenue: number; share: number }>()
  const category = (name: string) => { if (!categories.has(name)) categories.set(name, { category: name, units: 0, revenue: 0, share: 0 }); return categories.get(name)! }
  const categoryName = (sale: SaleRecord, lineId: string) => { const line = sale.lines.find((l) => l.id === lineId); return line?.category ?? state.products.find((p) => p.id === line?.productId)?.category ?? 'Accessories' }
  for (const sale of sales) {
    const day = row(saleDate(sale, timezone), sale)
    day.gross += sale.totalAmount + sale.discountAmount
    day.discount += sale.discountAmount
    day.tax += sale.taxAmount
    day.net += sale.totalAmount
    const unrefunded = { ...sale, lines: sale.lines.map((l) => ({ ...l, refundedQty: 0 })) }
    for (const line of sale.lines) {
      const item = category(categoryName(sale, line.id))
      item.units += line.quantity
      item.revenue += refundableLineAmount(unrefunded, line.id, line.quantity)
    }
  }
  for (const { sale, refund, date } of refunds) {
    const day = row(date, sale)
    day.refunds += refund.totalRefunded
    day.net -= refund.totalRefunded
    day.tax -= sale.totalAmount ? sale.taxAmount * refund.totalRefunded / sale.totalAmount : 0
    for (const line of refund.items) {
      const item = category(categoryName(sale, line.lineId))
      item.units -= line.quantity
      item.revenue -= line.amount
    }
  }
  const days = [...daily.values()].map((d) => ({ ...d, gross: roundCash(d.gross), discount: roundCash(d.discount), tax: roundCash(d.tax), refunds: roundCash(d.refunds), net: roundCash(d.net) })).sort((a, b) => b.date.localeCompare(a.date) || a.branch.localeCompare(b.branch))
  const totals = days.reduce((sum, day) => ({ gross: roundCash(sum.gross + day.gross), discount: roundCash(sum.discount + day.discount), tax: roundCash(sum.tax + day.tax), refunds: roundCash(sum.refunds + day.refunds), net: roundCash(sum.net + day.net) }), { gross: 0, discount: 0, tax: 0, refunds: 0, net: 0 })
  const categoryRows = [...categories.values()].map((c) => ({ ...c, revenue: roundCash(c.revenue), share: totals.net > 0 ? roundCash(c.revenue / totals.net * 100) : 0 })).sort((a, b) => b.revenue - a.revenue)
  const pendingShift = state.shifts.some((s) => s.syncState && s.syncState !== 'synced' && (!currency || s.currency === currency) && (branchId === 'all' || s.branchId === branchId) && inRange(businessDate(new Date(s.closedAt ?? s.openedAt), timezone), range))
  return { sales, refunds, days, categories: categoryRows, totals, provisional: pendingShift || sales.some((s) => s.syncState !== 'synced') }
}

export function csvText(rows: (string | number)[][]) {
  return rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(new Blob(['\ufeff', csvText(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
