import { useMemo, useState } from 'react'
import { Link } from 'react-router'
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
import { TablePagination } from '../../../shared/ui/TablePagination'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardCustomerSectionProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
  customStartDate?: string
  customEndDate?: string
}

export function DashboardCustomerSection({
  currency,
  selectedBranchId,
  datePreset,
  customStartDate,
  customEndDate,
}: DashboardCustomerSectionProps) {
  const { customers } = useWorkspaceData()
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 5

  // Enrich registered customers with live spend & order stats from the active report window
  const customerRows = useMemo(() => {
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
        const items = matchingSales.reduce(
          (sum, s) =>
            sum + s.lines.reduce((ls, l) => ls + Math.max(0, l.quantity - l.refundedQty), 0),
          0,
        )
        const lastSale = matchingSales[0]
        return {
          ...customer,
          orders: matchingSales.length,
          items,
          spend,
          lastPurchase: lastSale ? `${lastSale.dateLabel}, ${lastSale.time}` : '—',
        }
      })
      .sort((a, b) => b.spend - a.spend)
  }, [customers, report.sales])

  // Top customers chart data (horizontal bar chart)
  const topCustomersChart = useMemo(
    () =>
      customerRows.slice(0, 5).map((c) => ({
        label: c.name.length > 18 ? `${c.name.slice(0, 17)}…` : c.name,
        fullName: c.name,
        company: c.company || 'Individual',
        spend: c.spend,
        orders: c.orders,
      })),
    [customerRows],
  )

  // Customer Mix chart data (Registered vs Walk-in revenue share)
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

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(customerRows.length / pageSize)))
  const paginatedCustomers = customerRows.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      {/* Row 1: Two Customer Charts */}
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
                  <Bar
                    dataKey="spend"
                    fill="var(--color-primary, #6B336F)"
                    radius={[0, 6, 6, 0]}
                    maxBarSize={24}
                  />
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

      {/* Row 2: Customers Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
          <div className="flex items-baseline gap-2">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">Customers</h2>
            <span className="text-xs text-ink-muted tabular-nums">{customerRows.length}</span>
          </div>
          <Link to="/customers" className="text-xs font-medium text-primary hover:underline">
            View all
          </Link>
        </div>

        <div className="overflow-x-auto">
          {paginatedCustomers.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">No customers saved yet.</p>
          ) : (
            <table className="w-full min-w-[660px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-center">Orders</th>
                  <th className="px-3 py-2.5 text-center">Items</th>
                  <th className="px-3 py-2.5 text-right">Total Spent</th>
                  <th className="px-3 py-2.5">Last Purchase</th>
                  <th className="px-4 py-2.5 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-2.5">
                      <Link
                        to={`/customers/${c.id}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {c.name}
                      </Link>
                      <div className="text-[11px] text-ink-muted">
                        {c.company || c.phone || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          c.company
                            ? 'bg-selected/60 text-primary border border-primary/20'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {c.company ? 'Business' : 'Individual'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-ink tabular-nums">
                      {c.orders}
                    </td>
                    <td className="px-3 py-2.5 text-center text-ink-muted tabular-nums">
                      {c.items}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(c.spend)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-muted whitespace-nowrap">
                      {c.lastPurchase}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <Link
                        to={`/customers/${c.id}`}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {customerRows.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={customerRows.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            itemLabel="customers"
          />
        )}
      </section>
    </div>
  )
}

export default DashboardCustomerSection
