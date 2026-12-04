import { useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import {
  DashboardActivityTables,
  DashboardCharts,
  DashboardCustomerSection,
  DashboardFilterBar,
  DashboardKpis,
  type DatePreset,
} from '../../dashboard'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { dateRange, downloadCsv } from '../../demo/lib/reporting'
import { RoleWorkspace } from '../../demo/pages/RoleWorkspace'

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

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [datePreset, setDatePreset] = useState<DatePreset>('today')
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const initialRange = dateRange('7days', activeBusiness?.timezone)
  const [customStartDate, setCustomStartDate] = useState(initialRange.start)
  const [customEndDate, setCustomEndDate] = useState(initialRange.end)
  const [rangeError, setRangeError] = useState('')

  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const pendingApprovals = report.state.approvals.filter((a) => a.status === 'Pending').length

  const handleExportCsv = () => {
    downloadCsv(`dashboard_${selectedBranchId}_${report.range.start}_${report.range.end}.csv`, [
      ['Date', 'Shop', 'Gross sales', 'Discounts', 'Tax (net)', 'Refunds', 'Net sales'],
      ...report.days.map((d) => [d.date, d.branch, d.gross, d.discount, d.tax, d.refunds, d.net]),
    ])
    setExportNotice('Sales summary exported to CSV.')
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Overview
        </h1>
        {pendingApprovals > 0 && (
          <Link
            to="/approvals"
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-app transition"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span>
              {pendingApprovals} pending approval{pendingApprovals > 1 ? 's' : ''}
            </span>
          </Link>
        )}
      </div>

      {rangeError && <Alert variant="danger">{rangeError}</Alert>}
      {exportNotice && (
        <Alert variant="success" onDismiss={() => setExportNotice(null)} className="text-sm">
          {exportNotice}
        </Alert>
      )}

      {/* Filter & Action Toolbar */}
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
          if (!start || !end || start > end) {
            setRangeError('Select a valid start and end date.')
            return
          }
          setRangeError('')
          setCustomStartDate(start)
          setCustomEndDate(end)
        }}
      />

      {/* Unified 4-Column Executive KPI Strip */}
      <DashboardKpis
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Sales Trend & Payment Methods */}
      <DashboardCharts
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Customer Insights Charts & Customers Table */}
      <DashboardCustomerSection
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />

      {/* Unified Activity Ledger (Sales, Stock Movements, Cash Shifts, Low Stock) */}
      <DashboardActivityTables
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
      />
    </div>
  )
}
