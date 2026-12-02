import { useState } from 'react'
import { Link } from 'react-router'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { dateRange, downloadCsv } from '../../demo/lib/reporting'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  BoxesIcon,
  CheckCircleIcon,
  RefreshCwIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { RoleWorkspace } from '../../demo/pages/RoleWorkspace'
import { can, ROLE_LABELS } from '../../auth/lib/permissions'
import {
  DashboardActivityTables,
  DashboardCharts,
  DashboardFilterBar,
  DashboardKpis,
  type DatePreset,
} from '../../dashboard'

export default function HomePage() {
  const { session } = useAuth()
  if (session && !can(session.activeBusiness.role, 'reports')) return <RoleWorkspace />
  return <DashboardWorkspace key={session?.activeBusiness.businessId} />
}

function DashboardWorkspace() {
  const { session } = useAuth()

  const activeBusiness = session?.activeBusiness
  const branches = activeBusiness?.branches || []
  const currency = activeBusiness?.currency || 'GHS'

  // Dashboard Filters State
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [datePreset, setDatePreset] = useState<DatePreset>('today')
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const initialRange = dateRange('7days', activeBusiness?.timezone)
  const [customStartDate, setCustomStartDate] = useState(initialRange.start)
  const [customEndDate, setCustomEndDate] = useState(initialRange.end)
  const [rangeError, setRangeError] = useState('')
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const handleExportCsv = () => {
    downloadCsv(`dashboard_${selectedBranchId}_${report.range.start}_${report.range.end}.csv`, [
      ['Date', 'Shop', 'Gross sales', 'Discounts', 'Tax (net)', 'Refunds', 'Net sales'],
      ...report.days.map((d) => [d.date, d.branch, d.gross, d.discount, d.tax, d.refunds, d.net]),
    ])
    setExportNotice('Downloaded the dashboard sales summary using the selected shops and dates.')
  }
  const lowStockItems = report.state.balances.filter((b) => b.initialized && b.onHand <= b.reorder && (selectedBranchId === 'all' || b.branchId === selectedBranchId)).map((b) => ({ ...b, name: b.productName, branch: b.branchName, stock: b.onHand }))
  const tillsList = report.state.transfers.filter((t) => selectedBranchId === 'all' || t.fromBranchId === selectedBranchId || t.toBranchId === selectedBranchId).map((t) => ({
    name: t.productName, code: t.id, branch: `${t.fromBranch} → ${t.toBranch}`, status: t.status,
    lastSync: `${t.dispatchedQty} sent · ${t.receivedQty ?? 0} accepted · ${t.writtenOffQty} written off`,
  }))

  return (
    <div className="space-y-3.5 pb-8">
      <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-ink">{activeBusiness ? ROLE_LABELS[activeBusiness.role] : ''} overview · {branches.map((b) => b.name).join(', ')}</p><Link to="/approvals" className="text-sm font-semibold text-primary underline">Review staff requests</Link></div>
      {rangeError && <Alert variant="danger">{rangeError}</Alert>}
      {report.provisional && <Alert variant="warning">Totals include recorded sales awaiting sync or review.</Alert>}
      {/* CSV Export Notification Banner */}
      {exportNotice && (
        <Alert
          variant="success"
          onDismiss={() => setExportNotice(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {exportNotice}
        </Alert>
      )}

      {/* Compact Interactive Date & Branch Filter Bar */}
      <DashboardFilterBar
        branches={branches}
        selectedBranchId={selectedBranchId}
        onSelectBranch={setSelectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onSelectDatePreset={setDatePreset}
        onExportCsv={handleExportCsv}
        onCustomDateChange={(start, end) => {
          if (!start || !end || start > end) { setRangeError('Choose a valid start and end date.'); return }
          setRangeError('')
          setCustomStartDate(start)
          setCustomEndDate(end)
        }}
      />

      {/* Compact Real-Time KPIs & Trend Statistics */}
      <DashboardKpis
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Recharts Data Visualizations (Sales Trends & Tender Distribution) */}
      <DashboardCharts
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Compact Multi-Tab Interactive Tables (Sales, Movements, Reconciliation) */}
      <DashboardActivityTables
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Compact Operational Tables: Low Stock & Tills */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* Table Widget 1: Low Stock Alerts */}
        <div className="rounded-xl border border-amber-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-amber-50/75 border-b border-amber-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-amber-100/90 text-amber-800">
                <BoxesIcon className="h-4 w-4" />
              </div>
              <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                Current Low Stock
              </h3>
            </div>
            <Link
              to="/inventory"
              className="text-xs font-semibold text-amber-800 hover:underline shrink-0 whitespace-nowrap"
            >
              Manage &rarr;
            </Link>
          </div>

          <div className="divide-y divide-amber-100/80">
            {lowStockItems.length === 0 && <p className="p-4 text-sm text-ink-muted">No low-stock alerts for the selected shops.</p>}
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className="px-4 py-2.5 flex items-center justify-between text-sm gap-3 even:bg-amber-50/30 hover:bg-amber-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ThumbnailImage
                    src={item.image}
                    alt={item.name}
                    className="h-9 w-9 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{item.name}</div>
                    <div className="text-xs text-ink-muted truncate">{item.branch}</div>
                  </div>
                </div>

                <span className="inline-flex items-center rounded-full bg-rose-100/90 px-2.5 py-0.5 text-xs font-bold text-rose-800 whitespace-nowrap tabular-nums shrink-0">
                  {item.stock} left
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Table Widget 2: Till Sync */}
        <div className="rounded-xl border border-emerald-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-emerald-50/75 border-b border-emerald-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-emerald-100/90 text-emerald-800">
                <RefreshCwIcon className="h-4 w-4" />
              </div>
              <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                Stock Transfers
              </h3>
            </div>
            <Link
              to="/inventory/transfers"
              className="text-xs font-semibold text-emerald-800 hover:underline shrink-0 whitespace-nowrap"
            >
              All Transfers &rarr;
            </Link>
          </div>

          <div className="divide-y divide-emerald-100/80">
            {tillsList.length === 0 && <p className="p-4 text-sm text-ink-muted">No transfers yet. Create one to move stock between shops.</p>}
            {tillsList.map((till) => (
              <div
                key={till.code}
                className="px-4 py-2.5 flex items-center justify-between text-sm gap-3 even:bg-emerald-50/30 hover:bg-emerald-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-700 shrink-0">
                    <StoreIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{till.name}</div>
                    <div className="text-xs text-ink-muted truncate">
                      {till.branch} &middot; {till.lastSync}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-xs font-bold text-emerald-800 whitespace-nowrap shrink-0">
                  {till.status === 'Received' && <CheckCircleIcon className="h-3 w-3 shrink-0" />}
                  <span>{till.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
