import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  AuditCategory,
  ExceptionItem,
  ExceptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DownloadIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'

const AUDIT_CATEGORIES: ('All' | AuditCategory)[] = [
  'All',
  'Catalogue',
  'Stock',
  'Sales',
  'Shifts',
  'Staff',
  'Branches',
  'Subscription',
  'Exceptions',
  'Platform',
]

export function AuditHistoryPage() {
  const { auditLogs, exceptions, resolveException } = useWorkspaceData()

  const [activeTab, setActiveTab] = useState<'audit' | 'exceptions'>('audit')
  const [categoryFilter, setCategoryFilter] = useState<'All' | AuditCategory>('All')
  const [exceptionStatusFilter, setExceptionStatusFilter] = useState<'All' | ExceptionStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [outcomes, setOutcomes] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'warning'; message: string } | null>(
    null,
  )

  const filteredAudit = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return auditLogs.filter((entry) => {
      if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false
      if (!q) return true
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.entityRef.toLowerCase().includes(q) ||
        entry.branchName.toLowerCase().includes(q)
        || (entry.details || '').toLowerCase().includes(q)
      )
    })
  }, [auditLogs, categoryFilter, searchQuery])

  const filteredExceptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return exceptions.filter((exc) => {
      if (exceptionStatusFilter !== 'All' && exc.status !== exceptionStatusFilter) return false
      if (!q) return true
      return (
        exc.summary.toLowerCase().includes(q) ||
        exc.type.toLowerCase().includes(q) ||
        exc.referenceId.toLowerCase().includes(q) ||
        exc.branchName.toLowerCase().includes(q)
      )
    })
  }, [exceptions, exceptionStatusFilter, searchQuery])

  const openExceptionsCount = exceptions.filter(
    (e) => e.status === 'Open' || e.status === 'Under Review',
  ).length

  const totalItems = activeTab === 'audit' ? filteredAudit.length : filteredExceptions.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedAudit = filteredAudit.slice(start, start + pageSize)
  const paginatedExceptions = filteredExceptions.slice(start, start + pageSize)

  const handleExportAuditCsv = () => {
    downloadCsvFile(`audit_history_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Timestamp', 'Category', 'Action', 'Summary', 'Actor', 'Role', 'Branch', 'Reference', 'Details'],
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
    setFeedback({ variant: 'success', message: `Exported ${filteredAudit.length} audit entries to CSV.` })
  }

  const handleResolve = (exc: ExceptionItem, decision: ExceptionStatus) => {
    const note = (decisionNotes[exc.id] || '').trim()
    if (!note) {
      setFeedback({
        variant: 'warning',
        message: `Enter a reason / resolution note before marking ${exc.id} as ${decision}.`,
      })
      return
    }
    try { resolveException(exc.id, decision, note, outcomes[exc.id]) }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to save decision.' }); return }
    setDecisionNotes((prev) => ({ ...prev, [exc.id]: '' }))
    setFeedback({
      variant: 'success',
      message: `${exc.id} (${exc.type}) updated to ${decision}. Decision recorded in Audit History.`,
    })
  }

  const severityBadge = (sev: ExceptionItem['severity']) => {
    if (sev === 'High') return 'bg-rose-100 text-rose-800'
    if (sev === 'Medium') return 'bg-amber-100 text-amber-900'
    return 'bg-slate-100 text-slate-700'
  }

  const statusBadge = (status: ExceptionStatus) => {
    if (status === 'Open') return 'bg-rose-100 text-rose-800'
    if (status === 'Under Review') return 'bg-amber-100 text-amber-900'
    if (status === 'Resolved') return 'bg-emerald-100 text-emerald-800'
    return 'bg-slate-200 text-slate-700'
  }

  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {/* Header & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            Audit History &amp; Exception Reviews
          </h1>
          <p className="text-xs text-ink-muted">
            Recorded history of catalogue, stock, sales, shifts, refunds, approvals, and exception decisions
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAuditCsv}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Recorded Audit Events</span>
            <ShieldCheckIcon className="h-4 w-4 text-primary" />
          </div>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1.5">
            {auditLogs.length}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-rose-500 bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Open Exceptions</span>
            <AlertTriangleIcon className="h-4 w-4 text-rose-600" />
          </div>
          <p className="font-heading text-xl font-bold text-rose-700 tabular-nums mt-1.5">
            {openExceptionsCount}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-4 shadow-2xs">
          <div className="flex items-center justify-between text-ink-muted text-xs font-bold uppercase">
            <span>Resolved Exceptions</span>
            <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="font-heading text-xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {exceptions.filter((e) => e.status === 'Resolved' || e.status === 'Dismissed').length}
          </p>
        </div>
      </div>

      {/* Main Card */}
      <div className="rounded-xl border border-primary/15 bg-surface shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-primary/15 bg-selected/45 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('audit')
                setCurrentPage(1)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'bg-surface/80 text-ink-muted hover:text-ink border border-divider/60'
              }`}
            >
              <span>Audit Log</span>
              <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px] font-bold">
                {filteredAudit.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('exceptions')
                setCurrentPage(1)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'exceptions'
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : 'bg-surface/80 text-ink-muted hover:text-ink border border-divider/60'
              }`}
            >
              <span>Exceptions &amp; Reviews</span>
              <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px] font-bold">
                {openExceptionsCount} open
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'audit' ? (
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as 'All' | AuditCategory)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                {AUDIT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Categories' : c}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Filter exceptions by status"
                value={exceptionStatusFilter}
                onChange={(e) => {
                  setExceptionStatusFilter(e.target.value as 'All' | ExceptionStatus)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                {(['All', 'Open', 'Under Review', 'Resolved', 'Dismissed'] as const).map((st) => (
                  <option key={st} value={st}>
                    {st === 'All' ? 'All Statuses' : st}
                  </option>
                ))}
              </select>
            )}

            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search ref, actor, summary..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Audit Table */}
        {activeTab === 'audit' && (
          <div className="overflow-x-auto">
            {paginatedAudit.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No audit entries match your current filter.
              </div>
            ) : (
              <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-primary/15 bg-selected/30 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <th className="py-2.5 px-4">Time / Ref</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Event</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-4">Branch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/40">
                  {paginatedAudit.map((entry) => (
                    <tr key={entry.id} className="even:bg-selected/20 hover:bg-selected/45 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-ink">{entry.entityRef}</div>
                        <div className="text-[11px] text-ink-muted">
                          {new Date(entry.timestamp).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex rounded-md border border-divider bg-app px-2 py-0.5 text-[11px] font-semibold text-ink">
                          {entry.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-md">
                        <div className="font-semibold text-ink">{entry.action}</div>
                        <div className="text-xs text-ink-muted">{entry.summary}</div>
                        {entry.details && (
                          <div className="text-[11px] text-ink-muted/85 mt-0.5 italic">
                            Note: {entry.details}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink">{entry.actor}</div>
                        <div className="text-[11px] text-ink-muted">{entry.role}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted whitespace-nowrap">
                        {entry.branchName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Exceptions Review Cards */}
        {activeTab === 'exceptions' && (
          <div className="divide-y divide-divider/60">
            {paginatedExceptions.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No exceptions match this filter.
              </div>
            ) : (
              paginatedExceptions.map((exc) => (
                <div key={exc.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-ink">{exc.id}</span>
                        <span className="rounded-md border border-divider bg-app px-2 py-0.5 text-[11px] font-semibold text-ink">
                          {exc.type}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${severityBadge(exc.severity)}`}>
                          {exc.severity}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge(exc.status)}`}>
                          {exc.status}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-ink">{exc.summary}</h3>
                      <p className="text-xs text-ink-muted">{exc.details}</p>
                      <p className="text-[11px] text-ink-muted">
                        Ref: <span className="font-mono font-semibold text-ink">{exc.referenceId}</span> ·{' '}
                        {exc.branchName} · Reported by {exc.reportedBy} ·{' '}
                        {Number.isFinite(Date.parse(exc.createdAt)) ? new Date(exc.createdAt).toLocaleString() : 'Time unavailable'}
                      </p>
                    </div>
                  </div>

                  {exc.actionPath && <Link to={exc.actionPath} className="inline-block text-xs font-semibold text-primary underline">{exc.type === 'Disputed Sale' ? 'Open sale and refund actions' : exc.type === 'Negative Stock' ? 'Recount and correct stock' : exc.type === 'Sync Failure' ? 'Open sync investigation' : 'Review adjustment approval'} →</Link>}
                  {exc.history && exc.history.length > 0 && <ol className="space-y-2 rounded-lg border border-divider bg-app p-3 text-xs">{exc.history.map((entry, index) => <li key={index}><strong>{entry.status} · {entry.actor}</strong> · {new Date(entry.at).toLocaleString()}<p>{entry.outcome && `${entry.outcome}: `}{entry.note}</p></li>)}</ol>}
                  {!exc.history?.length && exc.decisionNote && (
                    <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-xs text-emerald-950">
                      <strong>Recorded Decision ({exc.resolvedBy}):</strong> {exc.decisionNote}
                    </div>
                  )}

                  {(exc.status === 'Open' || exc.status === 'Under Review') && (
                    <div className="space-y-2">
                    {exc.type === 'Disputed Sale' && <label className="block text-xs font-semibold">Dispute outcome<select value={outcomes[exc.id] || ''} onChange={(e) => setOutcomes((prev) => ({ ...prev, [exc.id]: e.target.value }))} className="ml-2 rounded-lg border border-divider bg-surface p-2"><option value="">Choose before closing</option><option value="refund-posted">Refund posted on sale</option><option value="no-refund">No refund warranted</option></select></label>}
                    <p className="text-xs text-ink-muted">Complete the linked corrective action before resolving or dismissing. Record the evidence in your decision reason.</p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Record investigation reason or decision note..."
                        value={decisionNotes[exc.id] || ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({ ...prev, [exc.id]: e.target.value }))
                        }
                        className="h-9 flex-1 rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {exc.status === 'Open' && (
                          <button
                            type="button"
                            onClick={() => handleResolve(exc, 'Under Review')}
                            className="h-9 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                          >
                            Mark Under Review
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleResolve(exc, 'Resolved')}
                          className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(exc, 'Dismissed')}
                          className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink-muted hover:text-ink transition cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        <TablePagination
          currentPage={safePage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel={activeTab === 'audit' ? 'events' : 'exceptions'}
        />
      </div>
    </div>
  )
}

export default AuditHistoryPage
