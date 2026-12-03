import { useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
  const [breakdownView, setBreakdownView] = useState<'products' | 'shops'>('products')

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

  // Payment Methods data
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

  // Chart 3: Revenue by Category (Vertical Bar Chart)
  const categoryOrder = ['Laptops', 'Desktops', 'Monitors', 'Accessories']
  const categoryData = categoryOrder.map((cat) => {
    const found = report.categories.find((c) => c.category === cat)
    return {
      category: cat,
      revenue: found ? Math.max(0, found.revenue) : 0,
      units: found ? found.units : 0,
    }
  })

  // Chart 4: Top Products OR Shop Comparison (Horizontal Bar Chart)
  const productTotals = new Map<string, { label: string; fullName: string; revenue: number; units: number }>()
  for (const sale of report.sales) {
    for (const line of sale.lines) {
      const netQty = Math.max(0, line.quantity - line.refundedQty)
      const lineRev = netQty * line.unitPrice
      const existing = productTotals.get(line.productId)
      const shortLabel = line.name.length > 22 ? `${line.name.slice(0, 21)}…` : line.name
      if (existing) {
        existing.revenue += lineRev
        existing.units += netQty
      } else {
        productTotals.set(line.productId, {
          label: shortLabel,
          fullName: line.name,
          revenue: lineRev,
          units: netQty,
        })
      }
    }
  }
  const topProductsData = [...productTotals.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)

  const shopTotals = new Map<string, { label: string; fullName: string; revenue: number; units: number }>()
  for (const sale of report.sales) {
    const existing = shopTotals.get(sale.branchId)
    const netSale = Math.max(0, sale.totalAmount - sale.refundedAmount)
    if (existing) {
      existing.revenue += netSale
      existing.units += 1
    } else {
      shopTotals.set(sale.branchId, {
        label: sale.branchName,
        fullName: sale.branchName,
        revenue: netSale,
        units: 1,
      })
    }
  }
  const shopComparisonData = [...shopTotals.values()].sort((a, b) => b.revenue - a.revenue)
  const rawBreakdownData = breakdownView === 'products' ? topProductsData : shopComparisonData
  const breakdownTotal = rawBreakdownData.reduce((sum, item) => sum + item.revenue, 0)
  const donutPalette = [
    'var(--color-primary, #6B336F)',
    '#0F766E',
    '#2563EB',
    '#D97706',
    '#64748B',
  ]
  const donutData = rawBreakdownData.map((item, idx) => ({
    ...item,
    color: donutPalette[idx % donutPalette.length],
    pct: breakdownTotal > 0 ? Number(((item.revenue / breakdownTotal) * 100).toFixed(1)) : 0,
  }))

  return (
    <div className="space-y-4">
      {/* Row 1: Sales Trend (Area Chart) & Payment Methods */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Chart 1: Sales Trend (2/3 width) */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 xl:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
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

        {/* Chart 2: Payment Methods Breakdown (1/3 width) */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex flex-col justify-between min-w-0">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-divider/70">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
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

      {/* Row 2: Sales by Category (Vertical Bar) & Top Products / Shops (Horizontal Bar) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 3: Sales by Category */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Sales by Category
            </h2>
            <span className="text-xs text-ink-muted">Net revenue ({currency})</span>
          </div>

          <div className="h-52 sm:h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.7} />
                <XAxis
                  dataKey="category"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#4B5563', fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickFormatter={(val: number) =>
                    val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`
                  }
                />
                <Tooltip
                  cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload as {
                        category: string
                        revenue: number
                        units: number
                      }
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                          <p className="font-semibold text-ink">{d.category}</p>
                          <p className="mt-1 text-ink tabular-nums">
                            {currency} {formatMoney(d.revenue)}
                          </p>
                          <p className="text-ink-muted tabular-nums">
                            {d.units} {d.units === 1 ? 'unit' : 'units'} sold
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar
                  dataKey="revenue"
                  fill="var(--color-primary, #6B336F)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Top Products / Shop Share (Donut Chart) */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              {breakdownView === 'products' ? 'Top Products' : 'Sales by Shop'}
            </h2>

            <div className="inline-flex items-center rounded-lg bg-app p-0.5 border border-divider">
              <button
                type="button"
                onClick={() => setBreakdownView('products')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  breakdownView === 'products'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Products
              </button>
              <button
                type="button"
                onClick={() => setBreakdownView('shops')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  breakdownView === 'shops'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Shops
              </button>
            </div>
          </div>

          {donutData.length === 0 ? (
            <div className="h-52 sm:h-56 flex items-center justify-center text-sm text-ink-muted">
              No sales recorded for this period.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 flex-1">
              <div className="relative h-48 w-48 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="revenue"
                      nameKey="fullName"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.fullName} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload as {
                            fullName: string
                            revenue: number
                            units: number
                            pct: number
                          }
                          return (
                            <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                              <p className="font-semibold text-ink">{d.fullName}</p>
                              <p className="mt-1 text-ink tabular-nums">
                                {currency} {formatMoney(d.revenue)} ({d.pct}%)
                              </p>
                              <p className="text-ink-muted tabular-nums">
                                {d.units}{' '}
                                {breakdownView === 'products'
                                  ? d.units === 1
                                    ? 'unit sold'
                                    : 'units sold'
                                  : d.units === 1
                                    ? 'sale'
                                    : 'sales'}
                              </p>
                            </div>
                          )
                        }
                        return null
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                    Total
                  </span>
                  <span className="font-heading text-sm font-bold text-ink tabular-nums truncate max-w-full">
                    {formatMoney(breakdownTotal)}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2.5 min-w-0">
                {donutData.map((item) => (
                  <div
                    key={item.fullName}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium text-ink truncate" title={item.fullName}>
                        {item.fullName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-semibold text-ink">
                        {currency} {formatMoney(item.revenue)}
                      </span>
                      <span className="w-10 text-right text-ink-muted">{item.pct}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default DashboardCharts
