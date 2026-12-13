import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { paymentExportRows, refundExportRows } from '../../../shared/lib/operationalExports'
import { Alert } from '../../../shared/ui/Alert'
import {
  BarChart3Icon,
  CalendarIcon,
  DownloadIcon,
  PrinterIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { businessDate, dateRange, downloadCsv, inRange, type Period } from '../../demo/lib/reporting'
import { expectedCash, roundCash } from '../../sales/context/shiftLedger'
import { useSales } from '../../sales/context/useSales'
import { formatMoney } from '../../sales/data/mockSales'
import { BranchAndExpenseCharts } from '../components/BranchAndExpenseCharts'
import { LiveReportsView } from '../components/LiveReportsView'
import {
  ReportTablesSection,
  type ReportShiftRow,
  type ReportTab,
} from '../components/ReportTablesSection'
import {
  buildExpenseVsSalesSeries,
  computePeriodDelta,
  formatChartTick,
  summarizeByBranch,
  summarizePaymentMethods,
  summarizeScopedExpenses,
} from '../lib/reportHelpers'

type ReportPeriodOption = 'today' | 'yesterday' | '7days' | '30days' | 'month' | 'custom'

export function ReportsPage() {
  const { session } = useAuth()
  const hasLiveSession = Boolean(
    session?.token &&
      session.activeBusiness.businessId &&
      session.activeBusiness.businessId !== 'unassigned',
  )
  return hasLiveSession ? (
    <LiveReportsView key={session?.activeBusiness.businessId} />
  ) : (
    <ReportsWorkspace key={session?.activeBusiness.businessId} />
  )
}

function ReportsWorkspace() {
  const { session } = useAuth()
  const { shifts: cashierShifts } = useSales()
  const { expenses = [], branches: wsBranches = [] } = useWorkspaceData()

  const timezone = session?.activeBusiness.timezone || 'Africa/Accra'
  const businessCurrency = session?.activeBusiness.currency || 'GHS'
  const businessId = session?.activeBusiness.businessId
  const sessionBranches = session?.activeBusiness.branches
  const defaultRange = useMemo(() => dateRange('7days', timezone), [timezone])

  const [currencySelection, setCurrencySelection] = useState('')
  const currency = currencySelection || businessCurrency
  const [branchFilter, setBranchFilter] = useState('all')
  const [period, setPeriod] = useState<ReportPeriodOption>('7days')
  const [customStart, setCustomStart] = useState(defaultRange.start)
  const [customEnd, setCustomEnd] = useState(defaultRange.end)
  const [activeTab, setActiveTab] = useState<ReportTab>('shifts')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [feedback, setFeedback] = useState<string | null>(null)

  const resolvedStart =
    period === 'custom' ? (customStart <= customEnd ? customStart : customEnd) : undefined
  const resolvedEnd =
    period === 'custom' ? (customStart <= customEnd ? customEnd : customStart) : undefined

  const report = useDemoReport(
    branchFilter,
    period as Period,
    resolvedStart,
    resolvedEnd,
    currency,
  )

  const canExport = can(session?.activeBusiness.role, 'export')
  const branches = sessionBranches || []

  const availableCurrencies = useMemo(() => {
    const codes = new Set<string>([businessCurrency])
    for (const s of report.state.sales) {
      if (s.currency) codes.add(s.currency)
    }
    for (const s of cashierShifts) {
      if (s.currency) codes.add(s.currency)
    }
    return [...codes]
  }, [businessCurrency, report.state.sales, cashierShifts])

  const filteredShifts = useMemo<ReportShiftRow[]>(() => {
    const allowedBranches = new Set((sessionBranches || []).map((b) => b.id))
    return cashierShifts
      .filter((s) => {
        if (s.currency !== currency || s.businessId !== businessId) return false
        if (!allowedBranches.has(s.branchId)) return false
        if (branchFilter !== 'all' && s.branchId !== branchFilter) return false
        const shiftDate = businessDate(new Date(s.closedAt ?? s.openedAt), report.timezone)
        return inRange(shiftDate, report.range)
      })
      .map((s) => {
        const expected = expectedCash(s)
        const counted = s.countedCash ?? null
        const variance = counted !== null ? roundCash(counted - expected) : null
        const state: ReportShiftRow['state'] = !s.closedAt
          ? 'Open'
          : variance === 0
            ? 'Balanced'
            : 'Variance'
        return {
          id: s.id,
          branchId: s.branchId,
          branchName: s.branchName,
          till: s.tillCode,
          cashier: s.cashierName,
          float: s.openingFloat,
          cashSales: s.cashSales,
          cashRefunds: s.cashRefunds,
          expected,
          counted,
          variance,
          state,
          rawShift: s,
        }
      })
  }, [
    cashierShifts,
    currency,
    businessId,
    sessionBranches,
    branchFilter,
    report.timezone,
    report.range,
  ])

  const filteredDaily = report.days
  const categoryRows = report.categories
  const kpis = report.totals
  const prevKpis = report.previous.totals

  const grossDelta = computePeriodDelta(kpis.gross, prevKpis.gross)
  const netDelta = computePeriodDelta(kpis.net, prevKpis.net)

  const chartData = useMemo(
    () =>
      [...filteredDaily].reverse().map((d) => ({
        name: branchFilter === 'all' ? `${d.date.slice(5)} · ${d.branch}` : d.date.slice(5),
        fullLabel: `${d.date} · ${d.branch}`,
        net: d.net,
        tax: d.tax,
      })),
    [filteredDaily, branchFilter],
  )

  const paymentMethods = useMemo(() => summarizePaymentMethods(report.sales), [report.sales])
  const scopedExpenses = useMemo(
    () => summarizeScopedExpenses(expenses, report.range, branchFilter),
    [expenses, report.range, branchFilter],
  )
  const operatingProfit = roundCash(kpis.net - scopedExpenses.total)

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
      branchFilter,
    )
  }, [wsBranches, sessionBranches, report.sales, report.refunds, expenses, report.range, branchFilter])

  const expenseVsSalesData = useMemo(
    () => buildExpenseVsSalesSeries(report.days, expenses, report.range, branchFilter),
    [report.days, expenses, report.range, branchFilter],
  )

  const activeTabCount =
    activeTab === 'shifts'
      ? filteredShifts.length
      : activeTab === 'sales'
        ? filteredDaily.length
        : categoryRows.length

  const exportTransactions = (kind: 'payments' | 'refunds') => {
    if (!canExport) return
    const rows =
      kind === 'payments'
        ? paymentExportRows(report.sales, currency, report.timezone)
        : refundExportRows(report.refunds, currency)
    if (rows.length <= 1) return
    downloadCsv(
      `report_${kind}_${currency}_${branchFilter}_${report.range.start}_${report.range.end}.csv`,
      rows,
    )
    setFeedback(
      `Exported ${rows.length - 1} ${kind} record${rows.length - 1 === 1 ? '' : 's'} for the selected shop and period.`,
    )
  }

  const handleExportCsv = () => {
    if (!canExport || activeTabCount === 0) return
    const rows: (string | number)[][] =
      activeTab === 'sales'
        ? [
            ['Date', 'Shop', 'Gross', 'Discount', 'Tax (net)', 'Refunds', 'Net'],
            ...filteredDaily.map((d) => [
              d.date,
              d.branch,
              d.gross,
              d.discount,
              d.tax,
              d.refunds,
              d.net,
            ]),
          ]
        : activeTab === 'categories'
          ? [
              ['Category', 'Net units', 'Net revenue', 'Share %'],
              ...categoryRows.map((c) => [c.category, c.units, c.revenue, c.share]),
            ]
          : [
              [
                'Shift',
                'Shop',
                'Till',
                'Cashier',
                'Float',
                'Cash sales',
                'Cash refunds',
                'Expected',
                'Counted',
                'Variance',
                'State',
              ],
              ...filteredShifts.map((s) => [
                s.id,
                s.branchName,
                s.till,
                s.cashier,
                s.float,
                s.cashSales,
                s.cashRefunds,
                s.expected,
                s.counted ?? '',
                s.variance ?? '',
                s.state,
              ]),
            ]
    downloadCsv(
      `report_${activeTab}_${currency}_${branchFilter}_${report.range.start}_${report.range.end}.csv`,
      rows.map((row, index) => [...row, index === 0 ? 'Currency' : currency]),
    )
    setFeedback(`Exported ${activeTab} report (${rows.length - 1} rows) to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Sales performance, tax &amp; refund totals, cash shifts, and shop profitability
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-violet-200/80 bg-violet-50 px-3 text-xs sm:text-sm font-semibold text-violet-700 hover:bg-violet-100 transition cursor-pointer whitespace-nowrap"
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>

          {canExport && (
            <>
              <button
                type="button"
                disabled={activeTabCount === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
                <span>Export Tab CSV</span>
              </button>
              <button
                type="button"
                disabled={report.sales.length === 0}
                onClick={() => exportTransactions('payments')}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
                <span>Payments CSV</span>
              </button>
              <button
                type="button"
                disabled={report.refunds.length === 0}
                onClick={() => exportTransactions('refunds')}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
                <span>Refunds CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {report.provisional && (
        <Alert variant="warning" className="text-sm">
          Totals include sales awaiting sync or review and are provisional.
        </Alert>
      )}
      {feedback && (
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback}
        </Alert>
      )}

      {/* Unified Filter Bar */}
      <div className="rounded-xl border border-divider bg-surface px-4 py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <select
              aria-label="Filter report by shop"
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Shops</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <CalendarIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <select
              aria-label="Filter report period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as ReportPeriodOption)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => {
                  setCustomStart(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-ink-muted">to</span>
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          )}

          <select
            aria-label="Report currency"
            value={currency}
            onChange={(e) => {
              setCurrencySelection(e.target.value)
              setCurrentPage(1)
            }}
            className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink focus:border-primary focus:outline-none cursor-pointer"
          >
            {availableCurrencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted tabular-nums">
          <span className="rounded-md bg-app px-2.5 py-1 font-medium text-ink">
            {report.range.start} &ndash; {report.range.end}
          </span>
          {availableCurrencies.length > 1 && (
            <span>Currencies reported separately</span>
          )}
        </div>
      </div>

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Gross Sales</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums truncate">
            {currency} {formatMoney(kpis.gross)}
          </p>
          <p
            className={`mt-1 text-[11px] truncate ${
              grossDelta.direction === 'up'
                ? 'text-emerald-700'
                : grossDelta.direction === 'down'
                  ? 'text-rose-700'
                  : 'text-ink-muted'
            }`}
          >
            {grossDelta.label}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Net Sales</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(kpis.net)}
          </p>
          <p
            className={`mt-1 text-[11px] truncate ${
              netDelta.direction === 'up'
                ? 'text-emerald-700'
                : netDelta.direction === 'down'
                  ? 'text-rose-700'
                  : 'text-ink-muted'
            }`}
          >
            {netDelta.label}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Refunds</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              kpis.refunds > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.refunds > 0 ? `-${currency} ${formatMoney(kpis.refunds)}` : `${currency} 0.00`}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">
            {report.refunds.length} refund{report.refunds.length === 1 ? '' : 's'} · Discounts{' '}
            {currency} {formatMoney(kpis.discount)}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-black">Tax (Net)</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums truncate">
            {currency} {formatMoney(kpis.tax)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">
            {report.sales.length} sale{report.sales.length === 1 ? '' : 's'} in range
          </p>
        </div>
      </div>

      {/* Charts + Payment Mix & Operating Profit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Net Sales Bar Chart */}
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-black flex items-center gap-2">
              <BarChart3Icon className="h-4 w-4 text-primary" />
              <span>Net Sales by Shop &amp; Day</span>
            </h2>
            <span className="text-[11px] text-ink-muted tabular-nums">
              {filteredDaily.length} day{filteredDaily.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="p-4 sm:p-5">
            {chartData.length === 0 ? (
              <div className="h-52 flex flex-col items-center justify-center text-center gap-1.5">
                <BarChart3Icon className="h-6 w-6 text-ink-muted/70" />
                <p className="text-sm font-semibold text-ink">No sales chart data yet</p>
                <p className="text-xs text-ink-muted">
                  Sales recorded during {report.range.start} &ndash; {report.range.end} will appear
                  here.
                </p>
              </div>
            ) : (
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#E3DCE0"
                      opacity={0.65}
                    />
                    <XAxis
                      dataKey="name"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#655A63', fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tick={{ fill: '#655A63', fontSize: 11 }}
                      tickFormatter={formatChartTick}
                    />
                    <Tooltip
                      formatter={(val) => [`${currency} ${formatMoney(Number(val ?? 0))}`, 'Net Sales']}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.fullLabel || _label)
                      }
                    />
                    <Bar
                      dataKey="net"
                      fill="var(--color-primary, #6B336F)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        {/* Right Side: Payment Methods & Operating Profit */}
        <div className="lg:col-span-5 space-y-5">
          {/* Payment Methods Breakdown */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Payment Methods</h2>
              <span className="text-[11px] text-ink-muted tabular-nums">
                {report.sales.length} sale{report.sales.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="p-4 space-y-3">
              {paymentMethods.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  No payments recorded in the selected period.
                </p>
              ) : (
                paymentMethods.map((pm) => (
                  <div key={pm.method} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        {pm.method}{' '}
                        <span className="font-normal text-ink-muted">({pm.count})</span>
                      </span>
                      <span className="font-bold text-ink tabular-nums">
                        {currency} {formatMoney(pm.amount)}{' '}
                        <span className="font-medium text-ink-muted">({pm.share}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(2, Math.min(100, pm.share))}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Operating Profit Snapshot */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Operating Profit</h2>
              <Link
                to="/expenses"
                className="text-xs font-semibold text-primary hover:underline print:hidden"
              >
                View Expenses
              </Link>
            </div>

            <div className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Net Sales</span>
                <span className="font-semibold text-ink tabular-nums">
                  {currency} {formatMoney(kpis.net)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">
                  Shop Expenses ({scopedExpenses.count})
                </span>
                <span className="font-semibold text-rose-700 tabular-nums">
                  -{currency} {formatMoney(scopedExpenses.total)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-divider/60 pt-2.5">
                <span className="font-bold text-black">Net Operating Result</span>
                <span
                  className={`font-heading text-sm font-extrabold tabular-nums ${
                    operatingProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {operatingProfit < 0 ? '-' : ''}
                  {currency} {formatMoney(Math.abs(operatingProfit))}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Branches Performance & Expenses vs. Sales Charts */}
      <BranchAndExpenseCharts
        currency={currency}
        branchData={branchChartData}
        expenseVsSalesData={expenseVsSalesData}
        headerStyle="band"
      />

      {/* Unified Clean Report Tables */}
      <ReportTablesSection
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setCurrentPage(1)
        }}
        currency={currency}
        timezone={timezone}
        shifts={filteredShifts}
        dailyRows={filteredDaily}
        categoryRows={categoryRows}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  )
}

export default ReportsPage
