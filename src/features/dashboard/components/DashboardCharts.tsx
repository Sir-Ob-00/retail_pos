import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardChartsProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
}

export function DashboardCharts({
  currency,
  selectedBranchId,
  datePreset,
  customStartDate,
  customEndDate,
}: DashboardChartsProps) {
  const [metricView, setMetricView] = useState<'revenue' | 'orders'>('revenue')

  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const hourly = datePreset === 'today' || datePreset === 'yesterday'
  const buckets = new Map<string, { time: string; revenue: number; orders: number }>()
  const bucket = (key: string) => {
    if (!buckets.has(key)) buckets.set(key, { time: key, revenue: 0, orders: 0 })
    return buckets.get(key)!
  }
  if (hourly) {
    for (let hour = 8; hour <= 21; hour += 1) {
      bucket(`${String(hour).padStart(2, '0')}:00`)
    }
  }
  for (const sale of report.sales) {
    const hour = sale.postedAt
      ? new Date(sale.postedAt).toLocaleTimeString('en-GB', {
          timeZone: report.timezone,
          hour: '2-digit',
          hourCycle: 'h23',
        })
      : String(
          (Number(sale.time.match(/^(\d+)/)?.[1]) % 12) + (sale.time.includes('PM') ? 12 : 0),
        ).padStart(2, '0')
    const row = bucket(hourly ? `${hour}:00` : sale.date)
    row.revenue += sale.totalAmount
    row.orders += 1
  }
  for (const { refund, date } of report.refunds) {
    const hour = new Date(refund.refundedAt).toLocaleTimeString('en-GB', {
      timeZone: report.timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    })
    bucket(hourly ? `${hour}:00` : date).revenue -= refund.totalRefunded
  }
  const chartData = [...buckets.values()].sort((a, b) => a.time.localeCompare(b.time))

  const collected = report.sales.reduce((sum, sale) => sum + sale.totalAmount, 0)
  const tenderRows = [
    { name: 'Cash', barClass: 'bg-primary' },
    { name: 'Mobile Money', barClass: 'bg-ink/70' },
    { name: 'Card', barClass: 'bg-ink-muted/55' },
  ].map((tender) => {
    const matching = report.sales.filter((sale) => sale.tender === tender.name)
    const rawAmount = matching.reduce((sum, sale) => sum + sale.totalAmount, 0)
    const pct = collected > 0 ? Number(((rawAmount / collected) * 100).toFixed(1)) : 0
    return {
      ...tender,
      count: matching.length,
      rawAmount,
      amount: formatMoney(rawAmount),
      pct,
    }
  })

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      {/* Sales Trend (2/3 width) */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 xl:col-span-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-heading text-sm sm:text-base font-semibold text-ink">
            Sales Trend
          </h2>

          <div className="inline-flex items-center rounded-lg bg-app p-0.5 border border-divider">
            <button
              type="button"
              onClick={() => setMetricView('revenue')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                metricView === 'revenue'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Revenue
            </button>
            <button
              type="button"
              onClick={() => setMetricView('orders')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                metricView === 'orders'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Orders
            </button>
          </div>
        </div>

        <div className="h-52 sm:h-56 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="ownerSalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.7} />
              <XAxis
                dataKey="time"
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={28}
                tick={{ fill: '#6B7280', fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={46}
                tick={{ fill: '#6B7280', fontSize: 11 }}
                tickFormatter={(val: number) =>
                  metricView === 'revenue'
                    ? val >= 1000
                      ? `${(val / 1000).toFixed(0)}k`
                      : `${val}`
                    : `${val}`
                }
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload as { revenue: number; orders: number }
                    return (
                      <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                        <p className="font-semibold text-ink">{label}</p>
                        <p className="mt-1 text-ink tabular-nums">
                          {currency} {formatMoney(data.revenue)}
                        </p>
                        <p className="text-ink-muted tabular-nums">
                          {data.orders} {data.orders === 1 ? 'sale' : 'sales'}
                        </p>
                      </div>
                    )
                  }
                  return null
                }}
              />
              <Area
                type="monotone"
                dataKey={metricView === 'revenue' ? 'revenue' : 'orders'}
                stroke="var(--color-primary, #6B336F)"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#ownerSalesGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Payment Methods Breakdown (1/3 width) */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex flex-col justify-between min-w-0">
        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-divider/70">
          <h2 className="font-heading text-sm sm:text-base font-semibold text-ink">
            Payment Methods
          </h2>
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {currency} {formatMoney(collected)}
          </span>
        </div>

        <div className="space-y-4 py-4 flex-1 flex flex-col justify-center">
          {tenderRows.map((row) => (
            <div key={row.name} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                <span className="font-medium text-ink">{row.name}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {currency} {row.amount}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${Math.min(100, row.pct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
                <span>
                  {row.count} {row.count === 1 ? 'receipt' : 'receipts'}
                </span>
                <span>{row.pct}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default DashboardCharts
