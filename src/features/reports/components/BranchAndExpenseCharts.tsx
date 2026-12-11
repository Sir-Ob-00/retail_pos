import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3Icon, StoreIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'
import {
  formatChartTick,
  type BranchChartRow,
  type ExpenseVsSalesPoint,
} from '../lib/reportHelpers'

const BRANCH_PALETTE = [
  'var(--color-primary, #6B336F)',
  '#2563EB', // Royal Blue
  '#0D9488', // Teal
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#059669', // Emerald
]

export interface BranchAndExpenseChartsProps {
  currency: string
  branchData: BranchChartRow[]
  expenseVsSalesData: ExpenseVsSalesPoint[]
  headerStyle?: 'band' | 'clean'
}

export function BranchAndExpenseCharts({
  currency,
  branchData,
  expenseVsSalesData,
  headerStyle = 'band',
}: BranchAndExpenseChartsProps) {
  const [branchMode, setBranchMode] = useState<'comparison' | 'sales'>('comparison')

  const totalSales = expenseVsSalesData.reduce((s, p) => s + p.sales, 0)
  const totalExpenses = expenseVsSalesData.reduce((s, p) => s + p.expenses, 0)
  const netResult = totalSales - totalExpenses
  const hasBranchActivity = branchData.some((b) => b.netSales > 0 || b.expenses > 0)
  const hasSeriesActivity = expenseVsSalesData.length > 0

  const isBand = headerStyle === 'band'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
      {/* Chart 1: Branches Performance Chart */}
      <section
        className={`rounded-xl border border-divider bg-surface min-w-0 ${
          isBand ? 'overflow-hidden' : 'p-4 sm:p-5'
        }`}
      >
        <div
          className={
            isBand
              ? 'flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider'
              : 'flex flex-wrap items-center justify-between gap-2 mb-4'
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            {isBand && <StoreIcon className="h-4 w-4 text-primary shrink-0" />}
            <h2 className="font-heading text-sm sm:text-base font-bold text-black truncate">
              Branches Performance
            </h2>
          </div>

          <div className="inline-flex items-center rounded-lg bg-app p-0.5 border border-divider shrink-0">
            <button
              type="button"
              onClick={() => setBranchMode('comparison')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                branchMode === 'comparison'
                  ? 'bg-surface text-primary shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Sales vs Exp.
            </button>
            <button
              type="button"
              onClick={() => setBranchMode('sales')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                branchMode === 'sales'
                  ? 'bg-surface text-primary shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Net Sales
            </button>
          </div>
        </div>

        <div className={isBand ? 'p-4 sm:p-5' : ''}>
          {!hasBranchActivity ? (
            <div className="h-56 flex flex-col items-center justify-center text-center gap-1.5">
              <StoreIcon className="h-6 w-6 text-ink-muted/70" />
              <p className="text-sm font-semibold text-ink">No branch activity in this period</p>
              <p className="text-xs text-ink-muted">
                Sales and expenses per branch will compare side-by-side here.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={branchData}
                  margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                    opacity={0.7}
                  />
                  <XAxis
                    dataKey="shortName"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#4B5563', fontSize: 11 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tick={{ fill: '#6B7280', fontSize: 11 }}
                    tickFormatter={formatChartTick}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null
                      const row = payload[0].payload as BranchChartRow
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2.5 shadow-sm text-xs space-y-1">
                          <p className="font-semibold text-ink">{row.branchName}</p>
                          <p className="text-ink tabular-nums">
                            Net Sales:{' '}
                            <strong className="text-primary">
                              {currency} {formatMoney(row.netSales)}
                            </strong>{' '}
                            <span className="text-ink-muted">({row.share}%)</span>
                          </p>
                          <p className="text-ink tabular-nums">
                            Expenses:{' '}
                            <strong className="text-rose-700">
                              {currency} {formatMoney(row.expenses)}
                            </strong>
                          </p>
                          <p className="text-ink tabular-nums pt-0.5 border-t border-divider/60">
                            Net Result:{' '}
                            <strong
                              className={row.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}
                            >
                              {row.profit < 0 ? '-' : ''}
                              {currency} {formatMoney(Math.abs(row.profit))}
                            </strong>
                          </p>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            {row.orders} {row.orders === 1 ? 'sale' : 'sales'}
                          </p>
                        </div>
                      )
                    }}
                  />
                  {branchMode === 'comparison' ? (
                    <>
                      <Legend
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }}
                      />
                      <Bar
                        dataKey="netSales"
                        name="Net Sales"
                        fill="var(--color-primary, #6B336F)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                      <Bar
                        dataKey="expenses"
                        name="Expenses"
                        fill="#E11D48"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    </>
                  ) : (
                    <Bar
                      dataKey="netSales"
                      name="Net Sales"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    >
                      {branchData.map((entry, idx) => (
                        <Cell
                          key={entry.branchId}
                          fill={BRANCH_PALETTE[idx % BRANCH_PALETTE.length]}
                        />
                      ))}
                    </Bar>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Chart 2: Expenses vs. Sales Chart */}
      <section
        className={`rounded-xl border border-divider bg-surface min-w-0 ${
          isBand ? 'overflow-hidden' : 'p-4 sm:p-5'
        }`}
      >
        <div
          className={
            isBand
              ? 'flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider'
              : 'flex flex-wrap items-center justify-between gap-2 mb-4'
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            {isBand && <BarChart3Icon className="h-4 w-4 text-primary shrink-0" />}
            <h2 className="font-heading text-sm sm:text-base font-bold text-black truncate">
              Expenses vs. Sales
            </h2>
          </div>

          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums border ${
              netResult >= 0
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                : 'bg-rose-50 text-rose-700 border-rose-200/80'
            }`}
          >
            Net {netResult >= 0 ? '+' : '-'}
            {currency} {formatMoney(Math.abs(netResult))}
          </span>
        </div>

        <div className={isBand ? 'p-4 sm:p-5' : ''}>
          {!hasSeriesActivity ? (
            <div className="h-56 flex flex-col items-center justify-center text-center gap-1.5">
              <BarChart3Icon className="h-6 w-6 text-ink-muted/70" />
              <p className="text-sm font-semibold text-ink">No sales or expenses in this period</p>
              <p className="text-xs text-ink-muted">
                Daily net sales and recorded shop expenses will compare side-by-side here.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={expenseVsSalesData}
                  margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                    opacity={0.7}
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#4B5563', fontSize: 11 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tick={{ fill: '#6B7280', fontSize: 11 }}
                    tickFormatter={formatChartTick}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null
                      const pt = payload[0].payload as ExpenseVsSalesPoint
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2.5 shadow-sm text-xs space-y-1">
                          <p className="font-semibold text-ink">
                            {pt.label} <span className="font-mono text-[10px] text-ink-muted">({pt.date})</span>
                          </p>
                          <p className="text-ink tabular-nums">
                            Net Sales:{' '}
                            <strong className="text-primary">
                              {currency} {formatMoney(pt.sales)}
                            </strong>
                          </p>
                          <p className="text-ink tabular-nums">
                            Expenses:{' '}
                            <strong className="text-rose-700">
                              {currency} {formatMoney(pt.expenses)}
                            </strong>
                          </p>
                          <p className="text-ink tabular-nums pt-0.5 border-t border-divider/60">
                            Net Result:{' '}
                            <strong
                              className={pt.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}
                            >
                              {pt.profit < 0 ? '-' : ''}
                              {currency} {formatMoney(Math.abs(pt.profit))}
                            </strong>
                          </p>
                        </div>
                      )
                    }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }}
                  />
                  <Bar
                    dataKey="sales"
                    name="Net Sales"
                    fill="var(--color-primary, #6B336F)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#E11D48"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
