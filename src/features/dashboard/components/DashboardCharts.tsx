import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
  if (hourly) for (let hour = 0; hour < 24; hour += 1) bucket(`${String(hour).padStart(2, '0')}:00`)
  for (const sale of report.sales) {
    const hour = sale.postedAt ? new Date(sale.postedAt).toLocaleTimeString('en-GB', { timeZone: report.timezone, hour: '2-digit', hourCycle: 'h23' }) : String((Number(sale.time.match(/^(\d+)/)?.[1]) % 12) + (sale.time.includes('PM') ? 12 : 0)).padStart(2, '0')
    const row = bucket(hourly ? `${hour}:00` : sale.date)
    row.revenue += sale.totalAmount
    row.orders += 1
  }
  for (const { refund, date } of report.refunds) {
    const hour = new Date(refund.refundedAt).toLocaleTimeString('en-GB', { timeZone: report.timezone, hour: '2-digit', hourCycle: 'h23' })
    bucket(hourly ? `${hour}:00` : date).revenue -= refund.totalRefunded
  }
  const chartData = [...buckets.values()].sort((a, b) => a.time.localeCompare(b.time))
  const collected = report.sales.reduce((sum, sale) => sum + sale.totalAmount, 0)
  const tenderData = [
    { name: 'Cash', color: '#6B336F' },
    { name: 'Mobile Money', color: '#0D9488' },
    { name: 'Card', color: '#2563EB' },
  ].map((tender) => {
    const amount = report.sales.filter((sale) => sale.tender === tender.name).reduce((sum, sale) => sum + sale.totalAmount, 0)
    return { ...tender, amount: formatMoney(amount), value: collected ? Number((amount / collected * 100).toFixed(1)) : 0 }
  })

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
      {/* Chart 1: Revenue & Order Velocity (2 cols on xl) */}
      <div className="rounded-xl border border-divider bg-surface p-3.5 sm:p-5 shadow-2xs xl:col-span-2 min-w-0">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between mb-3.5">
          <div className="min-w-0">
            <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
              Sales Revenue &amp; Checkout Velocity
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {datePreset === 'today' || datePreset === 'yesterday'
                ? 'Hourly net sales in the business time zone'
                : 'Daily net sales'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-1 rounded-xl bg-app p-1 border border-divider/70 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setMetricView('revenue')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer text-center whitespace-nowrap ${
                metricView === 'revenue'
                  ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                  : 'text-ink-muted hover:text-ink hover:bg-surface/50'
              }`}
            >
              Revenue ({currency})
            </button>
            <button
              type="button"
              onClick={() => setMetricView('orders')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer text-center whitespace-nowrap ${
                metricView === 'orders'
                  ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                  : 'text-ink-muted hover:text-ink hover:bg-surface/50'
              }`}
            >
              Sales Volume
            </button>
          </div>
        </div>

        {/* Recharts Area Container */}
        <div className="h-52 sm:h-60 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="primaryGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--color-primary, #6B336F)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3DCE0" opacity={0.6} />
              <XAxis
                dataKey="time"
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={24}
                tick={{ fill: '#655A63', fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={46}
                tick={{ fill: '#655A63', fontSize: 11 }}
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
                      <div className="rounded-lg border border-divider bg-surface p-2.5 shadow-md text-xs sm:text-sm">
                        <p className="font-bold text-ink mb-1">{label}</p>
                        <p className="text-xs text-primary font-semibold">
                          Net sales: {currency} {data.revenue.toLocaleString()}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Transactions: {data.orders} sales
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
                fill="url(#primaryGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: Payment Tender Breakdown (1 col on xl, horizontal split on tablet sm-lg) */}
      <div className="rounded-xl border border-divider bg-surface p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between min-w-0">
        <div>
          <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
            Gross Tender Collection
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">Cash vs. Mobile Money vs. Card</p>
        </div>

        {/* Adaptive Body: Vertical on Mobile & Desktop XL, Horizontal Side-by-Side on Tablet */}
        <div className="flex flex-col sm:flex-row xl:flex-col sm:items-center sm:gap-6 xl:gap-0 mt-2 flex-1 justify-between">
          {/* Donut Chart */}
          <div className="relative h-40 w-full sm:w-44 xl:w-full shrink-0 flex items-center justify-center my-1.5 sm:my-0 xl:my-1.5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={tenderData}
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={62}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {tenderData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload as { name: string; value: number; amount: string }
                      return (
                        <div className="rounded-lg border border-divider bg-surface p-2.5 shadow-md text-xs sm:text-sm">
                          <p className="font-bold text-ink">{data.name}</p>
                          <p className="text-xs text-ink-muted">
                            {data.value}% &middot; {currency} {data.amount}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Donut Center Label */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-heading text-sm sm:text-base font-extrabold text-ink">{tenderData[0].value}%</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Cash</span>
            </div>
          </div>

          {/* Legend List */}
          <div className="w-full sm:flex-1 xl:w-full space-y-2 pt-2.5 border-t border-divider/50 sm:border-t-0 sm:pt-0 sm:border-l sm:pl-6 xl:border-l-0 xl:pl-0 xl:border-t xl:pt-2.5 min-w-0">
            {tenderData.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-ink-muted truncate">{item.name}</span>
                </div>
                <div className="flex items-center gap-1.5 font-semibold text-ink shrink-0 tabular-nums">
                  <span>{item.value}%</span>
                  <span className="text-ink-muted font-normal text-xs whitespace-nowrap">({currency} {item.amount})</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardCharts
