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
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardChartsProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
}

export function DashboardCharts({
  currency,
  selectedBranchId,
  datePreset,
}: DashboardChartsProps) {
  const [metricView, setMetricView] = useState<'revenue' | 'orders'>('revenue')

  // Sample trend data based on date preset
  const hourlyData = [
    { time: '08:00', revenue: 650, orders: 8, osu: 420, eastLegon: 230 },
    { time: '09:00', revenue: 1420, orders: 16, osu: 950, eastLegon: 470 },
    { time: '10:00', revenue: 2850, orders: 28, osu: 1800, eastLegon: 1050 },
    { time: '11:00', revenue: 3900, orders: 36, osu: 2400, eastLegon: 1500 },
    { time: '12:00', revenue: 4650, orders: 42, osu: 3100, eastLegon: 1550 },
    { time: '13:00', revenue: 3400, orders: 31, osu: 2200, eastLegon: 1200 },
    { time: '14:00', revenue: 2950, orders: 27, osu: 1900, eastLegon: 1050 },
    { time: '15:00', revenue: 3800, orders: 35, osu: 2500, eastLegon: 1300 },
    { time: '16:00', revenue: 4900, orders: 44, osu: 3200, eastLegon: 1700 },
    { time: '17:00', revenue: 5600, orders: 52, osu: 3600, eastLegon: 2000 },
    { time: '18:00', revenue: 4100, orders: 38, osu: 2700, eastLegon: 1400 },
  ]

  const dailyData = [
    { time: 'Mon 24', revenue: 12400, orders: 118, osu: 7800, eastLegon: 4600 },
    { time: 'Tue 25', revenue: 14100, orders: 135, osu: 8900, eastLegon: 5200 },
    { time: 'Wed 26', revenue: 13800, orders: 128, osu: 8600, eastLegon: 5200 },
    { time: 'Thu 27', revenue: 16200, orders: 154, osu: 10200, eastLegon: 6000 },
    { time: 'Fri 28', revenue: 19800, orders: 186, osu: 12500, eastLegon: 7300 },
    { time: 'Sat 29', revenue: 22400, orders: 210, osu: 14200, eastLegon: 8200 },
    { time: 'Sun 30', revenue: 14850, orders: 148, osu: 9600, eastLegon: 5250 },
  ]

  const activeTrendData =
    datePreset === 'today' || datePreset === 'yesterday' ? hourlyData : dailyData

  // Tender split data
  const tenderData = [
    { name: 'Cash', value: 68, amount: '10,100', color: '#6B336F' },
    { name: 'MTN Mobile Money', value: 24, amount: '3,560', color: '#0D9488' },
    { name: 'Telecel Cash', value: 5, amount: '740', color: '#D97706' },
    { name: 'Bank Card', value: 3, amount: '450', color: '#2563EB' },
  ]

  // Filter multiplier if single branch selected
  const chartData = activeTrendData.map((d) => ({
    ...d,
    revenue:
      selectedBranchId === 'all'
        ? d.revenue
        : selectedBranchId === 'br_osu'
          ? d.osu
          : d.eastLegon,
    orders:
      selectedBranchId === 'all'
        ? d.orders
        : selectedBranchId === 'br_osu'
          ? Math.round(d.orders * 0.65)
          : Math.round(d.orders * 0.35),
  }))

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
                ? 'Hourly checkout progression (GMT+0)'
                : 'Daily turnover progression'}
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
                          Revenue: {currency} {data.revenue.toLocaleString()}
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
            Tender Split &amp; Collection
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
              <span className="font-heading text-sm sm:text-base font-extrabold text-ink">68%</span>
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
