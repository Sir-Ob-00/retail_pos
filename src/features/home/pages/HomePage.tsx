import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { AlertTriangleIcon, ShieldCheckIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import type { BranchAssignment } from '../../auth/types'
import { canonicalBranchId } from '../../branches/lib/archive'
import {
  DashboardActivityTables,
  DashboardCharts,
  DashboardCustomerSection,
  DashboardFilterBar,
  DashboardKpis,
  type DatePreset,
} from '../../dashboard'
import {
  buildDashboardExportRows,
  formatDateRangeSummary,
  matchesCanonicalBranch,
} from '../../dashboard/lib/dashboardHelpers'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { dateRange, downloadCsv } from '../../demo/lib/reporting'
import { RoleWorkspace } from '../../demo/pages/RoleWorkspace'
import { LiveHomeDashboardView } from '../components/LiveHomeDashboardView'
import { LiveRoleWorkspaceView } from '../components/LiveRoleWorkspaceView'

const DEFAULT_DASHBOARD_PRESET: DatePreset = '7days'

export default function HomePage() {
  const { session } = useAuth()
  if (session?.activeBusiness.role === 'cashier') return <Navigate to="/pos" replace />
  const hasLiveSession = Boolean(
    session?.token &&
      session.activeBusiness.businessId &&
      session.activeBusiness.businessId !== 'unassigned',
  )
  if (session && !can(session.activeBusiness.role, 'reports')) {
    return hasLiveSession ? (
      <LiveRoleWorkspaceView key={session.activeBusiness.businessId} />
    ) : (
      <RoleWorkspace />
    )
  }
  return hasLiveSession ? (
    <LiveHomeDashboardView key={session?.activeBusiness.businessId} />
  ) : (
    <DashboardWorkspace key={session?.activeBusiness.businessId} />
  )
}

function DashboardWorkspace() {
  const { session } = useAuth()
  const { branches: wsBranches = [], expenses = [], exceptions = [] } = useWorkspaceData()
  const activeBusiness = session?.activeBusiness
  const sessionBranches = activeBusiness?.branches
  const role = activeBusiness?.role
  const currency = activeBusiness?.currency || 'GHS'

  // Live active shops for the filter dropdown (owners see all active workspace shops; managers see assigned active shops)
  const branches: BranchAssignment[] = useMemo(() => {
    const activeWs = wsBranches.filter((b) => b.status === 'Active')
    if (activeWs.length === 0) return sessionBranches ?? []
    const assigned = sessionBranches ?? []
    const assignedCanonicals = new Set(assigned.map((b) => canonicalBranchId(b.id)))
    const scoped =
      role === 'business_owner' || role === 'platform_operator' || assigned.length === 0
        ? activeWs
        : activeWs.filter((b) => assignedCanonicals.has(canonicalBranchId(b.id)))
    return scoped.map((b) => ({
      id: canonicalBranchId(b.id),
      name: b.name,
      code: b.code,
      isHeadquarters: b.isHeadquarters,
    }))
  }, [wsBranches, sessionBranches, role])

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [datePreset, setDatePreset] = useState<DatePreset>(DEFAULT_DASHBOARD_PRESET)
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const initialRange = dateRange(DEFAULT_DASHBOARD_PRESET, activeBusiness?.timezone)
  const [customStartDate, setCustomStartDate] = useState(initialRange.start)
  const [customEndDate, setCustomEndDate] = useState(initialRange.end)
  const [rangeError, setRangeError] = useState('')

  // Single report computation shared across every dashboard section
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)

  const exportRows = useMemo(
    () => buildDashboardExportRows(report, expenses, selectedBranchId),
    [report, expenses, selectedBranchId],
  )

  const openExceptionsCount = useMemo(
    () =>
      exceptions.filter(
        (e) =>
          (e.status === 'Open' || e.status === 'Under Review') &&
          (!e.branchId || matchesCanonicalBranch(e.branchId, selectedBranchId)),
      ).length,
    [exceptions, selectedBranchId],
  )

  const lowStockAlertCount = useMemo(
    () =>
      report.state.balances.filter(
        (b) =>
          b.initialized &&
          b.onHand <= b.reorder &&
          matchesCanonicalBranch(b.branchId, selectedBranchId),
      ).length,
    [report.state.balances, selectedBranchId],
  )

  const selectedShopName =
    selectedBranchId === 'all'
      ? 'All Shops'
      : branches.find((b) => b.id === selectedBranchId)?.name || 'Selected Shop'
  const periodLabel = formatDateRangeSummary(report.range.start, report.range.end)

  const handleExportCsv = () => {
    if (exportRows.length === 0) return
    downloadCsv(
      `dashboard_${selectedBranchId}_${report.range.start}_${report.range.end}.csv`,
      exportRows,
    )
    setExportNotice('Dashboard sales & expense summary exported to CSV.')
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Sales Dashboard
        </h1>
        <p className="text-xs text-ink-muted">
          {selectedShopName}
          {periodLabel ? ` · ${periodLabel}` : ''}
        </p>
      </div>

      {/* Filter & Action Toolbar */}
      <DashboardFilterBar
        branches={branches}
        selectedBranchId={selectedBranchId}
        onSelectBranch={setSelectedBranchId}
        datePreset={datePreset}
        defaultDatePreset={DEFAULT_DASHBOARD_PRESET}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onSelectDatePreset={setDatePreset}
        onResetFilters={() => setRangeError('')}
        onExportCsv={handleExportCsv}
        canExport={exportRows.length > 0}
        onCustomDateChange={(start, end) => {
          if (!start || !end || start > end) {
            setRangeError('Select a valid start and end date.')
            return
          }
          setRangeError('')
          setCustomStartDate(start)
          setCustomEndDate(end)
        }}
      />

      {rangeError && (
        <Alert variant="danger" onDismiss={() => setRangeError('')} className="text-sm">
          {rangeError}
        </Alert>
      )}
      {exportNotice && (
        <Alert variant="success" onDismiss={() => setExportNotice(null)} className="text-sm">
          {exportNotice}
        </Alert>
      )}

      {/* Compact Attention Strip (only when action is needed) */}
      {(openExceptionsCount > 0 || lowStockAlertCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-amber-900 font-medium">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <AlertTriangleIcon className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span>Needs Attention:</span>
            </span>
            {lowStockAlertCount > 0 && (
              <span>
                {lowStockAlertCount} low-stock {lowStockAlertCount === 1 ? 'item' : 'items'}
              </span>
            )}
            {openExceptionsCount > 0 && (
              <span>
                {openExceptionsCount} open {openExceptionsCount === 1 ? 'exception' : 'exceptions'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {lowStockAlertCount > 0 && (
              <Link
                to="/inventory"
                className="font-semibold text-amber-900 hover:text-primary hover:underline"
              >
                Restock Inventory &rarr;
              </Link>
            )}
            {openExceptionsCount > 0 && (
              <Link
                to="/audit"
                className="inline-flex items-center gap-1 font-semibold text-amber-900 hover:text-primary hover:underline"
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>Review Exceptions &rarr;</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Unified 4-Column Uniform White KPI Cards */}
      <DashboardKpis
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        report={report}
      />

      {/* Sales Trend, Payment Methods, Categories, Top Products, Branches Performance & Expenses vs Sales */}
      <DashboardCharts
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        report={report}
      />

      {/* Customer Insights Charts (Top Customers & Revenue Mix) */}
      <DashboardCustomerSection
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        report={report}
      />

      {/* Consolidated Tabbed Operations Ledger */}
      <DashboardActivityTables
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        report={report}
      />
    </div>
  )
}
