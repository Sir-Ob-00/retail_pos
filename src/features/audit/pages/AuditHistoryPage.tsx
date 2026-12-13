import { useMemo, useState } from 'react'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  AuditCategory,
  AuditEntry,
  ExceptionItem,
  ExceptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  DownloadIcon,
  EyeIcon,
  PrinterIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { PlatformAuditEventsView } from '../../platform/components/PlatformAuditEventsView'
import { LiveBusinessAuditEventsView } from '../components/LiveBusinessAuditEventsView'
import { useDemo } from '../../demo/context/useDemo'
import { reviewApproval } from '../../demo/lib/approvals'
import { AuditEventDrawer } from '../components/AuditEventDrawer'
import { ExceptionReviewCards } from '../components/ExceptionReviewCards'
import {
  ALL_AUDIT_CATEGORIES,
  MERCHANT_AUDIT_CATEGORIES,
  categoryBadgeClass,
  formatAuditTimestamp,
  isWithinDateWindow,
  type AuditDateRange,
} from '../lib/auditHelpers'

type ExceptionStatusFilter = 'All' | 'OpenOnly' | 'ClosedOnly' | ExceptionStatus
type AuditViewMode = 'cards' | 'list'

function GridSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

export function AuditHistoryPage() {
  const { session } = useAuth()
  if (session?.activeBusiness.role === 'platform_operator') {
    return <PlatformAuditEventsView />
  }
  if (session?.token && session.activeBusiness.businessId && session.activeBusiness.businessId !== 'unassigned') {
    return <LiveBusinessAuditEventsView />
  }
  return <MerchantAuditHistoryPage />
}

function MerchantAuditHistoryPage() {
  const { session, user } = useAuth()
  const { auditLogs, exceptions, branches: wsBranches = [], resolveException } = useWorkspaceData()
  const { state: demoState, mutate: demoMutate } = useDemo()

  const role = session?.activeBusiness.role
  const isSuperAdmin = role === 'platform_operator'
  const canExport = can(role, 'export')
  const canReviewApprovals = can(role, 'approvals.review')
  const sessionBranches = session?.activeBusiness.branches
  const categories = isSuperAdmin ? ALL_AUDIT_CATEGORIES : MERCHANT_AUDIT_CATEGORIES

  const [activeTab, setActiveTab] = useState<'audit' | 'exceptions'>('audit')
  const [viewMode, setViewMode] = useState<AuditViewMode>('cards')
  const [shopFilter, setShopFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState<'All' | AuditCategory>('All')
  const [dateRange, setDateRange] = useState<AuditDateRange>('all')
  const [exceptionStatusFilter, setExceptionStatusFilter] = useState<ExceptionStatusFilter>('All')
  const [severityFilter, setSeverityFilter] = useState<'All' | ExceptionItem['severity']>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [selectedEvent, setSelectedEvent] = useState<AuditEntry | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning'
    message: string
  } | null>(null)

  const shopNames = useMemo(() => {
    const names = new Set<string>()
    const sourceBranches = wsBranches.length > 0 ? wsBranches : sessionBranches || []
    for (const b of sourceBranches) {
      if (b.name) names.add(b.name)
    }
    for (const entry of auditLogs) {
      if (entry.branchName) names.add(entry.branchName)
    }
    for (const exc of exceptions) {
      if (exc.branchName) names.add(exc.branchName)
    }
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [wsBranches, sessionBranches, auditLogs, exceptions])

  const filteredAudit = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return auditLogs.filter((entry) => {
      if (shopFilter !== 'all' && entry.branchName !== shopFilter) return false
      if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false
      if (!isWithinDateWindow(entry.timestamp, dateRange)) return false
      if (!q) return true
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.role.toLowerCase().includes(q) ||
        entry.entityRef.toLowerCase().includes(q) ||
        entry.branchName.toLowerCase().includes(q) ||
        (entry.details || '').toLowerCase().includes(q)
      )
    })
  }, [auditLogs, shopFilter, categoryFilter, dateRange, searchQuery])

  const filteredExceptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return exceptions.filter((exc) => {
      if (shopFilter !== 'all' && exc.branchName !== shopFilter) return false
      if (exceptionStatusFilter === 'OpenOnly') {
        if (exc.status !== 'Open' && exc.status !== 'Under Review') return false
      } else if (exceptionStatusFilter === 'ClosedOnly') {
        if (exc.status !== 'Resolved' && exc.status !== 'Dismissed') return false
      } else if (exceptionStatusFilter !== 'All' && exc.status !== exceptionStatusFilter) {
        return false
      }
      if (severityFilter !== 'All' && exc.severity !== severityFilter) return false
      if (!q) return true
      return (
        exc.id.toLowerCase().includes(q) ||
        exc.summary.toLowerCase().includes(q) ||
        exc.details.toLowerCase().includes(q) ||
        exc.type.toLowerCase().includes(q) ||
        exc.referenceId.toLowerCase().includes(q) ||
        exc.branchName.toLowerCase().includes(q) ||
        exc.reportedBy.toLowerCase().includes(q)
      )
    })
  }, [exceptions, shopFilter, exceptionStatusFilter, severityFilter, searchQuery])

  const openExceptionsCount = useMemo(
    () => exceptions.filter((e) => e.status === 'Open' || e.status === 'Under Review').length,
    [exceptions],
  )
  const highSeverityOpenCount = useMemo(
    () =>
      exceptions.filter(
        (e) => e.severity === 'High' && (e.status === 'Open' || e.status === 'Under Review'),
      ).length,
    [exceptions],
  )
  const resolvedExceptionsCount = useMemo(
    () => exceptions.filter((e) => e.status === 'Resolved' || e.status === 'Dismissed').length,
    [exceptions],
  )

  const hasFilters =
    shopFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    (activeTab === 'audit'
      ? categoryFilter !== 'All' || dateRange !== 'all'
      : exceptionStatusFilter !== 'All' || severityFilter !== 'All')

  const resetFilters = () => {
    setShopFilter('all')
    setCategoryFilter('All')
    setDateRange('all')
    setExceptionStatusFilter('All')
    setSeverityFilter('All')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalItems = activeTab === 'audit' ? filteredAudit.length : filteredExceptions.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedAudit = filteredAudit.slice(start, start + pageSize)
  const paginatedExceptions = filteredExceptions.slice(start, start + pageSize)

  const handleExportCsv = () => {
    if (!canExport || totalItems === 0) return
    const todayStamp = new Date().toISOString().slice(0, 10)
    if (activeTab === 'audit') {
      downloadCsvFile(`audit_history_${todayStamp}.csv`, [
        ['ID', 'Timestamp', 'Category', 'Action', 'Summary', 'Actor', 'Role', 'Shop', 'Reference', 'Details'],
        ...filteredAudit.map((a) => [
          a.id,
          a.timestamp,
          a.category,
          a.action,
          a.summary,
          a.actor,
          a.role,
          a.branchName,
          a.entityRef,
          a.details || '',
        ]),
      ])
      setFeedback({
        variant: 'success',
        message: `Exported ${filteredAudit.length} audit event${filteredAudit.length === 1 ? '' : 's'} to CSV.`,
      })
    } else {
      downloadCsvFile(`exceptions_${todayStamp}.csv`, [
        ['ID', 'Type', 'Severity', 'Status', 'Shop', 'Reference', 'Summary', 'Details', 'Reported By', 'Created At', 'Decision Note'],
        ...filteredExceptions.map((e) => [
          e.id,
          e.type,
          e.severity,
          e.status,
          e.branchName,
          e.referenceId,
          e.summary,
          e.details,
          e.reportedBy,
          e.createdAt,
          e.decisionNote || '',
        ]),
      ])
      setFeedback({
        variant: 'success',
        message: `Exported ${filteredExceptions.length} exception${filteredExceptions.length === 1 ? '' : 's'} to CSV.`,
      })
    }
  }

  const handleResolveException = (
    exc: ExceptionItem,
    decision: ExceptionStatus,
    rawNote: string,
    outcome?: string,
  ): boolean => {
    const note = rawNote.trim()
    if (!note) {
      setFeedback({
        variant: 'warning',
        message: `Enter a reason / resolution note before marking ${exc.id} as ${decision}.`,
      })
      return false
    }
    try {
      resolveException(exc.id, decision, note, outcome)
      setFeedback({
        variant: 'success',
        message: `${exc.id} (${exc.type}) updated to ${decision}. Decision recorded in Audit Log.`,
      })
      return true
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to save decision.',
      })
      return false
    }
  }

  const handleReviewAdjustment = (
    requestId: string,
    decision: 'approve' | 'reject',
    rawNote: string,
  ): boolean => {
    const note = rawNote.trim()
    if (!note) {
      setFeedback({
        variant: 'warning',
        message: 'Enter a review reason before approving or rejecting the adjustment.',
      })
      return false
    }
    try {
      demoMutate((current, actor) =>
        reviewApproval(current, requestId, decision, note, actor, new Date().toISOString()),
      )
      setFeedback({
        variant: 'success',
        message:
          decision === 'approve'
            ? `Approved and posted stock adjustment ${requestId}. You can now resolve the exception.`
            : `Rejected stock adjustment ${requestId}. You can now dismiss the exception.`,
      })
      return true
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to review adjustment request.',
      })
      return false
    }
  }

  const isAuditKpiActive = activeTab === 'audit'
  const isOpenKpiActive =
    activeTab === 'exceptions' &&
    exceptionStatusFilter === 'OpenOnly' &&
    severityFilter === 'All'
  const isHighKpiActive =
    activeTab === 'exceptions' &&
    severityFilter === 'High' &&
    exceptionStatusFilter === 'OpenOnly'
  const isResolvedKpiActive =
    activeTab === 'exceptions' && exceptionStatusFilter === 'ClosedOnly'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Audit &amp; Exceptions
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Recorded activity across catalogue, stock, sales, shifts, refunds, and exception reviews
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
            <button
              type="button"
              disabled={totalItems === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>{activeTab === 'audit' ? 'Export Audit CSV' : 'Export Exceptions CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('audit')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isAuditKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Audit Events</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {auditLogs.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Recorded actions</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('exceptions')
            setExceptionStatusFilter((prev) =>
              isOpenKpiActive || prev === 'OpenOnly' ? 'All' : 'OpenOnly',
            )
            setSeverityFilter('All')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isOpenKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Open Exceptions</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              openExceptionsCount > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {openExceptionsCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Awaiting review</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('exceptions')
            if (isHighKpiActive) {
              setSeverityFilter('All')
              setExceptionStatusFilter('All')
            } else {
              setSeverityFilter('High')
              setExceptionStatusFilter('OpenOnly')
            }
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isHighKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">High Severity</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              highSeverityOpenCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {highSeverityOpenCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Priority open cases</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('exceptions')
            setExceptionStatusFilter((prev) => (prev === 'ClosedOnly' ? 'All' : 'ClosedOnly'))
            setSeverityFilter('All')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isResolvedKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Resolved</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {resolvedExceptionsCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Closed &amp; dismissed</p>
        </button>
      </div>

      {/* Main Container */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Full-Bleed Gray Tab Header */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between bg-gray-200/80 border-b border-divider px-4 sm:px-5 py-3">
          <div
            className="inline-flex rounded-lg border border-divider bg-surface/80 p-0.5 self-start"
            role="tablist"
            aria-label="Audit workspace tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'audit'}
              onClick={() => {
                setActiveTab('audit')
                setCurrentPage(1)
              }}
              className={`inline-flex h-7.5 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>Audit Log</span>
              <span className="tabular-nums text-[11px] opacity-85">({filteredAudit.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'exceptions'}
              onClick={() => {
                setActiveTab('exceptions')
                setCurrentPage(1)
              }}
              className={`inline-flex h-7.5 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'exceptions'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>Exceptions &amp; Reviews</span>
              <span className="tabular-nums text-[11px] opacity-85">
                ({openExceptionsCount} open)
              </span>
            </button>
          </div>

          <span className="text-xs text-ink-muted tabular-nums">
            {totalItems} {activeTab === 'audit' ? 'event' : 'exception'}
            {totalItems === 1 ? '' : 's'}
          </span>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between border-b border-divider px-4 sm:px-5 py-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-60">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder={
                  activeTab === 'audit'
                    ? 'Search ref, actor, action, notes...'
                    : 'Search ref, type, summary, reporter...'
                }
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
              <select
                aria-label="Filter by shop"
                value={shopFilter}
                onChange={(e) => {
                  setShopFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value="all">All Shops</option>
                {shopNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === 'audit' ? (
              <>
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as 'All' | AuditCategory)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="All">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by date range"
                  value={dateRange}
                  onChange={(e) => {
                    setDateRange(e.target.value as AuditDateRange)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7days">Last 7 Days</option>
                  <option value="30days">Last 30 Days</option>
                </select>
              </>
            ) : (
              <>
                <select
                  aria-label="Filter exceptions by status"
                  value={exceptionStatusFilter}
                  onChange={(e) => {
                    setExceptionStatusFilter(e.target.value as ExceptionStatusFilter)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="All">All Statuses</option>
                  <option value="OpenOnly">Open &amp; Under Review</option>
                  <option value="Open">Open</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Dismissed">Dismissed</option>
                  <option value="ClosedOnly">Resolved &amp; Dismissed</option>
                </select>

                <select
                  aria-label="Filter exceptions by severity"
                  value={severityFilter}
                  onChange={(e) => {
                    setSeverityFilter(e.target.value as 'All' | ExceptionItem['severity'])
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="All">All Severities</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <XIcon className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {activeTab === 'audit' && (
            <div
              className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5 self-start xl:self-auto shrink-0"
              role="group"
              aria-label="Audit log view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg />
                <span>List</span>
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: Audit Log */}
        {activeTab === 'audit' &&
          (filteredAudit.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
                <ShieldCheckIcon className="h-5 w-5" />
              </div>
              <p className="font-heading text-sm font-bold text-ink">
                No audit events match your filter
              </p>
              <p className="text-xs text-ink-muted">
                Try clearing your search or broadening the selected shop, category, or date window.
              </p>
              {hasFilters && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-app transition cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </div>
              )}
            </div>
          ) : viewMode === 'cards' ? (
            /* Compact 3-per-row Audit Cards */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
              {paginatedAudit.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => setSelectedEvent(entry)}
                  className="relative rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${categoryBadgeClass(
                      entry.category,
                    )}`}
                  >
                    {entry.category}
                  </span>

                  <div className="space-y-1.5 pr-20 min-w-0">
                    <p className="font-mono text-[11px] font-semibold text-ink-muted truncate">
                      {entry.entityRef}
                    </p>
                    <h3 className="font-heading text-sm font-bold text-ink line-clamp-1">
                      {entry.action}
                    </h3>
                    <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                      {entry.summary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">
                        {entry.actor} · {entry.branchName}
                      </p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {formatAuditTimestamp(entry.timestamp)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedEvent(entry)
                      }}
                      title="Inspect event details"
                      aria-label={`Inspect ${entry.action}`}
                      className="inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                    >
                      <EyeIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Clean Audit Table */
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-5">Time &amp; Ref</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Event</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Shop</th>
                    <th className="py-2.5 px-5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedAudit.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedEvent(entry)}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-ink">{entry.entityRef}</div>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {formatAuditTimestamp(entry.timestamp)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${categoryBadgeClass(
                            entry.category,
                          )}`}
                        >
                          {entry.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-md">
                        <div className="font-semibold text-ink">{entry.action}</div>
                        <div className="text-xs text-ink-muted line-clamp-1">{entry.summary}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink">{entry.actor}</div>
                        <div className="text-[11px] text-ink-muted">{entry.role}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                        {entry.branchName}
                      </td>
                      <td
                        className="py-3 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(entry)}
                          title="Inspect event details"
                          aria-label={`Inspect ${entry.action}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {/* TAB 2: Exceptions & Reviews */}
        {activeTab === 'exceptions' && (
          <ExceptionReviewCards
            exceptions={paginatedExceptions}
            approvals={demoState.approvals}
            canReviewApprovals={canReviewApprovals}
            currentUserId={user?.id}
            hasFilters={hasFilters}
            onResetFilters={resetFilters}
            onResolveException={handleResolveException}
            onReviewAdjustment={handleReviewAdjustment}
          />
        )}

        {totalItems > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={totalItems}
            pageSize={pageSize}
            pageSizeOptions={[9, 18, 27]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setCurrentPage(1)
            }}
            itemLabel={activeTab === 'audit' ? 'events' : 'exceptions'}
          />
        )}
      </section>

      {selectedEvent && (
        <AuditEventDrawer entry={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
    </div>
  )
}

export default AuditHistoryPage
