import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import { useDemoReport, type DemoReportResult } from '../../demo/context/useDemoReport'
import { BranchAndExpenseCharts } from '../../reports/components/BranchAndExpenseCharts'
import { buildExpenseVsSalesSeries, summarizeByBranch } from '../../reports/lib/reportHelpers'
import { formatMoney } from '../../sales/data/mockSales'
import { buildSalesTrendSeries } from '../lib/dashboardHelpers'
import type { DatePreset } from './DashboardFilterBar'

const BAR_PALETTE = [
  'var(--color-primary, #6B336F)',
  '#2563EB', // Royal Blue
  '#0D9488', // Teal
  '#D97706', // Amber
  '#E11D48', // Rose
  '#7C3AED', // Violet
]

export interface DashboardChartsProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
  report?: DemoReportResult
}

function DashboardChartsContent({
  currency,
  selectedBranchId,
  datePreset,
  report,
}: {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  report: DemoReportResult
}) {
  const [metricView, setMetricView] = useState<'revenue' | 'orders'>('revenue')
  const [productMetric, setProductMetric] = useState<'revenue' | 'units'>('revenue')

  const { session } = useAuth()
  const { expenses = [], branches: wsBranches = [] } = useWorkspaceData()
  const sessionBranches = session?.activeBusiness.branches

  const branchChartData = useMemo(() => {
    const activeBranches =
      wsBranches.length > 0
        ? wsBranches.map((b) => ({ id: b.id, name: b.name }))
        : (sessionBranches || []).map((b) => ({ id: b.id, name: b.name }))
    return summarizeByBranch(
      report.sales,
      report.refunds,
      expenses,
      activeBranches,
      report.range,
      selectedBranchId,
    )
  }, [
    wsBranches,
    sessionBranches,
    report.sales,
    report.refunds,
    expenses,
    report.range,
    selectedBranchId,
  ])

  const expenseVsSalesData = useMemo(
    () => buildExpenseVsSalesSeries(report.days, expenses, report.range, selectedBranchId),
    [report.days, expenses, report.range, selectedBranchId],
  )

  const hourly = datePreset === 'today' || datePreset === 'yesterday'
  const chartData = useMemo(() => buildSalesTrendSeries(report, hourly), [report, hourly])

  // Payment Methods data
  const collected = report.sales.reduce((sum, sale) => sum + sale.totalAmount, 0)
  const tenderRows = [
    { name: 'Cash', barClass: 'bg-primary' },
    { name: 'Mobile Money', barClass: 'bg-sky-600' },
    { name: 'Card', barClass: 'bg-emerald-600' },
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

  // Chart 3: Revenue by Category (Dynamic — includes custom categories automatically)
  const knownCategories = new Set<string>(report.categories.map((c) => c.category))
  for (const product of report.state.products) {
    if (product.category) knownCategories.add(product.category)
  }
  const categoryData = [...knownCategories]
    .map((cat) => {
      const found = report.categories.find((c) => c.category === cat)
      return {
        category: cat,
        revenue: found ? Math.max(0, found.revenue) : 0,
        units: found ? found.units : 0,
      }
    })
    .sort((a, b) => b.revenue - a.revenue || a.category.localeCompare(b.category))
    .slice(0, 6)

  // Chart 4: Top Products (Revenue | Units)
  const topProductsData = useMemo(() => {
    const productTotals = new Map<
      string,
      { label: string; fullName: string; revenue: number; units: number }
    >()
    for (const sale of report.sales) {
      for (const line of sale.lines) {
        const netQty = Math.max(0, line.quantity - line.refundedQty)
        if (netQty <= 0) continue
        const lineRev = netQty * line.unitPrice
        const existing = productTotals.get(line.productId)
        const shortLabel = line.name.length > 20 ? `${line.name.slice(0, 19)}…` : line.name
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
    return [...productTotals.values()]
      .sort((a, b) =>
        productMetric === 'revenue'
          ? b.revenue - a.revenue || b.units - a.units
          : b.units - a.units || b.revenue - a.revenue,
      )
      .slice(0, 5)
  }, [report.sales, productMetric])

  return (
    <div className="space-y-4">
      {/* Row 1: Sales Trend (Area Chart) & Payment Methods */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Chart 1: Sales Trend (2/3 width) */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 xl:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">Sales Trend</h2>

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

          {chartData.length === 0 ? (
            <div className="h-52 sm:h-56 flex items-center justify-center text-sm text-ink-muted">
              No sales recorded for the selected period.
            </div>
          ) : (
            <div className="h-52 sm:h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ownerSalesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="var(--color-primary, #6B336F)"
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="100%"
                        stopColor="var(--color-primary, #6B336F)"
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                    opacity={0.7}
                  />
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
          )}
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

      {/* Row 2: Sales by Category (Vertical Bar) & Top Products (Revenue | Units) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 3: Sales by Category */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Sales by Category
            </h2>
            <span className="text-xs text-ink-muted">Net revenue ({currency})</span>
          </div>

          {categoryData.length === 0 ? (
            <div className="h-52 sm:h-56 flex items-center justify-center text-sm text-ink-muted">
              No category sales recorded for this period.
            </div>
          ) : (
            <div className="h-52 sm:h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                    opacity={0.7}
                  />
                  <XAxis
                    dataKey="category"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#4B5563', fontSize: 11 }}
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
                  <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {categoryData.map((entry, idx) => (
                      <Cell key={entry.category} fill={BAR_PALETTE[idx % BAR_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 4: Top Products (Revenue | Units) */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Top Products
            </h2>

            <div className="inline-flex items-center rounded-lg bg-app p-0.5 border border-divider">
              <button
                type="button"
                onClick={() => setProductMetric('revenue')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  productMetric === 'revenue'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Revenue
              </button>
              <button
                type="button"
                onClick={() => setProductMetric('units')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  productMetric === 'units'
                    ? 'bg-surface text-ink shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Units
              </button>
            </div>
          </div>

          {topProductsData.length === 0 ? (
            <div className="h-52 sm:h-56 flex items-center justify-center text-sm text-ink-muted">
              No product sales recorded for this period.
            </div>
          ) : (
            <div className="h-52 sm:h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topProductsData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#E5E7EB"
                    opacity={0.7}
                  />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#6B7280', fontSize: 11 }}
                    tickFormatter={(val: number) =>
                      productMetric === 'revenue' && val >= 1000
                        ? `${(val / 1000).toFixed(0)}k`
                        : `${val}`
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    width={136}
                    tick={{ fill: '#374151', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload as {
                          fullName: string
                          revenue: number
                          units: number
                        }
                        return (
                          <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                            <p className="font-semibold text-ink">{d.fullName}</p>
                            <p className="mt-1 font-semibold text-ink tabular-nums">
                              {currency} {formatMoney(d.revenue)}
                            </p>
                            <p className="text-ink-muted tabular-nums">
                              {d.units} {d.units === 1 ? 'unit sold' : 'units sold'}
                            </p>
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Bar
                    dataKey={productMetric === 'revenue' ? 'revenue' : 'units'}
                    radius={[0, 6, 6, 0]}
                    maxBarSize={26}
                  >
                    {topProductsData.map((entry, idx) => (
                      <Cell key={entry.fullName} fill={BAR_PALETTE[idx % BAR_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Branches Performance & Expenses vs. Sales */}
      <BranchAndExpenseCharts
        currency={currency}
        branchData={branchChartData}
        expenseVsSalesData={expenseVsSalesData}
        headerStyle="clean"
      />
    </div>
  )
}

function DashboardChartsAuto(props: DashboardChartsProps) {
  const report = useDemoReport(
    props.selectedBranchId,
    props.datePreset,
    props.customStartDate,
    props.customEndDate,
  )
  return (
    <DashboardChartsContent
      currency={props.currency}
      selectedBranchId={props.selectedBranchId}
      datePreset={props.datePreset}
      report={report}
    />
  )
}

export function DashboardCharts(props: DashboardChartsProps) {
  if (props.report) {
    return (
      <DashboardChartsContent
        currency={props.currency}
        selectedBranchId={props.selectedBranchId}
        datePreset={props.datePreset}
        report={props.report}
      />
    )
  }
  return <DashboardChartsAuto {...props} />
}

export default DashboardCharts
