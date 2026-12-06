import { useMemo } from 'react'
import {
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
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useDemoReport, type DemoReportResult } from '../../demo/context/useDemoReport'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

const CUSTOMER_BAR_PALETTE = [
  'var(--color-primary, #6B336F)',
  '#2563EB', // Royal Blue
  '#0D9488', // Teal
  '#D97706', // Amber
  '#E11D48', // Rose
]

export interface DashboardCustomerSectionProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
  report?: DemoReportResult
}

function DashboardCustomerContent({
  currency,
  report,
}: {
  currency: string
  report: DemoReportResult
}) {
  const { customers = [] } = useWorkspaceData()

  const topCustomersChart = useMemo(() => {
    return customers
      .map((customer) => {
        const cleanPhone = customer.phone?.replace(/\s+/g, '')
        const matchingSales = report.sales.filter((s) => {
          if (s.customerName && s.customerName.toLowerCase() === customer.name.toLowerCase()) {
            return true
          }
          if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
            return true
          }
          return false
        })
        const spend = matchingSales.reduce(
          (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
          0,
        )
        return {
          label: customer.name.length > 18 ? `${customer.name.slice(0, 17)}…` : customer.name,
          fullName: customer.name,
          company: customer.company || 'Individual',
          spend,
          orders: matchingSales.length,
        }
      })
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5)
  }, [customers, report.sales])

  const customerMix = useMemo(() => {
    let registeredRev = 0
    let registeredCount = 0
    let walkInRev = 0
    let walkInCount = 0

    for (const sale of report.sales) {
      const net = Math.max(0, sale.totalAmount - sale.refundedAmount)
      if (sale.customerName || sale.customerPhone) {
        registeredRev += net
        registeredCount += 1
      } else {
        walkInRev += net
        walkInCount += 1
      }
    }

    const total = registeredRev + walkInRev
    return {
      total,
      slices: [
        {
          name: 'Registered Customers',
          revenue: registeredRev,
          orders: registeredCount,
          pct: total > 0 ? Number(((registeredRev / total) * 100).toFixed(1)) : 0,
          color: 'var(--color-primary, #6B336F)',
        },
        {
          name: 'Walk-in Customers',
          revenue: walkInRev,
          orders: walkInCount,
          pct: total > 0 ? Number(((walkInRev / total) * 100).toFixed(1)) : 0,
          color: '#94A3B8',
        },
      ],
    }
  }, [report.sales])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Chart 1: Top Customers by Spend */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
        <div className="flex items-baseline justify-between gap-2 mb-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Top Customers by Spend
          </h2>
          <span className="text-xs text-ink-muted">Net spend ({currency})</span>
        </div>

        {topCustomersChart.every((c) => c.spend === 0) ? (
          <div className="h-52 flex items-center justify-center text-sm text-ink-muted">
            No linked customer purchases in this period.
          </div>
        ) : (
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topCustomersChart}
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
                    val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`
                  }
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  width={126}
                  tick={{ fill: '#374151', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(107, 51, 111, 0.05)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload as {
                        fullName: string
                        company: string
                        spend: number
                        orders: number
                      }
                      return (
                        <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                          <p className="font-semibold text-ink">{d.fullName}</p>
                          <p className="text-[11px] text-ink-muted">{d.company}</p>
                          <p className="mt-1 font-semibold text-ink tabular-nums">
                            {currency} {formatMoney(d.spend)}
                          </p>
                          <p className="text-ink-muted tabular-nums">
                            {d.orders} {d.orders === 1 ? 'order' : 'orders'}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar dataKey="spend" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {topCustomersChart.map((entry, idx) => (
                    <Cell
                      key={entry.fullName}
                      fill={CUSTOMER_BAR_PALETTE[idx % CUSTOMER_BAR_PALETTE.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Chart 2: Customer Mix (Registered vs Walk-in) */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0 flex flex-col justify-between">
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Customer Revenue Mix
          </h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {currency} {formatMoney(customerMix.total)}
          </span>
        </div>

        {customerMix.total === 0 ? (
          <div className="h-52 flex items-center justify-center text-sm text-ink-muted">
            No sales recorded for this period.
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-5 flex-1">
            <div className="relative h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={customerMix.slices}
                    dataKey="revenue"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={74}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {customerMix.slices.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload as {
                          name: string
                          revenue: number
                          orders: number
                          pct: number
                        }
                        return (
                          <div className="rounded-lg border border-divider bg-surface px-3 py-2 shadow-sm text-xs">
                            <p className="font-semibold text-ink">{d.name}</p>
                            <p className="mt-1 text-ink tabular-nums">
                              {currency} {formatMoney(d.revenue)} ({d.pct}%)
                            </p>
                            <p className="text-ink-muted tabular-nums">
                              {d.orders} {d.orders === 1 ? 'receipt' : 'receipts'}
                            </p>
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-heading text-base font-extrabold text-ink tabular-nums">
                  {customerMix.slices[0].pct}%
                </span>
                <span className="text-[10px] font-medium text-ink-muted">Registered</span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-3 min-w-0">
              {customerMix.slices.map((slice) => (
                <div
                  key={slice.name}
                  className="rounded-lg border border-divider/70 bg-app/35 px-3.5 py-2.5 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-ink">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      {slice.name}
                    </span>
                    <span className="font-bold text-ink tabular-nums">{slice.pct}%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                    <span>
                      {slice.orders} {slice.orders === 1 ? 'receipt' : 'receipts'}
                    </span>
                    <span className="font-medium text-ink">
                      {currency} {formatMoney(slice.revenue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function DashboardCustomerAuto(props: DashboardCustomerSectionProps) {
  const report = useDemoReport(
    props.selectedBranchId,
    props.datePreset,
    props.customStartDate,
    props.customEndDate,
  )
  return <DashboardCustomerContent currency={props.currency} report={report} />
}

export function DashboardCustomerSection(props: DashboardCustomerSectionProps) {
  if (props.report) {
    return <DashboardCustomerContent currency={props.currency} report={props.report} />
  }
  return <DashboardCustomerAuto {...props} />
}

export default DashboardCustomerSection
