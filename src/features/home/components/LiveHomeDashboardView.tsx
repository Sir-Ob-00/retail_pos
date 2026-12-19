import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  BarChart3Icon,
  BoxesIcon,
  BuildingIcon,
  ReceiptIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  UsersIcon,
} from '../../../shared/ui/icons'
import { AuthContext } from '../../auth/context/authContextDef'
import { DashboardActivityTable } from './DashboardActivityTable'
import {
  formatMinorCurrency,
  getBusinessBranchPerformance,
  getBusinessCustomerInsights,
  getBusinessDashboardOverview,
  getBusinessExpenseVsSales,
  getBusinessSalesTrend,
  getBusinessTenderSummary,
  getBusinessTopProducts,
  type DashboardRangePreset,
  type LiveBranchPerformanceResponse,
  type LiveCustomerInsightsResponse,
  type LiveDashboardOverview,
  type LiveExpenseVsSalesResponse,
  type LiveSalesTrendResponse,
  type LiveTenderSummaryResponse,
  type LiveTopProductsResponse,
} from '../api/dashboardApi'

const RANGE_OPTIONS: { value: DashboardRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: '30days', label: 'Last 30 Days' },
  { value: 'mtd', label: 'Month to Date' },
  { value: 'custom', label: 'Custom' },
]

function formatDelta(pct: number | null | undefined): string | null {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct.toFixed(1)}%`
}

function labelMethod(method: string): string {
  return method.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function daysAgoIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export function LiveHomeDashboardView() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token || ''
  const activeBusiness = auth?.session?.activeBusiness
  const businessId = activeBusiness?.businessId || ''
  const currency = activeBusiness?.currency || 'GHS'
  const branches = useMemo(() => activeBusiness?.branches ?? [], [activeBusiness?.branches])

  const [branchId, setBranchId] = useState<string>('all')
  const [range, setRange] = useState<DashboardRangePreset>('7days')
  const [dateFrom, setDateFrom] = useState<string>(() => daysAgoIso(6))
  const [dateTo, setDateTo] = useState<string>(() => todayIso())
  const [topSortBy, setTopSortBy] = useState<'revenue' | 'units'>('revenue')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [overview, setOverview] = useState<LiveDashboardOverview | null>(null)
  const [trend, setTrend] = useState<LiveSalesTrendResponse | null>(null)
  const [tenders, setTenders] = useState<LiveTenderSummaryResponse | null>(null)
  const [topProducts, setTopProducts] = useState<LiveTopProductsResponse | null>(null)
  const [branchPerf, setBranchPerf] = useState<LiveBranchPerformanceResponse | null>(null)
  const [expenseVsSales, setExpenseVsSales] = useState<LiveExpenseVsSalesResponse | null>(null)
  const [customerInsights, setCustomerInsights] = useState<LiveCustomerInsightsResponse | null>(
    null,
  )

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      if (!token || !businessId || businessId === 'unassigned') return
      if (range === 'custom' && (!dateFrom || !dateTo || dateFrom > dateTo)) {
        setError('Please select a valid custom date range.')
        return
      }
      setLoading(true)
      setError(null)
      const params = {
        branchId,
        range,
        dateFrom: range === 'custom' ? dateFrom : undefined,
        dateTo: range === 'custom' ? dateTo : undefined,
        signal,
      }
      try {
        const [ov, tr, tn, tp, bp, evs, ci] = await Promise.all([
          getBusinessDashboardOverview(token, businessId, params),
          getBusinessSalesTrend(token, businessId, params),
          getBusinessTenderSummary(token, businessId, params),
          getBusinessTopProducts(token, businessId, {
            ...params,
            sortBy: topSortBy,
            limit: 8,
          }),
          getBusinessBranchPerformance(token, businessId, params),
          getBusinessExpenseVsSales(token, businessId, params),
          getBusinessCustomerInsights(token, businessId, params),
        ])
        setOverview(ov)
        setTrend(tr)
        setTenders(tn)
        setTopProducts(tp)
        setBranchPerf(bp)
        setExpenseVsSales(evs)
        setCustomerInsights(ci)
      } catch (err) {
        if (signal?.aborted) return
        setError(extractErrorMessage(err, 'Could not load live dashboard analytics.'))
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [token, businessId, branchId, range, dateFrom, dateTo, topSortBy],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadDashboard(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadDashboard])

  const trendChartData = useMemo(
    () =>
      (trend?.buckets ?? []).map((b) => ({
        label: b.bucket,
        netSales: Number((b.netSalesMinor / 100).toFixed(2)),
        orders: b.orders,
      })),
    [trend],
  )

  const expenseChartData = useMemo(
    () =>
      (expenseVsSales?.days ?? []).map((d) => ({
        date: d.date.slice(5),
        sales: Number((d.netSalesMinor / 100).toFixed(2)),
        expenses:
          d.operatingExpensesMinor !== null
            ? Number((d.operatingExpensesMinor / 100).toFixed(2))
            : 0,
      })),
    [expenseVsSales],
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Sales Dashboard
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {overview?.applied
              ? `${overview.applied.dateFrom} to ${overview.applied.dateTo} · ${overview.applied.timezone}`
              : 'Live performance overview across sales, inventory, and branches'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            aria-label="Filter dashboard by branch"
            className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
          >
            <option value="all">All Permitted Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={range}
            onChange={(e) => setRange(e.target.value as DashboardRangePreset)}
            aria-label="Select date range"
            className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {range === 'custom' && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Start date"
                className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="End date"
                className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </>
          )}

          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>{loading ? 'Loading…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <Alert variant="danger" className="text-sm">
          {error}
        </Alert>
      )}

      {/* Attention Banner */}
      {overview &&
        (overview.attention.openExceptions > 0 ||
          overview.stock.lowStockAlerts > 0 ||
          overview.stock.negativeStockAlerts > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <div className="flex items-center gap-2 flex-wrap">
              <AlertTriangleIcon className="h-4 w-4 text-amber-700 shrink-0" />
              <span className="font-semibold">Needs attention:</span>
              {overview.stock.lowStockAlerts > 0 && (
                <span>{overview.stock.lowStockAlerts} low-stock alert(s)</span>
              )}
              {overview.stock.negativeStockAlerts > 0 && (
                <span>· {overview.stock.negativeStockAlerts} negative-stock item(s)</span>
              )}
              {overview.attention.openExceptions > 0 && (
                <span>· {overview.attention.openExceptions} open sync exception(s)</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Link to="/inventory" className="font-semibold underline">
                View Inventory
              </Link>
              <Link to="/reports" className="font-semibold underline">
                Full Reports
              </Link>
            </div>
          </div>
        )}

      {/* KPI Cards */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Net Sales',
              value: formatMinorCurrency(overview.figures.netSalesMinor, currency),
              sub: `Gross ${formatMinorCurrency(overview.figures.grossSalesMinor, currency)}`,
              delta: overview.changePercent.netSalesMinor,
              Icon: BarChart3Icon,
            },
            {
              label: 'Transactions',
              value: overview.figures.transactions.toLocaleString('en-US'),
              sub: `Avg sale ${formatMinorCurrency(overview.figures.averageSaleMinor, currency)}`,
              delta: overview.changePercent.transactions,
              Icon: ReceiptIcon,
            },
            {
              label: 'Gross Profit',
              value: formatMinorCurrency(overview.figures.grossProfitMinor, currency),
              sub: overview.figures.costComplete
                ? `COGS ${formatMinorCurrency(overview.figures.costOfGoodsMinor, currency)}`
                : 'Some products missing cost price',
              delta: overview.changePercent.grossProfitMinor,
              Icon: TrendingUpIcon,
            },
            {
              label: 'Stock Value',
              value: formatMinorCurrency(overview.stock.valueMinor, currency),
              sub: `${overview.figures.refundCount} refund(s) · ${formatMinorCurrency(overview.figures.refundsMinor, currency)}`,
              delta: null,
              Icon: BoxesIcon,
            },
          ].map(({ label, value, sub, delta, Icon }) => {
            const deltaText = formatDelta(delta)
            const positive = (delta ?? 0) >= 0
            return (
              <div
                key={label}
                className="rounded-xl border border-divider bg-surface p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="font-medium">{label}</span>
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <div className="text-xl font-bold text-ink">{value}</div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-ink-muted truncate">{sub}</span>
                  {deltaText && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
                        positive ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {positive ? (
                        <TrendingUpIcon className="h-3 w-3" />
                      ) : (
                        <TrendingDownIcon className="h-3 w-3" />
                      )}
                      {deltaText}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Charts Row: Sales Trend + Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Sales Trend */}
        <div className="lg:col-span-2 rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-sm font-bold text-ink">Sales Trend</h2>
              <p className="text-xs text-ink-muted">Net sales ({currency}) across the selected range</p>
            </div>
          </div>

          {trendChartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-ink-muted">
              No sales recorded in this period.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="netSales"
                    name={`Net Sales (${currency})`}
                    stroke="var(--color-primary, #0f766e)"
                    fill="var(--color-primary, #0f766e)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Payment Methods (Tender Summary) */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-sm font-bold text-ink">Payment Methods</h2>
              <p className="text-xs text-ink-muted">
                Gross collected:{' '}
                {formatMinorCurrency(tenders?.grossCollectionsMinor ?? 0, currency)}
              </p>
            </div>
          </div>

          {(tenders?.methods ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              No payment tenders recorded in this period.
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {(tenders?.methods ?? []).map((m) => (
                <div key={m.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">{labelMethod(m.method)}</span>
                    <span className="font-semibold text-ink">
                      {formatMinorCurrency(m.netCollectedMinor, currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, Math.max(0, m.sharePercent))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-ink-muted">
                    <span>
                      {m.receipts} receipt(s) · {m.sharePercent.toFixed(1)}%
                    </span>
                    {m.refundCount > 0 && (
                      <span className="text-rose-700">
                        -{formatMinorCurrency(m.refundedMinor, currency)} refunded
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tables Row: Top Products + Branch Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Products */}
        <div className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-ink">Top Products</h2>
            <div className="inline-flex rounded-lg border border-divider bg-app p-0.5 text-[11px]">
              {(['revenue', 'units'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTopSortBy(mode)}
                  className={`rounded-md px-2.5 py-1 font-semibold capitalize transition cursor-pointer ${
                    topSortBy === mode
                      ? 'bg-primary text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  By {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">Net Units</th>
                  <th className="px-4 py-2.5 text-right">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {(topProducts?.products ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-ink-muted">
                      No product sales in this period.
                    </td>
                  </tr>
                ) : (
                  (topProducts?.products ?? []).map((p) => (
                    <tr key={p.productId} className="hover:bg-app/40">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-ink">{p.name}</div>
                        <div className="text-[11px] text-ink-muted">{p.sku}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-ink">
                        {p.netUnits}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-ink">
                        {formatMinorCurrency(p.netRevenueMinor, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Branch Performance */}
        <div className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-divider">
            <div className="flex items-center gap-2">
              <BuildingIcon className="h-4 w-4 text-primary" />
              <h2 className="font-heading text-sm font-bold text-ink">Branch Performance</h2>
            </div>
            <span className="text-xs font-semibold text-ink-muted">
              {formatMinorCurrency(branchPerf?.totalNetSalesMinor ?? 0, currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                  <th className="px-4 py-2.5 text-right">Net Sales</th>
                  <th className="px-4 py-2.5 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {(branchPerf?.branches ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-ink-muted">
                      No branch activity in this period.
                    </td>
                  </tr>
                ) : (
                  (branchPerf?.branches ?? []).map((b) => (
                    <tr key={b.id} className="hover:bg-app/40">
                      <td className="px-4 py-2.5 font-semibold text-ink">{b.name}</td>
                      <td className="px-4 py-2.5 text-right text-ink">{b.orders}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-ink">
                        {formatMinorCurrency(b.netSalesMinor, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">
                        {b.revenueSharePercent.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Row: Expense vs Sales + Customer Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Expense vs Sales */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-sm font-bold text-ink">Expenses vs Sales</h2>
              <p className="text-xs text-ink-muted">
                {expenseVsSales?.expensesTracked
                  ? 'Daily net sales compared against operating expenses'
                  : 'Operating expenses are not yet tracked — showing daily net sales'}
              </p>
            </div>
          </div>

          {expenseChartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-ink-muted">
              No daily series available for this period.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="sales"
                    name={`Net Sales (${currency})`}
                    fill="var(--color-primary, #0f766e)"
                    radius={[4, 4, 0, 0]}
                  />
                  {expenseVsSales?.expensesTracked && (
                    <Bar
                      dataKey="expenses"
                      name={`Expenses (${currency})`}
                      fill="#e11d48"
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Customer Insights */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UsersIcon className="h-4 w-4 text-primary" />
              <h2 className="font-heading text-sm font-bold text-ink">Customer Insights</h2>
            </div>
            <span className="text-[11px] font-medium text-ink-muted">
              {customerInsights?.customersTracked ? 'Tracked' : 'Walk-in mode'}
            </span>
          </div>

          <div className="space-y-2.5">
            {(customerInsights?.revenueMix ?? []).map((seg) => (
              <div
                key={seg.segment}
                className="flex items-center justify-between rounded-lg border border-divider/70 bg-app/40 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-ink">{labelMethod(seg.segment)}</div>
                  <div className="text-[11px] text-ink-muted">
                    {seg.receipts} receipt(s) · {seg.sharePercent.toFixed(1)}% of net sales
                  </div>
                </div>
                <div className="font-bold text-ink">
                  {formatMinorCurrency(seg.netSalesMinor, currency)}
                </div>
              </div>
            ))}
          </div>

          {(customerInsights?.topCustomers ?? []).length > 0 ? (
            <div className="pt-2 border-t border-divider/70 space-y-1.5 text-xs">
              <div className="font-semibold text-ink">Top Customers</div>
              {(customerInsights?.topCustomers ?? []).map((c, idx) => (
                <div key={c.id || idx} className="flex items-center justify-between">
                  <span className="text-ink">{c.name || 'Customer'}</span>
                  <span className="font-semibold text-ink">
                    {formatMinorCurrency(c.netSalesMinor ?? 0, currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted pt-1">
              Customer profiles are not recorded yet; all receipts are currently counted as
              walk-in sales.
            </p>
          )}
        </div>
      </div>

      {(activeBusiness?.role === 'business_owner' || activeBusiness?.role === 'branch_manager') && (
        <DashboardActivityTable
          token={token}
          businessId={businessId}
          branchId={branchId === 'all' ? undefined : branchId}
          currency={currency}
        />
      )}
    </div>
  )
}
