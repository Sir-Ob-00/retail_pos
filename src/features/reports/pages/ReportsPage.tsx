import { useMemo, useState } from 'react'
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
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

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

const INITIAL_SHIFTS: ShiftRow[] = [
  { id: 'SHF-OSU-043', branchId: 'br_osu', branchName: 'Osu Flagship', till: 'Till 01', cashier: 'Kofi Mensah', avatar: STAFF_AVATARS.kofi, float: 500, cashSales: 19600, cashRefunds: 0, counted: null, state: 'Open' },
  { id: 'SHF-OSU-042', branchId: 'br_osu', branchName: 'Osu Flagship', till: 'Till 02', cashier: 'Abena Osei', avatar: STAFF_AVATARS.abena, float: 500, cashSales: 13100, cashRefunds: 950, counted: 12655, state: 'Variance' },
  { id: 'SHF-EL-019', branchId: 'br_east_legon', branchName: 'East Legon Branch', till: 'Till 01', cashier: 'Emmanuel Tetteh', avatar: STAFF_AVATARS.emmanuel, float: 400, cashSales: 14100, cashRefunds: 0, counted: 14500, state: 'Balanced' },
  { id: 'SHF-EL-018', branchId: 'br_east_legon', branchName: 'East Legon Branch', till: 'Till 02', cashier: 'Grace Asante', avatar: STAFF_AVATARS.grace, float: 400, cashSales: 11700, cashRefunds: 0, counted: 12100, state: 'Balanced' },
  { id: 'SHF-OSU-041', branchId: 'br_osu', branchName: 'Osu Flagship', till: 'Till 01', cashier: 'Kofi Mensah', avatar: STAFF_AVATARS.kofi, float: 500, cashSales: 17200, cashRefunds: 0, counted: 17700, state: 'Balanced' },
  { id: 'SHF-EL-017', branchId: 'br_east_legon', branchName: 'East Legon Branch', till: 'Till 01', cashier: 'Emmanuel Tetteh', avatar: STAFF_AVATARS.emmanuel, float: 400, cashSales: 15900, cashRefunds: 0, counted: 16300, state: 'Balanced' },
]

const DAILY_SUMMARY = [
  { date: '01 Dec', branchId: 'br_osu', branch: 'Osu Flagship', gross: 48750, discount: 0, tax: 6358.7, refunds: 2700, net: 46050 },
  { date: '01 Dec', branchId: 'br_east_legon', branch: 'East Legon Branch', gross: 16600, discount: 300, tax: 2165.22, refunds: 0, net: 16300 },
  { date: '30 Nov', branchId: 'br_osu', branch: 'Osu Flagship', gross: 34400, discount: 300, tax: 4447.83, refunds: 0, net: 34100 },
  { date: '30 Nov', branchId: 'br_east_legon', branch: 'East Legon Branch', gross: 25100, discount: 0, tax: 3273.91, refunds: 0, net: 25100 },
  { date: '29 Nov', branchId: 'br_osu', branch: 'Osu Flagship', gross: 29800, discount: 500, tax: 3821.74, refunds: 950, net: 28350 },
  { date: '29 Nov', branchId: 'br_east_legon', branch: 'East Legon Branch', gross: 21350, discount: 0, tax: 2784.78, refunds: 0, net: 21350 },
]

const CATEGORY_MIX = [
  { category: 'Laptops', units: 14, revenue: 212400, share: 54 },
  { category: 'Desktops', units: 9, revenue: 118900, share: 30 },
  { category: 'Monitors', units: 8, revenue: 39200, share: 10 },
  { category: 'Accessories', units: 21, revenue: 24100, share: 6 },
]

export function ReportsPage() {
  const { session } = useAuth()
  const branches = session?.activeBusiness.branches || []
  const currency = session?.activeBusiness.currency || 'GHS'

  const [shifts, setShifts] = useState<ShiftRow[]>(INITIAL_SHIFTS)
  const [branchFilter, setBranchFilter] = useState('all')
  const [period, setPeriod] = useState<'today' | '7days' | 'month'>('7days')
  const [activeTab, setActiveTab] = useState<ReportTab>('shifts')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Reconcile open shift modal
  const [reconcilingShift, setReconcilingShift] = useState<ShiftRow | null>(null)
  const [countedInput, setCountedInput] = useState('')

  const filteredShifts = useMemo(
    () => shifts.filter((s) => branchFilter === 'all' || s.branchId === branchFilter),
    [shifts, branchFilter],
  )

  const filteredDaily = useMemo(
    () => DAILY_SUMMARY.filter((d) => branchFilter === 'all' || d.branchId === branchFilter),
    [branchFilter],
  )

  const periodMult = period === 'today' ? 0.35 : period === '7days' ? 1 : 3.2

  const kpis = useMemo(() => {
    const gross = filteredDaily.reduce((s, d) => s + d.gross, 0) * periodMult
    const tax = filteredDaily.reduce((s, d) => s + d.tax, 0) * periodMult
    const refunds = filteredDaily.reduce((s, d) => s + d.refunds, 0) * periodMult
    const net = Math.max(0, gross - refunds)
    return { gross, tax, refunds, net }
  }, [filteredDaily, periodMult])

  const chartData = useMemo(
    () =>
      filteredDaily.map((d) => ({
        name: `${d.date} · ${d.branch.split(' ')[0]}`,
        net: Math.round(d.net * periodMult),
        tax: Math.round(d.tax * periodMult),
      })),
    [filteredDaily, periodMult],
  )

  const activeTotal =
    activeTab === 'shifts'
      ? filteredShifts.length
      : activeTab === 'sales'
        ? filteredDaily.length
        : CATEGORY_MIX.length

  const totalPages = Math.max(1, Math.ceil(activeTotal / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedShifts = filteredShifts.slice(start, start + pageSize)
  const paginatedDaily = filteredDaily.slice(start, start + pageSize)

  const handleOpenReconcile = (shift: ShiftRow) => {
    const expected = shift.float + shift.cashSales - shift.cashRefunds
    setReconcilingShift(shift)
    setCountedInput(String(expected))
  }

  const handleConfirmReconcile = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reconcilingShift) return
    const counted = Number.parseFloat(countedInput) || 0
    const expected = reconcilingShift.float + reconcilingShift.cashSales - reconcilingShift.cashRefunds
    const variance = counted - expected

    setShifts((prev) =>
      prev.map((s) =>
        s.id === reconcilingShift.id
          ? {
              ...s,
              counted,
              state: Math.abs(variance) < 0.01 ? 'Balanced' : 'Variance',
            }
          : s,
      ),
    )
    setFeedback(
      `Shift ${reconcilingShift.id} closed & reconciled (${Math.abs(variance) < 0.01 ? 'Balanced' : `Variance: ${variance > 0 ? '+' : ''}${currency} ${formatMoney(variance)}`}).`,
    )
    setReconcilingShift(null)
  }

  const handleExportCsv = () => {
    let csv: string
    if (activeTab === 'shifts') {
      csv = [
        'Shift ID,Branch,Till,Cashier,Float,Cash Sales,Expected,Counted,State',
        ...filteredShifts.map((s) => {
          const exp = s.float + s.cashSales - s.cashRefunds
          return `${s.id},"${s.branchName}",${s.till},"${s.cashier}",${s.float},${s.cashSales},${exp},${s.counted ?? ''},${s.state}`
        }),
      ].join('\n')
    } else if (activeTab === 'sales') {
      csv = [
        'Date,Branch,Gross,Discount,Tax,Refunds,Net',
        ...filteredDaily.map((d) => `${d.date},"${d.branch}",${d.gross},${d.discount},${d.tax},${d.refunds},${d.net}`),
      ].join('\n')
    } else {
      csv = [
        'Category,Units,Revenue,Share %',
        ...CATEGORY_MIX.map((c) => `${c.category},${c.units},${c.revenue},${c.share}`),
      ].join('\n')
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `report_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setFeedback(`Exported ${activeTab} report to CSV.`)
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
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Tax Recorded</span>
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
                      {shift.state === 'Open' ? (
                        <button
                          type="button"
                          onClick={() => handleOpenReconcile(shift)}
                          className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer shrink-0"
                        >
                          Reconcile
                        </button>
                      ) : (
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
                          {shift.state === 'Open' ? (
                            <button
                              type="button"
                              onClick={() => handleOpenReconcile(shift)}
                              className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                            >
                              Reconcile
                            </button>
                          ) : (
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
            {CATEGORY_MIX.map((cat) => (
              <div key={cat.category} className={`px-4 py-3.5 flex items-center justify-between gap-4 ${theme.row}`}>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-ink">{cat.category}</span>
                    <span className="font-bold text-ink tabular-nums">
                      {currency} {formatMoney(cat.revenue)} ({cat.share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                    <div className="h-full rounded-full bg-teal-600" style={{ width: `${cat.share}%` }} />
                  </div>
                </div>
                <span className="text-xs font-semibold text-ink-muted shrink-0 tabular-nums">
                  {cat.units} sold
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

      {/* Reconcile Shift Modal */}
      {reconcilingShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setReconcilingShift(null)} />
          <form
            onSubmit={handleConfirmReconcile}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-indigo-50/70 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">Reconcile {reconcilingShift.id}</h2>
              <button
                type="button"
                onClick={() => setReconcilingShift(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-app/60 p-3 text-xs space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Opening Float</span>
                  <span className="font-semibold text-ink">{currency} {formatMoney(reconcilingShift.float)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Cash Sales</span>
                  <span className="font-semibold text-ink">{currency} {formatMoney(reconcilingShift.cashSales)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-divider font-bold text-ink">
                  <span>Expected Drawer</span>
                  <span>
                    {currency} {formatMoney(reconcilingShift.float + reconcilingShift.cashSales - reconcilingShift.cashRefunds)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Counted Cash ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={countedInput}
                  onChange={(e) => setCountedInput(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReconcilingShift(null)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Close Shift
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default ReportsPage
