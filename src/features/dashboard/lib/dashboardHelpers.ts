import type { ExpenseRecord } from '../../../app/context/workspaceDataDef'
import { canonicalBranchId } from '../../branches/lib/archive'
import type { DemoReportResult } from '../../demo/context/useDemoReport'
import { inRange, safeBusinessDate } from '../../demo/lib/reporting'

export function matchesCanonicalBranch(branchId: string, selectedBranchId: string): boolean {
  if (selectedBranchId === 'all') return true
  return canonicalBranchId(branchId) === canonicalBranchId(selectedBranchId)
}

export interface SalesTrendPoint {
  key: string
  time: string
  revenue: number
  orders: number
}

function formatShortDay(isoDate: string): string {
  const parsed = Date.parse(`${isoDate}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return isoDate
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  })
}

export function formatDateRangeSummary(start: string, end: string): string {
  if (!start && !end) return ''
  if (!end || start === end) {
    const parsed = Date.parse(`${start}T00:00:00Z`)
    if (!Number.isFinite(parsed)) return start
    return new Date(parsed).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
  }
  const s = Date.parse(`${start}T00:00:00Z`)
  const e = Date.parse(`${end}T00:00:00Z`)
  if (!Number.isFinite(s) || !Number.isFinite(e)) return `${start} – ${end}`
  const sDate = new Date(s)
  const eDate = new Date(e)
  const sameYear = sDate.getUTCFullYear() === eDate.getUTCFullYear()
  const startLabel = sDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
  const endLabel = eDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return `${startLabel} – ${endLabel}`
}

export function buildSalesTrendSeries(
  report: DemoReportResult,
  hourly: boolean,
): SalesTrendPoint[] {
  if (report.sales.length === 0 && report.refunds.length === 0) {
    return []
  }

  const buckets = new Map<string, SalesTrendPoint>()
  const ensureBucket = (key: string, label: string) => {
    let entry = buckets.get(key)
    if (!entry) {
      entry = { key, time: label, revenue: 0, orders: 0 }
      buckets.set(key, entry)
    }
    return entry
  }

  if (hourly) {
    for (let hour = 8; hour <= 21; hour += 1) {
      const hh = `${String(hour).padStart(2, '0')}:00`
      ensureBucket(hh, hh)
    }
  } else {
    const startMs = Date.parse(`${report.range.start}T00:00:00Z`)
    const endMs = Date.parse(`${report.range.end}T00:00:00Z`)
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= endMs) {
      const dayMs = 24 * 60 * 60 * 1000
      const spanDays = Math.min(90, Math.round((endMs - startMs) / dayMs) + 1)
      for (let i = 0; i < spanDays; i += 1) {
        const iso = new Date(startMs + i * dayMs).toISOString().slice(0, 10)
        ensureBucket(iso, formatShortDay(iso))
      }
    }
  }

  for (const sale of report.sales) {
    if (hourly) {
      const hour = sale.postedAt
        ? new Date(sale.postedAt).toLocaleTimeString('en-GB', {
            timeZone: report.timezone,
            hour: '2-digit',
            hourCycle: 'h23',
          })
        : String(
            (Number(sale.time.match(/^(\d+)/)?.[1]) % 12) + (sale.time.includes('PM') ? 12 : 0),
          ).padStart(2, '0')
      const hh = `${hour}:00`
      const row = ensureBucket(hh, hh)
      row.revenue += sale.totalAmount
      row.orders += 1
    } else {
      const row = ensureBucket(sale.date, formatShortDay(sale.date))
      row.revenue += sale.totalAmount
      row.orders += 1
    }
  }

  for (const { refund, date } of report.refunds) {
    if (hourly) {
      const hour = new Date(refund.refundedAt).toLocaleTimeString('en-GB', {
        timeZone: report.timezone,
        hour: '2-digit',
        hourCycle: 'h23',
      })
      const hh = `${hour}:00`
      ensureBucket(hh, hh).revenue -= refund.totalRefunded
    } else {
      ensureBucket(date, formatShortDay(date)).revenue -= refund.totalRefunded
    }
  }

  return [...buckets.values()]
    .map((pt) => ({ ...pt, revenue: Number(Math.max(0, pt.revenue).toFixed(2)) }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

export function buildDashboardExportRows(
  report: DemoReportResult,
  expenses: ExpenseRecord[],
  selectedBranchId: string,
): (string | number)[][] {
  const expensesByDay = new Map<string, number>()
  for (const exp of expenses) {
    if (!matchesCanonicalBranch(exp.branchId, selectedBranchId)) continue
    const day = safeBusinessDate(exp.date, report.timezone)
    if (!day || !inRange(day, report.range)) continue
    expensesByDay.set(day, (expensesByDay.get(day) ?? 0) + exp.amount)
  }

  const dayMap = new Map<
    string,
    {
      date: string
      branch: string
      gross: number
      discount: number
      tax: number
      refunds: number
      net: number
    }
  >()

  for (const d of report.days) {
    const existing = dayMap.get(d.date)
    if (existing) {
      existing.gross += d.gross
      existing.discount += d.discount
      existing.tax += d.tax
      existing.refunds += d.refunds
      existing.net += d.net
      if (existing.branch !== d.branch) existing.branch = 'Multiple Shops'
    } else {
      dayMap.set(d.date, { ...d })
    }
  }

  for (const date of expensesByDay.keys()) {
    if (!dayMap.has(date)) {
      dayMap.set(date, {
        date,
        branch: selectedBranchId === 'all' ? 'All Shops' : selectedBranchId,
        gross: 0,
        discount: 0,
        tax: 0,
        refunds: 0,
        net: 0,
      })
    }
  }

  const sorted = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.length === 0) return []

  return [
    [
      'Date',
      'Shop',
      `Gross Sales (${report.currency})`,
      'Discounts',
      'Tax (Net)',
      'Refunds',
      'Net Sales',
      'Expenses',
      'Net Operating Result',
    ],
    ...sorted.map((row) => {
      const dayExpenses = expensesByDay.get(row.date) ?? 0
      const operatingNet = row.net - dayExpenses
      return [
        row.date,
        row.branch,
        row.gross.toFixed(2),
        row.discount.toFixed(2),
        row.tax.toFixed(2),
        row.refunds.toFixed(2),
        row.net.toFixed(2),
        dayExpenses.toFixed(2),
        operatingNet.toFixed(2),
      ]
    }),
  ]
}
