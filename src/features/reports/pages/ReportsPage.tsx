import { useState } from 'react'
import { paymentExportRows, refundExportRows } from '../../../shared/lib/operationalExports'
import { can } from '../../auth/lib/permissions'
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
import { STAFF_AVATARS } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  CalendarIcon,
  CheckCircleIcon,
  DownloadIcon,
  ReceiptIcon,
  StoreIcon,
  TrendingUpIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import { useSales } from '../../sales/context/useSales'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { businessDate, inRange, downloadCsv } from '../../demo/lib/reporting'
import { expectedCash, roundCash } from '../../sales/context/shiftLedger'
import { ShiftSummary } from '../../sales/components/CashierShiftPanel'

type ReportTab = 'shifts' | 'sales' | 'categories'

interface ShiftRow {
  id: string
  branchId: string
  branchName: string
  till: string
  cashier: string
  avatar: string
  float: number
  cashSales: number
  cashRefunds: number
  counted: number | null
  state: 'Open' | 'Balanced' | 'Variance'
}

export function ReportsPage() {
  const { session } = useAuth()
  return <ReportsWorkspace key={session?.activeBusiness.businessId} />
}

function ReportsWorkspace() {
  const { session } = useAuth()
  const { shifts: cashierShifts } = useSales()
  const branches = session?.activeBusiness.branches || []
  const [currencySelection, setCurrencySelection] = useState('')
  const currency = currencySelection || session?.activeBusiness.currency || 'GHS'

  const [branchFilter, setBranchFilter] = useState('all')
  const [period, setPeriod] = useState<'today' | '7days' | 'month'>('7days')
  const report = useDemoReport(branchFilter, period, undefined, undefined, currency)
  const categoryRows = report.categories
  const [activeTab, setActiveTab] = useState<ReportTab>('shifts')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<string | null>(null)

  const visibleCashierShifts = cashierShifts.filter((s) => s.currency === currency && s.businessId === session?.activeBusiness.businessId && branches.some((b) => b.id === s.branchId))
  const liveRows: ShiftRow[] = visibleCashierShifts.map((s) => ({
    id: s.id, branchId: s.branchId, branchName: s.branchName,
    till: s.tillCode, cashier: s.cashierName, avatar: STAFF_AVATARS.kofi,
    float: s.openingFloat, cashSales: s.cashSales, cashRefunds: s.cashRefunds,
    counted: s.countedCash ?? null,
    state: !s.closedAt ? 'Open' : roundCash((s.countedCash ?? 0) - expectedCash(s)) === 0 ? 'Balanced' : 'Variance',
  }))

  const filteredShifts = liveRows.filter((s) => (branchFilter === 'all' || s.branchId === branchFilter) &&
    cashierShifts.some((shift) => shift.id === s.id && inRange(businessDate(new Date(shift.openedAt), report.timezone), report.range)))
  const filteredDaily = report.days
  const kpis = report.totals
  const chartData = [...filteredDaily].reverse().map((d) => ({ name: `${d.date} · ${d.branch}`, net: d.net, tax: d.tax }))

  const activeTotal =
    activeTab === 'shifts'
      ? filteredShifts.length
      : activeTab === 'sales'
        ? filteredDaily.length
        : categoryRows.length

  const totalPages = Math.max(1, Math.ceil(activeTotal / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedShifts = filteredShifts.slice(start, start + pageSize)
  const paginatedDaily = filteredDaily.slice(start, start + pageSize)

  const exportTransactions = (kind: 'payments' | 'refunds') => {
    if (!can(session?.activeBusiness.role, 'export')) return
    const rows = kind === 'payments' ? paymentExportRows(report.sales, currency, report.timezone) : refundExportRows(report.refunds, currency)
    downloadCsv(`report_${kind}_${currency}_${branchFilter}_${report.range.start}_${report.range.end}.csv`, rows)
    setFeedback(`Exported ${rows.length - 1} ${kind} using the selected shop and period, across all pages.`)
  }

  const handleExportCsv = () => {
    if (!can(session?.activeBusiness.role, 'export')) return
    const rows: (string | number)[][] = activeTab === 'sales'
      ? [['Date', 'Shop', 'Gross', 'Discount', 'Tax (net)', 'Refunds', 'Net'], ...filteredDaily.map((d) => [d.date, d.branch, d.gross, d.discount, d.tax, d.refunds, d.net])]
      : activeTab === 'categories'
        ? [['Category', 'Net units', 'Net revenue', 'Share %'], ...categoryRows.map((c) => [c.category, c.units, c.revenue, c.share])]
        : [['Shift', 'Shop', 'Till', 'Cashier', 'Float', 'Cash sales', 'Cash refunds', 'Expected', 'Counted', 'Variance', 'State'], ...filteredShifts.map((s) => {
          const expected = roundCash(s.float + s.cashSales - s.cashRefunds)
          return [s.id, s.branchName, s.till, s.cashier, s.float, s.cashSales, s.cashRefunds, expected, s.counted ?? '', s.counted === null ? '' : roundCash(s.counted - expected), s.state]
        })]
    downloadCsv(`report_${activeTab}_${currency}_${branchFilter}_${report.range.start}_${report.range.end}.csv`, rows.map((row, index) => [...row, index === 0 ? 'Currency' : currency]))
    setFeedback(`Exported ${activeTab} report using the selected shop and period.`)
  }

  const tabTheme: Record<
    ReportTab,
    { card: string; headerBar: string; thead: string; row: string; activeTab: string }
  > = {
    shifts: {
      card: 'border-indigo-200/80 bg-surface',
      headerBar: 'bg-indigo-50/75 border-indigo-200/60',
      thead: 'bg-indigo-50 text-indigo-900 border-indigo-200/60',
      row: 'even:bg-indigo-50/35 hover:bg-indigo-50/70',
      activeTab: 'bg-indigo-600 text-white shadow-xs',
    },
    sales: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      activeTab: 'bg-primary text-on-primary shadow-xs',
    },
    categories: {
      card: 'border-teal-200/80 bg-surface',
      headerBar: 'bg-teal-50/75 border-teal-200/60',
      thead: 'bg-teal-50 text-teal-900 border-teal-200/60',
      row: 'even:bg-teal-50/35 hover:bg-teal-50/70',
      activeTab: 'bg-teal-600 text-white shadow-xs',
    },
  }

  const theme = tabTheme[activeTab]

  return (
    <div className="space-y-4 pb-8">
      <label className="flex flex-wrap items-center gap-2 text-sm">Report currency
        <select aria-label="Report currency" value={currency} onChange={(e) => { setCurrencySelection(e.target.value); setCurrentPage(1) }} className="rounded-lg border border-divider bg-surface p-2">
          {[...new Set([session?.activeBusiness.currency || 'GHS', ...report.state.sales.map((s) => s.currency || 'GHS'), ...cashierShifts.map((s) => s.currency)])].map((code) => <option key={code} value={code}>{code}</option>)}
        </select><span className="text-xs text-ink-muted">Currencies are reported separately; no exchange conversion is applied.</span>
      </label>
      <p className="text-xs text-ink-muted">Calculated from shared sales and refunds. Gross and net sales include recorded tax; refunds are reported on their posting date. Net sales = gross − discounts − refunds.</p>
      {report.provisional && <Alert variant="warning">Totals include sales awaiting sync or review and are provisional.</Alert>}
      {feedback && (
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="shadow-2xs py-2.5 text-sm">
          {feedback}
        </Alert>
      )}

      {/* Simple Filter Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 sm:flex items-center gap-2 min-w-0">
          <div className="relative flex items-center sm:w-44">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter report by branch"
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <svg className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          <div className="relative flex items-center sm:w-36">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter report period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as 'today' | '7days' | 'month')}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="month">This Month</option>
            </select>
            <svg className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-4 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 transition cursor-pointer whitespace-nowrap"
        >
          <DownloadIcon className="h-4 w-4 text-ink-muted" />
          <span>Export CSV</span>
        </button>
      </div>

      {can(session?.activeBusiness.role, 'export') && <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => exportTransactions('payments')} className="rounded-lg border border-divider bg-surface px-3 py-2 text-sm font-medium">Export Payments CSV</button>
        <button type="button" onClick={() => exportTransactions('refunds')} className="rounded-lg border border-divider bg-surface px-3 py-2 text-sm font-medium">Export Refunds CSV</button>
        <span className="self-center text-xs text-ink-muted">Uses the selected branch and period. Refunds use their posting date.</span>
      </div>}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Gross Sales</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <TrendingUpIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.gross)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-blue-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Tax (net of refunds)</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 border border-blue-200/80 text-blue-700">
              <ReceiptIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.tax)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Refunds</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <ArrowRightLeftIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] text-ink-muted font-medium">-{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.refunds)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] ring-1 ring-primary/15">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm text-ink">Net Sales</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.net)}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Net Revenue Bar Chart */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 shadow-2xs min-w-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-heading text-sm sm:text-base font-bold text-ink flex items-center gap-2">
            <BarChart3Icon className="h-4 w-4 text-primary" />
            <span>Net Sales by Branch &amp; Day</span>
          </h3>
        </div>
        <div className="h-48 sm:h-52 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3DCE0" opacity={0.6} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#655A63', fontSize: 11 }} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={48}
                tick={{ fill: '#655A63', fontSize: 11 }}
                tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
              />
              <Tooltip
                formatter={(val) => [`${currency} ${formatMoney(Number(val ?? 0))}`, 'Net Sales']}
              />
              <Bar dataKey="net" fill="var(--color-primary, #6B336F)" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Dynamic-Tinted Reports Table */}
      {activeTab === 'shifts' && <section aria-label="Cashier shift summaries" className="rounded-xl border border-divider bg-surface p-4 space-y-3">
        <h2 className="font-heading text-base font-bold text-ink">Cashier shifts from this demo</h2>
        <p className="text-xs text-ink-muted">Open and close your shift from Make a Sale (POS). Closed summaries keep the totals recorded at closing. Saved locally in this browser; pending sync keeps summaries provisional.</p>
        {visibleCashierShifts.filter((s) => filteredShifts.some((row) => row.id === s.id)).map((shift) => <details key={shift.id} className="rounded-lg border border-divider p-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink">{shift.id} · {shift.cashierName} · {shift.closedAt ? 'Closed' : 'Open'}</summary>
          <div className="mt-3"><ShiftSummary shift={shift} timezone={session?.activeBusiness.timezone} /></div>
        </details>)}
        {filteredShifts.length === 0 && <p className="text-sm text-ink-muted">No cashier shifts yet. Open a shift to begin trading.</p>}
        <Link to="/pos" className="inline-block text-sm font-semibold text-primary underline">Go to cashier checkout</Link>
      </section>}
      <div className={`rounded-xl border shadow-2xs overflow-hidden transition-colors ${theme.card}`}>
        <div className={`flex items-center gap-1.5 border-b px-3 sm:px-4 py-3 overflow-x-auto no-scrollbar transition-colors ${theme.headerBar}`}>
          {([
            ['shifts', 'Cash Shifts'],
            ['sales', 'Sales Summary'],
            ['categories', 'Category Mix'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveTab(key)
                setCurrentPage(1)
              }}
              className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === key
                  ? tabTheme[key].activeTab
                  : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: Cash Reconciliation */}
        {activeTab === 'shifts' && (
          <>
            <div className="divide-y divide-divider/50 md:hidden">
              {paginatedShifts.map((shift) => {
                const expected = shift.float + shift.cashSales - shift.cashRefunds
                return (
                  <div key={shift.id} className={`p-3.5 space-y-2 ${theme.row}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ThumbnailImage src={shift.avatar} alt={shift.cashier} className="h-8 w-8 shrink-0" isAvatar />
                        <div className="min-w-0">
                          <div className="font-semibold text-ink text-sm truncate">{shift.cashier}</div>
                          <div className="text-xs text-ink-muted truncate">{shift.branchName} &middot; {shift.till}</div>
                        </div>
                      </div>
                      {shift.state === 'Open' ? <Link to="/pos" className="text-xs font-semibold text-primary underline">Open · manage at POS</Link> : (
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${shift.state === 'Balanced' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                          {shift.state}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between text-xs pt-2 border-t border-divider/40 tabular-nums">
                      <span className="text-ink-muted">Expected: <strong className="text-ink">{currency} {formatMoney(expected)}</strong></span>
                      <span className="text-ink-muted">Counted: <strong className="text-ink">{shift.counted !== null ? `${currency} ${formatMoney(shift.counted)}` : '—'}</strong></span>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                    <th className="py-3 px-4 font-bold">Cashier</th>
                    <th className="py-3 px-3 font-bold text-right">Float</th>
                    <th className="py-3 px-3 font-bold text-right">Expected</th>
                    <th className="py-3 px-3 font-bold text-right">Counted</th>
                    <th className="py-3 px-4 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/40">
                  {paginatedShifts.map((shift) => {
                    const expected = shift.float + shift.cashSales - shift.cashRefunds
                    const diff = shift.counted !== null ? shift.counted - expected : null
                    return (
                      <tr key={shift.id} className={`transition-colors ${theme.row}`}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <ThumbnailImage src={shift.avatar} alt={shift.cashier} className="h-8 w-8 shrink-0" isAvatar />
                            <div>
                              <div className="font-semibold text-ink text-sm">{shift.cashier}</div>
                              <div className="text-xs text-ink-muted">{shift.branchName} &middot; {shift.till}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right text-ink-muted tabular-nums whitespace-nowrap">
                          {currency} {formatMoney(shift.float)}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                          {currency} {formatMoney(expected)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                          {shift.counted !== null ? `${currency} ${formatMoney(shift.counted)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {shift.state === 'Open' ? <Link to="/pos" className="text-xs font-semibold text-primary underline">Open · manage at POS</Link> : (
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${shift.state === 'Balanced' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                              {shift.state === 'Balanced' ? 'Balanced' : `${diff && diff > 0 ? '+' : ''}${formatMoney(diff || 0)}`}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: Sales Summary */}
        {activeTab === 'sales' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                  <th className="py-3 px-4 font-bold">Date</th>
                  <th className="py-3 px-3 font-bold">Branch</th>
                  <th className="py-3 px-3 font-bold text-right">Gross</th>
                  <th className="py-3 px-3 font-bold text-right">Tax</th>
                  <th className="py-3 px-3 font-bold text-right">Refunds</th>
                  <th className="py-3 px-4 font-bold text-right">Net ({currency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/40">
                {paginatedDaily.map((d, idx) => (
                  <tr key={`${d.date}-${idx}`} className={`transition-colors ${theme.row}`}>
                    <td className="py-3 px-4 font-medium text-ink whitespace-nowrap">{d.date}</td>
                    <td className="py-3 px-3 text-ink whitespace-nowrap">{d.branch}</td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">{formatMoney(d.gross)}</td>
                    <td className="py-3 px-3 text-right text-ink-muted tabular-nums whitespace-nowrap">{formatMoney(d.tax)}</td>
                    <td className="py-3 px-3 text-right text-rose-700 tabular-nums whitespace-nowrap">{d.refunds > 0 ? `-${formatMoney(d.refunds)}` : '0.00'}</td>
                    <td className="py-3 px-4 text-right font-bold text-ink tabular-nums whitespace-nowrap">{formatMoney(d.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: Category Mix */}
        {activeTab === 'categories' && (
          <div className="divide-y divide-divider/40">
            {categoryRows.map((cat) => (
              <div key={cat.category} className={`px-4 py-3.5 flex items-center justify-between gap-4 ${theme.row}`}>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-ink">{cat.category}</span>
                    <span className="font-bold text-ink tabular-nums">
                      {currency} {formatMoney(cat.revenue)} ({cat.share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                    <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.max(0, Math.min(100, cat.share))}%` }} />
                  </div>
                </div>
                <span className="text-xs font-semibold text-ink-muted shrink-0 tabular-nums">
                  {cat.units} net units
                </span>
              </div>
            ))}
          </div>
        )}

        <TablePagination
          currentPage={safePage}
          totalItems={activeTotal}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="rows"
        />
      </div>


    </div>
  )
}

export default ReportsPage
