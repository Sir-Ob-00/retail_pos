import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { AlertTriangleIcon, ArrowRightIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { canonicalBranchId } from '../../branches/lib/archive'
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

interface AttentionItem {
  id: string
  label: string
  detail: string
  href: string
  tone: 'danger' | 'warning' | 'info'
}

function DashboardWorkspace() {
  const { session } = useAuth()
  const { tills, exceptions, transfers, subscription } = useWorkspaceData()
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

  // Single memoized report computation shared across all dashboard sections
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)

  const selectedBranchLabel =
    selectedBranchId === 'all'
      ? 'All Shops'
      : branches.find((b) => b.id === selectedBranchId)?.name || 'Selected Shop'

  const rangeLabel =
    report.range.start === report.range.end
      ? report.range.start
      : `${report.range.start} to ${report.range.end}`

  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = []
    const canonicalSelected =
      selectedBranchId === 'all' ? 'all' : canonicalBranchId(selectedBranchId)

    const offlineTills = tills.filter(
      (t) =>
        t.status === 'Offline' &&
        (canonicalSelected === 'all' || canonicalBranchId(t.branchId) === canonicalSelected),
    )
    if (offlineTills.length > 0) {
      const queued = offlineTills.reduce((sum, t) => sum + t.queuedEvents, 0)
      items.push({
        id: 'offline-tills',
        label: `${offlineTills.length} Offline ${offlineTills.length === 1 ? 'Till' : 'Tills'}`,
        detail: queued > 0 ? `${queued} queued to sync` : 'Reconnect to sync',
        href: '/sync',
        tone: 'danger',
      })
    }

    const pendingApprovals = report.state.approvals.filter((a) => a.status === 'Pending').length
    if (pendingApprovals > 0) {
      items.push({
        id: 'approvals',
        label: `${pendingApprovals} Pending ${pendingApprovals === 1 ? 'Approval' : 'Approvals'}`,
        detail: 'Waiting review',
        href: '/approvals',
        tone: 'warning',
      })
    }

    const shortfallCount = transfers.filter((t) => t.status === 'Shortfall').length
    if (shortfallCount > 0) {
      items.push({
        id: 'shortfalls',
        label: `${shortfallCount} Transfer ${shortfallCount === 1 ? 'Shortfall' : 'Shortfalls'}`,
        detail: 'Needs reconciliation',
        href: '/inventory/transfers',
        tone: 'warning',
      })
    }

    const openExceptions = exceptions.filter(
      (e) => e.status === 'Open' || e.status === 'Under Review',
    ).length
    if (openExceptions > 0) {
      items.push({
        id: 'exceptions',
        label: `${openExceptions} Open ${openExceptions === 1 ? 'Exception' : 'Exceptions'}`,
        detail: 'Audit review',
        href: '/audit',
        tone: 'warning',
      })
    }

    if (report.provisional) {
      items.push({
        id: 'provisional',
        label: 'Provisional Totals',
        detail: 'Includes unsynced offline sales',
        href: '/sync',
        tone: 'info',
      })
    }

    if (
      subscription.status === 'Past Due' ||
      subscription.status === 'Grace Period' ||
      subscription.status === 'Suspended'
    ) {
      items.push({
        id: 'subscription',
        label: `Subscription ${subscription.status}`,
        detail: 'Action required',
        href: '/subscriptions',
        tone: 'danger',
      })
    }

    return items
  }, [
    tills,
    selectedBranchId,
    report.state.approvals,
    report.provisional,
    transfers,
    exceptions,
    subscription.status,
  ])

  const handleExportCsv = () => {
    downloadCsv(`dashboard_${selectedBranchId}_${report.range.start}_${report.range.end}.csv`, [
      ['Date', 'Shop', 'Gross sales', 'Discounts', 'Tax (net)', 'Refunds', 'Net sales'],
      ...report.days.map((d) => [d.date, d.branch, d.gross, d.discount, d.tax, d.refunds, d.net]),
    ])
    setExportNotice('Sales summary exported to CSV.')
  }

  const attentionToneClass = (tone: AttentionItem['tone']) => {
    if (tone === 'danger') {
      return 'border-rose-200/80 bg-rose-50/70 text-rose-900 hover:bg-rose-50'
    }
    if (tone === 'warning') {
      return 'border-amber-200/80 bg-amber-50/70 text-amber-950 hover:bg-amber-50'
    }
    return 'border-sky-200/80 bg-sky-50/70 text-sky-900 hover:bg-sky-50'
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Executive Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Overview
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {activeBusiness?.businessName || 'Retail Workspace'} &middot; {selectedBranchLabel}{' '}
            &middot; <span className="tabular-nums">{rangeLabel}</span>
          </p>
        </div>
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

      {/* Contextual Needs-Attention Strip (only shown when operational actions are pending) */}
      {attentionItems.length > 0 && (
        <section
          aria-label="Items needing attention"
          className="rounded-xl border border-divider bg-surface p-3.5 sm:px-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
              <AlertTriangleIcon className="h-3.5 w-3.5 text-amber-700" />
              <span>Needs Attention</span>
            </div>
            <Link to="/notifications" className="text-xs font-semibold text-primary hover:underline">
              View Notifications &rarr;
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {attentionItems.map((item) => (
              <Link
                key={item.id}
                to={item.href}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${attentionToneClass(
                  item.tone,
                )}`}
              >
                <span className="font-bold">{item.label}</span>
                <span className="opacity-75">&middot; {item.detail}</span>
                <ArrowRightIcon className="h-3 w-3 shrink-0 opacity-75" />
              </Link>
            ))}
          </div>
        </section>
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

      {/* Sales Trend, Payment Methods, Dynamic Categories, Top Products / Shops */}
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
