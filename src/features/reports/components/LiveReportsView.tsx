import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  DownloadIcon,
  RefreshCwIcon,
  SearchIcon,
  TrashIcon,
} from '../../../shared/ui/icons'
import { AuthContext } from '../../auth/context/authContextDef'
import {
  formatMinorCurrency,
  type DashboardRangePreset,
  type LiveBranchPerformanceResponse,
  type LiveExpenseVsSalesResponse,
  type LiveTenderSummaryResponse,
} from '../../home/api/dashboardApi'
import {
  createBusinessExport,
  deleteBusinessExport,
  downloadBusinessExport,
  getBranchPerformanceReport,
  getBusinessExport,
  getCashReconciliationReport,
  getCategoryMixReport,
  getExpenseVsSalesReport,
  getPaymentsReport,
  getRefundsReport,
  getSalesSummaryReport,
  getStockMovementsReport,
  getStockPositionReport,
  getSyncHealthReport,
  type LiveCashReconciliationReport,
  type LiveCategoryMixReport,
  type LiveExportJob,
  type LiveRefundsReport,
  type LiveSalesSummaryReport,
  type LiveStockMovementsReport,
  type LiveStockPositionReport,
  type LiveSyncHealthReport,
  type ReportExportType,
} from '../api/reportsApi'

type LiveReportTab =
  | 'sales-summary'
  | 'branch-performance'
  | 'expense-vs-sales'
  | 'category-mix'
  | 'payments'
  | 'refunds'
  | 'cash-reconciliation'
  | 'stock-position'
  | 'stock-movements'
  | 'sync-health'

const REPORT_TABS: Array<{
  id: LiveReportTab
  label: string
  exportType: ReportExportType
}> = [
  { id: 'sales-summary', label: 'Sales Summary', exportType: 'sales' },
  { id: 'branch-performance', label: 'Branches', exportType: 'dashboard_summary' },
  { id: 'expense-vs-sales', label: 'Expenses vs Sales', exportType: 'expenses' },
  { id: 'category-mix', label: 'Category Mix', exportType: 'category_mix' },
  { id: 'payments', label: 'Payments', exportType: 'payments' },
  { id: 'refunds', label: 'Refunds', exportType: 'refunds' },
  { id: 'cash-reconciliation', label: 'Cash Reconciliation', exportType: 'shifts' },
  { id: 'stock-position', label: 'Stock Position', exportType: 'stock_balances' },
  { id: 'stock-movements', label: 'Stock Movements', exportType: 'stock_movements' },
  { id: 'sync-health', label: 'Sync Health', exportType: 'audit_events' },
]

const RANGE_OPTIONS: Array<{ value: DashboardRangePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: '30days', label: 'Last 30 Days' },
  { value: 'mtd', label: 'Month to Date' },
  { value: 'custom', label: 'Custom' },
]

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function daysAgoIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function labelWord(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function LiveReportsView() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token || ''
  const activeBusiness = auth?.session?.activeBusiness
  const businessId = activeBusiness?.businessId || ''
  const currency = activeBusiness?.currency || 'GHS'
  const branches = useMemo(() => activeBusiness?.branches ?? [], [activeBusiness?.branches])

  const [activeTab, setActiveTab] = useState<LiveReportTab>('sales-summary')
  const [branchId, setBranchId] = useState<string>('all')
  const [range, setRange] = useState<DashboardRangePreset>('7days')
  const [dateFrom, setDateFrom] = useState<string>(() => daysAgoIso(6))
  const [dateTo, setDateTo] = useState<string>(() => todayIso())
  const [stockState, setStockState] = useState<string>('')
  const [stockSearch, setStockSearch] = useState<string>('')

  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'danger'
    message: string
  } | null>(null)

  // Report state per tab
  const [salesSummary, setSalesSummary] = useState<LiveSalesSummaryReport | null>(null)
  const [branchPerf, setBranchPerf] = useState<LiveBranchPerformanceResponse | null>(null)
  const [expenseVsSales, setExpenseVsSales] = useState<LiveExpenseVsSalesResponse | null>(null)
  const [categoryMix, setCategoryMix] = useState<LiveCategoryMixReport | null>(null)
  const [payments, setPayments] = useState<LiveTenderSummaryResponse | null>(null)
  const [refunds, setRefunds] = useState<LiveRefundsReport | null>(null)
  const [cashRecon, setCashRecon] = useState<LiveCashReconciliationReport | null>(null)
  const [stockPos, setStockPos] = useState<LiveStockPositionReport | null>(null)
  const [stockMov, setStockMov] = useState<LiveStockMovementsReport | null>(null)
  const [syncHealth, setSyncHealth] = useState<LiveSyncHealthReport | null>(null)

  // Export jobs created in this session
  const [exportJobs, setExportJobs] = useState<LiveExportJob[]>([])
  const [creatingExport, setCreatingExport] = useState(false)

  const branchNameById = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches],
  )

  const loadActiveReport = useCallback(
    async (opts?: { append?: boolean; cursor?: string | null; signal?: AbortSignal }) => {
      if (!token || !businessId || businessId === 'unassigned') return
      if (
        range === 'custom' &&
        activeTab !== 'stock-position' &&
        activeTab !== 'sync-health' &&
        (!dateFrom || !dateTo || dateFrom > dateTo)
      ) {
        setError('Please select a valid custom date range.')
        return
      }

      if (opts?.append) setLoadingMore(true)
      else setLoading(true)
      setError(null)

      const common = {
        branchId,
        range,
        dateFrom: range === 'custom' ? dateFrom : undefined,
        dateTo: range === 'custom' ? dateTo : undefined,
        cursor: opts?.cursor ?? null,
        limit: 25,
        signal: opts?.signal,
      }

      try {
        switch (activeTab) {
          case 'sales-summary':
            setSalesSummary(await getSalesSummaryReport(token, businessId, common))
            break
          case 'branch-performance':
            setBranchPerf(await getBranchPerformanceReport(token, businessId, common))
            break
          case 'expense-vs-sales':
            setExpenseVsSales(await getExpenseVsSalesReport(token, businessId, common))
            break
          case 'category-mix':
            setCategoryMix(await getCategoryMixReport(token, businessId, common))
            break
          case 'payments':
            setPayments(await getPaymentsReport(token, businessId, common))
            break
          case 'refunds': {
            const page = await getRefundsReport(token, businessId, common)
            setRefunds((prev) =>
              opts?.append && prev
                ? { ...page, items: [...prev.items, ...page.items] }
                : page,
            )
            break
          }
          case 'cash-reconciliation': {
            const page = await getCashReconciliationReport(token, businessId, common)
            setCashRecon((prev) =>
              opts?.append && prev
                ? { ...page, items: [...prev.items, ...page.items] }
                : page,
            )
            break
          }
          case 'stock-position': {
            const page = await getStockPositionReport(token, businessId, {
              branchId,
              state: stockState || undefined,
              search: stockSearch || undefined,
              cursor: opts?.cursor ?? null,
              limit: 25,
              signal: opts?.signal,
            })
            setStockPos((prev) =>
              opts?.append && prev
                ? { ...page, items: [...prev.items, ...page.items] }
                : page,
            )
            break
          }
          case 'stock-movements': {
            const page = await getStockMovementsReport(token, businessId, common)
            setStockMov((prev) =>
              opts?.append && prev
                ? { ...page, items: [...prev.items, ...page.items] }
                : page,
            )
            break
          }
          case 'sync-health':
            setSyncHealth(
              await getSyncHealthReport(token, businessId, {
                branchId,
                signal: opts?.signal,
              }),
            )
            break
        }
      } catch (err) {
        if (opts?.signal?.aborted) return
        setError(extractErrorMessage(err, 'Could not load report data.'))
      } finally {
        if (!opts?.signal?.aborted) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [token, businessId, activeTab, branchId, range, dateFrom, dateTo, stockState, stockSearch],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadActiveReport({ append: false, cursor: null, signal: controller.signal })
    }, 120)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadActiveReport])

  // Poll any pending/running export jobs every 2.5s
  useEffect(() => {
    const activeJobs = exportJobs.filter(
      (j) => j.status === 'queued' || j.status === 'running',
    )
    if (activeJobs.length === 0 || !token || !businessId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void Promise.all(
        activeJobs.map((job) =>
          getBusinessExport(token, businessId, job.id, controller.signal).catch(() => job),
        ),
      ).then((updated) => {
        if (controller.signal.aborted) return
        const byId = new Map(updated.map((j) => [j.id, j]))
        setExportJobs((prev) => prev.map((j) => byId.get(j.id) || j))
      })
    }, 2500)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [exportJobs, token, businessId])

  const handleQueueExport = async () => {
    if (!token || !businessId) return
    const tabMeta = REPORT_TABS.find((t) => t.id === activeTab)
    const exportType: ReportExportType = tabMeta?.exportType || 'sales'
    setCreatingExport(true)
    setFeedback(null)
    try {
      const job = await createBusinessExport(token, businessId, {
        type: exportType,
        format: 'csv',
        filters: {
          branchId,
          range,
          dateFrom: range === 'custom' ? dateFrom : undefined,
          dateTo: range === 'custom' ? dateTo : undefined,
        },
      })
      setExportJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)])
      setFeedback({
        variant: 'success',
        message:
          job.status === 'completed'
            ? `Export "${job.fileName || job.type}" is ready to download.`
            : `Queued CSV export (${labelWord(job.type)}). Status will update automatically.`,
      })
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Could not start CSV export.'),
      })
    } finally {
      setCreatingExport(false)
    }
  }

  const handleDownloadExport = async (job: LiveExportJob) => {
    if (!token || !businessId) return
    try {
      await downloadBusinessExport(token, businessId, job.id, job.fileName)
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Failed to download export file.'),
      })
    }
  }

  const handleDeleteExport = async (exportId: string) => {
    if (!token || !businessId) return
    try {
      await deleteBusinessExport(token, businessId, exportId)
      setExportJobs((prev) => prev.filter((j) => j.id !== exportId))
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Failed to delete export.'),
      })
    }
  }

  const hideDateControls = activeTab === 'stock-position' || activeTab === 'sync-health'

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Reports & Exports
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Live financial, inventory, reconciliation, and device sync reports with CSV exports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            aria-label="Filter report by branch"
            className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
          >
            <option value="all">All Permitted Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {!hideDateControls && (
            <>
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as DashboardRangePreset)}
                aria-label="Select report range"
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
                    aria-label="Report start date"
                    className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    aria-label="Report end date"
                    className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => void handleQueueExport()}
            disabled={creatingExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{creatingExport ? 'Exporting…' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadActiveReport({ append: false, cursor: null })}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {error && (
        <Alert variant="danger" className="text-sm">
          {error}
        </Alert>
      )}

      {/* Active Export Jobs Bar */}
      {exportJobs.length > 0 && (
        <div className="rounded-xl border border-divider bg-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-xs font-bold uppercase tracking-wide text-ink-muted">
              Recent CSV Exports
            </h2>
            <span className="text-[11px] text-ink-muted">{exportJobs.length} job(s)</span>
          </div>
          <div className="divide-y divide-divider/60">
            {exportJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-ink">
                    {job.fileName || `${labelWord(job.type)}.csv`}
                  </span>
                  <span className="ml-2 text-ink-muted">
                    Status: <strong className="capitalize text-ink">{job.status}</strong>
                    {job.rowCount !== null ? ` · ${job.rowCount} rows` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {job.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadExport(job)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer"
                    >
                      <DownloadIcon className="h-3 w-3" />
                      Download
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteExport(job.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-divider bg-surface px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    aria-label="Delete export"
                  >
                    <TrashIcon className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Report Tabs */}
      <div className="rounded-xl border border-divider bg-app/60 p-1 overflow-x-auto">
        <div role="tablist" className="flex items-center gap-1 min-w-max">
          {REPORT_TABS.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-surface text-ink font-bold shadow-2xs border border-divider/70'
                    : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Report Content */}
      {loading ? (
        <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
          Loading {REPORT_TABS.find((t) => t.id === activeTab)?.label}…
        </div>
      ) : (
        <div className="rounded-xl border border-divider bg-surface overflow-hidden">
          {/* 1. Sales Summary */}
          {activeTab === 'sales-summary' && salesSummary && (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 border-b border-divider bg-app/30 text-xs">
                <div>
                  <div className="text-ink-muted">Gross Sales</div>
                  <div className="text-sm font-bold text-ink">
                    {formatMinorCurrency(salesSummary.totals.grossSalesMinor, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Discounts</div>
                  <div className="text-sm font-bold text-ink">
                    {formatMinorCurrency(salesSummary.totals.discountMinor, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Refunds</div>
                  <div className="text-sm font-bold text-rose-700">
                    {formatMinorCurrency(salesSummary.totals.refundsMinor, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Net Sales</div>
                  <div className="text-sm font-bold text-emerald-700">
                    {formatMinorCurrency(salesSummary.totals.netSalesMinor, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Orders</div>
                  <div className="text-sm font-bold text-ink">{salesSummary.totals.orders}</div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5 text-right">Orders</th>
                      <th className="px-4 py-2.5 text-right">Gross</th>
                      <th className="px-4 py-2.5 text-right">Discounts</th>
                      <th className="px-4 py-2.5 text-right">Refunds</th>
                      <th className="px-4 py-2.5 text-right">Net Sales</th>
                      <th className="px-4 py-2.5 text-right">Tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {salesSummary.rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-ink-muted">
                          No sales rows for this period.
                        </td>
                      </tr>
                    ) : (
                      salesSummary.rows.map((r, i) => (
                        <tr key={`${r.businessDate}-${r.branchId}-${i}`} className="hover:bg-app/40">
                          <td className="px-4 py-2.5 font-medium text-ink">{r.businessDate}</td>
                          <td className="px-4 py-2.5 text-ink">
                            {branchNameById.get(r.branchId) || r.branchId}
                          </td>
                          <td className="px-4 py-2.5 text-right">{r.orders}</td>
                          <td className="px-4 py-2.5 text-right">
                            {formatMinorCurrency(r.grossSalesMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {formatMinorCurrency(r.discountMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-700">
                            {formatMinorCurrency(r.refundsMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-ink">
                            {formatMinorCurrency(r.netSalesMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-ink-muted">
                            {formatMinorCurrency(r.taxMinor, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. Branch Performance */}
          {activeTab === 'branch-performance' && branchPerf && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                    <th className="px-4 py-2.5">Branch</th>
                    <th className="px-4 py-2.5 text-right">Orders</th>
                    <th className="px-4 py-2.5 text-right">Sales</th>
                    <th className="px-4 py-2.5 text-right">Refunds</th>
                    <th className="px-4 py-2.5 text-right">Net Sales</th>
                    <th className="px-4 py-2.5 text-right">Revenue Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {branchPerf.branches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                        No branch performance records in this range.
                      </td>
                    </tr>
                  ) : (
                    branchPerf.branches.map((b) => (
                      <tr key={b.id} className="hover:bg-app/40">
                        <td className="px-4 py-2.5 font-semibold text-ink">{b.name}</td>
                        <td className="px-4 py-2.5 text-right">{b.orders}</td>
                        <td className="px-4 py-2.5 text-right">
                          {formatMinorCurrency(b.salesMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-rose-700">
                          {formatMinorCurrency(b.refundsMinor, currency)}
                        </td>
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
          )}

          {/* 3. Expense vs Sales */}
          {activeTab === 'expense-vs-sales' && expenseVsSales && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                    <th className="px-4 py-2.5">Business Date</th>
                    <th className="px-4 py-2.5 text-right">Net Sales</th>
                    <th className="px-4 py-2.5 text-right">Operating Expenses</th>
                    <th className="px-4 py-2.5 text-right">Net Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {expenseVsSales.days.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-ink-muted">
                        No daily data for this range.
                      </td>
                    </tr>
                  ) : (
                    expenseVsSales.days.map((d) => (
                      <tr key={d.date} className="hover:bg-app/40">
                        <td className="px-4 py-2.5 font-medium text-ink">{d.date}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-ink">
                          {formatMinorCurrency(d.netSalesMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-ink-muted">
                          {formatMinorCurrency(d.operatingExpensesMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-ink">
                          {formatMinorCurrency(d.netResultMinor, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. Category Mix */}
          {activeTab === 'category-mix' && categoryMix && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-right">Sold</th>
                    <th className="px-4 py-2.5 text-right">Returned</th>
                    <th className="px-4 py-2.5 text-right">Net Units</th>
                    <th className="px-4 py-2.5 text-right">Net Revenue</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {categoryMix.categories.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                        No category sales recorded in this range.
                      </td>
                    </tr>
                  ) : (
                    categoryMix.categories.map((c, idx) => (
                      <tr key={c.categoryId || idx} className="hover:bg-app/40">
                        <td className="px-4 py-2.5 font-semibold text-ink">{c.name}</td>
                        <td className="px-4 py-2.5 text-right">{c.unitsSold}</td>
                        <td className="px-4 py-2.5 text-right text-rose-700">
                          {c.unitsReturned}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium">{c.netUnits}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-ink">
                          {formatMinorCurrency(c.netRevenueMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-ink-muted">
                          {c.revenueSharePercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. Payments */}
          {activeTab === 'payments' && payments && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5 text-right">Receipts</th>
                    <th className="px-4 py-2.5 text-right">Gross Collected</th>
                    <th className="px-4 py-2.5 text-right">Refunded</th>
                    <th className="px-4 py-2.5 text-right">Net Collected</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {payments.methods.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                        No payments in this period.
                      </td>
                    </tr>
                  ) : (
                    payments.methods.map((m) => (
                      <tr key={m.method} className="hover:bg-app/40">
                        <td className="px-4 py-2.5 font-semibold text-ink">
                          {labelWord(m.method)}
                        </td>
                        <td className="px-4 py-2.5 text-right">{m.receipts}</td>
                        <td className="px-4 py-2.5 text-right">
                          {formatMinorCurrency(m.grossCollectedMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-rose-700">
                          {formatMinorCurrency(m.refundedMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-ink">
                          {formatMinorCurrency(m.netCollectedMinor, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-ink-muted">
                          {m.sharePercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 6. Refunds */}
          {activeTab === 'refunds' && refunds && (
            <div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">Refund #</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {refunds.items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                          No refunds recorded in this range.
                        </td>
                      </tr>
                    ) : (
                      refunds.items.map((r) => (
                        <tr key={r.id} className="hover:bg-app/40">
                          <td className="px-4 py-2.5 font-semibold text-ink">{r.number}</td>
                          <td className="px-4 py-2.5 text-ink-muted">{r.businessDate}</td>
                          <td className="px-4 py-2.5">{r.branch?.name || '—'}</td>
                          <td className="px-4 py-2.5">{labelWord(r.method)}</td>
                          <td className="px-4 py-2.5 text-ink-muted">
                            {labelWord(r.reasonCode)}
                            {r.note ? ` · ${r.note}` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-rose-700">
                            {formatMinorCurrency(r.amountMinor, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {refunds.hasMore && (
                <div className="p-3 border-t border-divider text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() =>
                      void loadActiveReport({ append: true, cursor: refunds.nextCursor })
                    }
                    className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    {loadingMore ? 'Loading…' : 'Load More'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 7. Cash Reconciliation */}
          {activeTab === 'cash-reconciliation' && cashRecon && (
            <div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Branch / Till</th>
                      <th className="px-4 py-2.5">Cashier</th>
                      <th className="px-4 py-2.5 text-right">Expected</th>
                      <th className="px-4 py-2.5 text-right">Counted</th>
                      <th className="px-4 py-2.5 text-right">Variance</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {cashRecon.items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-ink-muted">
                          No shifts found in this period.
                        </td>
                      </tr>
                    ) : (
                      cashRecon.items.map((s) => (
                        <tr key={s.shiftId} className="hover:bg-app/40">
                          <td className="px-4 py-2.5 font-medium text-ink">{s.businessDate}</td>
                          <td className="px-4 py-2.5">
                            {s.branch?.name || '—'} · {s.till?.name || '—'}
                          </td>
                          <td className="px-4 py-2.5">{s.cashier?.name || '—'}</td>
                          <td className="px-4 py-2.5 text-right">
                            {formatMinorCurrency(s.expectedCashMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {formatMinorCurrency(s.countedCashMinor, currency)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold ${
                              s.varianceMinor === null
                                ? 'text-ink-muted'
                                : s.varianceMinor === 0
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                            }`}
                          >
                            {formatMinorCurrency(s.varianceMinor, currency)}
                          </td>
                          <td className="px-4 py-2.5 capitalize">{labelWord(s.status)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {cashRecon.hasMore && (
                <div className="p-3 border-t border-divider text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() =>
                      void loadActiveReport({ append: true, cursor: cashRecon.nextCursor })
                    }
                    className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    {loadingMore ? 'Loading…' : 'Load More'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 8. Stock Position */}
          {activeTab === 'stock-position' && stockPos && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-divider bg-app/30 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Stock Value:{' '}
                    <strong className="text-ink">
                      {formatMinorCurrency(stockPos.summary.valueMinor, currency)}
                    </strong>
                  </span>
                  <span>
                    Low Alerts:{' '}
                    <strong className="text-amber-700">{stockPos.summary.lowStockAlerts}</strong>
                  </span>
                  <span>
                    Negative:{' '}
                    <strong className="text-rose-700">
                      {stockPos.summary.negativeStockAlerts}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                    <input
                      type="text"
                      value={stockSearch}
                      onChange={(e) => setStockSearch(e.target.value)}
                      placeholder="Search product/SKU…"
                      className="h-8 w-44 rounded-lg border border-divider bg-surface pl-8 pr-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                    />
                  </div>
                  <select
                    value={stockState}
                    onChange={(e) => setStockState(e.target.value)}
                    aria-label="Filter by stock state"
                    className="h-8 rounded-lg border border-divider bg-surface px-2 text-xs text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="">All states</option>
                    <option value="low">Low</option>
                    <option value="negative">Negative</option>
                    <option value="uninitialized">Uninitialized</option>
                    <option value="ok">OK</option>
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5 text-right">On Hand</th>
                      <th className="px-4 py-2.5 text-right">Reorder Level</th>
                      <th className="px-4 py-2.5">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {stockPos.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                          No stock balances match your filter.
                        </td>
                      </tr>
                    ) : (
                      stockPos.items.map((item) => (
                        <tr key={item.id} className="hover:bg-app/40">
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-ink">{item.product.name}</div>
                            <div className="text-[11px] text-ink-muted">{item.product.sku}</div>
                          </td>
                          <td className="px-4 py-2.5">{item.branch.name}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-ink">
                            {item.onHand}
                          </td>
                          <td className="px-4 py-2.5 text-right text-ink-muted">
                            {item.reorderThreshold}
                          </td>
                          <td className="px-4 py-2.5 capitalize">{labelWord(item.stockState)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {stockPos.hasMore && (
                <div className="p-3 border-t border-divider text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() =>
                      void loadActiveReport({ append: true, cursor: stockPos.nextCursor })
                    }
                    className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    {loadingMore ? 'Loading…' : 'Load More'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 9. Stock Movements */}
          {activeTab === 'stock-movements' && stockMov && (
            <div>
              {stockMov.totalsByType.length > 0 && (
                <div className="flex flex-wrap gap-2 p-4 border-b border-divider bg-app/30 text-xs">
                  {stockMov.totalsByType.map((t) => (
                    <span
                      key={t.type}
                      className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-medium text-ink"
                    >
                      {labelWord(t.type)}: <strong>{t.movements}</strong> ({t.quantity > 0 ? '+' : ''}
                      {t.quantity})
                    </span>
                  ))}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">When</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5 text-right">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {stockMov.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                          No stock movements in this period.
                        </td>
                      </tr>
                    ) : (
                      stockMov.items.map((m) => (
                        <tr key={m.id} className="hover:bg-app/40">
                          <td className="px-4 py-2.5 text-ink-muted">
                            {formatDateTime(m.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 font-medium">{labelWord(m.type)}</td>
                          <td className="px-4 py-2.5 font-semibold text-ink">
                            {m.product?.name || '—'}
                          </td>
                          <td className="px-4 py-2.5">{m.branch?.name || '—'}</td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold ${
                              m.quantity < 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {m.quantity > 0 ? '+' : ''}
                            {m.quantity}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {stockMov.hasMore && (
                <div className="p-3 border-t border-divider text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() =>
                      void loadActiveReport({ append: true, cursor: stockMov.nextCursor })
                    }
                    className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    {loadingMore ? 'Loading…' : 'Load More'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 10. Sync Health */}
          {activeTab === 'sync-health' && syncHealth && (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 border-b border-divider bg-app/30 text-xs">
                <div>
                  <div className="text-ink-muted">Enrolled Devices</div>
                  <div className="text-sm font-bold text-ink">{syncHealth.summary.devices}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Offline</div>
                  <div className="text-sm font-bold text-rose-700">
                    {syncHealth.summary.offline}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Queued Events</div>
                  <div className="text-sm font-bold text-amber-700">
                    {syncHealth.summary.reportedQueued}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Open Exceptions</div>
                  <div className="text-sm font-bold text-rose-700">
                    {syncHealth.summary.openExceptions}
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/40 text-[11px] font-semibold text-ink-muted">
                      <th className="px-4 py-2.5">Till / Device</th>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5">Connection</th>
                      <th className="px-4 py-2.5">Last Seen</th>
                      <th className="px-4 py-2.5">Last Push</th>
                      <th className="px-4 py-2.5 text-right">Exceptions</th>
                      <th className="px-4 py-2.5 text-right">Pending Cmds</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {syncHealth.devices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-ink-muted">
                          No enrolled till devices reported yet.
                        </td>
                      </tr>
                    ) : (
                      syncHealth.devices.map((d) => (
                        <tr key={d.deviceId} className="hover:bg-app/40">
                          <td className="px-4 py-2.5 font-semibold text-ink">
                            {d.till?.name || d.deviceId}
                          </td>
                          <td className="px-4 py-2.5">{d.branch?.name || '—'}</td>
                          <td className="px-4 py-2.5 capitalize">{labelWord(d.connection)}</td>
                          <td className="px-4 py-2.5 text-ink-muted">
                            {formatDateTime(d.lastSeenAt)}
                          </td>
                          <td className="px-4 py-2.5 text-ink-muted">
                            {formatDateTime(d.lastPushAt)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-rose-700">
                            {d.openExceptions}
                          </td>
                          <td className="px-4 py-2.5 text-right">{d.pendingCommands}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
