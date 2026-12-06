import { useState } from 'react'
import { Link } from 'react-router'
import type { ExceptionItem, ExceptionStatus } from '../../../app/context/workspaceDataDef'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  XIcon,
} from '../../../shared/ui/icons'
import type { ApprovalRequest } from '../../demo/types'
import {
  exceptionStatusPill,
  formatAuditTimestamp,
  severityPill,
} from '../lib/auditHelpers'

interface ExceptionReviewCardsProps {
  exceptions: ExceptionItem[]
  approvals: ApprovalRequest[]
  canReviewApprovals: boolean
  currentUserId?: string
  hasFilters: boolean
  onResetFilters: () => void
  onResolveException: (
    exc: ExceptionItem,
    decision: ExceptionStatus,
    note: string,
    outcome?: string,
  ) => boolean
  onReviewAdjustment: (
    requestId: string,
    decision: 'approve' | 'reject',
    note: string,
  ) => boolean
}

export function ExceptionReviewCards({
  exceptions,
  approvals,
  canReviewApprovals,
  currentUserId,
  hasFilters,
  onResetFilters,
  onResolveException,
  onReviewAdjustment,
}: ExceptionReviewCardsProps) {
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({})
  const [outcomes, setOutcomes] = useState<Record<string, string>>({})

  if (exceptions.length === 0) {
    return (
      <div className="px-6 py-12 text-center space-y-2">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
          <AlertTriangleIcon className="h-5 w-5" />
        </div>
        <p className="font-heading text-sm font-bold text-ink">
          {hasFilters ? 'No matching exceptions' : 'No exceptions to review'}
        </p>
        <p className="text-xs text-ink-muted">
          {hasFilters
            ? 'Try adjusting or clearing your active filters.'
            : 'Negative stock, sync issues, manual adjustments, and sale disputes will appear here.'}
        </p>
        {hasFilters && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-app transition cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="divide-y divide-divider/60">
      {exceptions.map((exc) => {
        const linkedRequest =
          exc.type === 'Manual Adjustment'
            ? approvals.find((r) => r.id === (exc.relatedId || exc.referenceId))
            : undefined
        const isPendingAdjustment = linkedRequest?.status === 'Pending'
        const isSelfRequest = Boolean(
          linkedRequest && currentUserId && linkedRequest.requestedById === currentUserId,
        )
        const showExternalLink = Boolean(exc.actionPath && exc.actionPath !== '/audit')

        return (
          <article key={exc.id} className="p-4 sm:p-5 space-y-3.5">
            {/* Top Row: IDs & Pills */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-ink">{exc.id}</span>
                  <span className="inline-flex rounded-full border border-divider bg-app px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                    {exc.type}
                  </span>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${severityPill(
                      exc.severity,
                    )}`}
                  >
                    {exc.severity} Severity
                  </span>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${exceptionStatusPill(
                      exc.status,
                    )}`}
                  >
                    {exc.status}
                  </span>
                </div>

                <h3 className="font-heading text-sm font-bold text-ink">{exc.summary}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{exc.details}</p>
                <p className="text-[11px] text-ink-muted">
                  Ref: <span className="font-mono font-semibold text-ink">{exc.referenceId}</span> ·{' '}
                  {exc.branchName} · Reported by {exc.reportedBy} ·{' '}
                  <span className="tabular-nums">{formatAuditTimestamp(exc.createdAt)}</span>
                </p>
              </div>

              {showExternalLink && exc.actionPath && (
                <Link
                  to={exc.actionPath}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-primary/30 bg-selected/45 px-3 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition self-start"
                >
                  <span>
                    {exc.type === 'Disputed Sale'
                      ? 'Open Sale & Refunds'
                      : exc.type === 'Negative Stock'
                        ? 'Recount Stock'
                        : 'Open Sync Investigation'}
                  </span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {/* Inline Adjustment Approval Panel (eliminates removed /approvals deadlock) */}
            {linkedRequest && (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-ink">
                    Linked Adjustment Request{' '}
                    <span className="font-mono text-ink-muted">({linkedRequest.id})</span>
                  </p>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                      linkedRequest.status === 'Used' || linkedRequest.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                        : linkedRequest.status === 'Rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200/80'
                          : 'bg-amber-50 text-amber-900 border-amber-200/80'
                    }`}
                  >
                    {linkedRequest.status === 'Used' ? 'Approved & Posted' : linkedRequest.status}
                  </span>
                </div>

                {isPendingAdjustment ? (
                  canReviewApprovals && !isSelfRequest ? (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Reason for approving or rejecting this stock adjustment..."
                        value={approvalNotes[linkedRequest.id] || ''}
                        onChange={(e) =>
                          setApprovalNotes((prev) => ({
                            ...prev,
                            [linkedRequest.id]: e.target.value,
                          }))
                        }
                        className="h-8.5 flex-1 rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onReviewAdjustment(
                              linkedRequest.id,
                              'approve',
                              approvalNotes[linkedRequest.id] || '',
                            )
                            if (ok) {
                              setApprovalNotes((prev) => ({ ...prev, [linkedRequest.id]: '' }))
                            }
                          }}
                          className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                        >
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          <span>Approve &amp; Post</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onReviewAdjustment(
                              linkedRequest.id,
                              'reject',
                              approvalNotes[linkedRequest.id] || '',
                            )
                            if (ok) {
                              setApprovalNotes((prev) => ({ ...prev, [linkedRequest.id]: '' }))
                            }
                          }}
                          className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                        >
                          <XIcon className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-amber-900">
                      {isSelfRequest
                        ? 'A different manager must approve or reject your own adjustment request before closing.'
                        : 'A manager with approval permissions must review this adjustment before closing.'}
                    </p>
                  )
                ) : (
                  <p className="text-xs text-ink-muted">
                    Reviewed by <strong className="text-ink">{linkedRequest.reviewedBy || 'Manager'}</strong>
                    {linkedRequest.reviewNote ? ` — "${linkedRequest.reviewNote}"` : ''}
                  </p>
                )}
              </div>
            )}

            {/* Decision History Timeline */}
            {exc.history && exc.history.length > 0 && (
              <ol className="space-y-2 rounded-xl border border-divider bg-app/45 p-3.5 text-xs">
                {exc.history.map((entry, index) => (
                  <li key={index} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-ink">
                      <strong>
                        {entry.status} · {entry.actor}
                      </strong>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {formatAuditTimestamp(entry.at)}
                      </span>
                    </div>
                    <p className="text-ink-muted">
                      {entry.outcome && (
                        <span className="font-semibold text-ink">{entry.outcome}: </span>
                      )}
                      {entry.note}
                    </p>
                  </li>
                ))}
              </ol>
            )}

            {!exc.history?.length && exc.decisionNote && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-950">
                <strong>Recorded Decision ({exc.resolvedBy}):</strong> {exc.decisionNote}
              </div>
            )}

            {/* Exception Resolution Form */}
            {(exc.status === 'Open' || exc.status === 'Under Review') && (
              <div className="rounded-xl border border-divider bg-app/30 p-3.5 space-y-2.5">
                {exc.type === 'Disputed Sale' && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label
                      htmlFor={`outcome-${exc.id}`}
                      className="text-xs font-semibold text-ink shrink-0"
                    >
                      Dispute Outcome *
                    </label>
                    <select
                      id={`outcome-${exc.id}`}
                      value={outcomes[exc.id] || ''}
                      onChange={(e) =>
                        setOutcomes((prev) => ({ ...prev, [exc.id]: e.target.value }))
                      }
                      className="h-8.5 w-full sm:w-64 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                    >
                      <option value="">Choose outcome before closing</option>
                      <option value="refund-posted">Refund posted on sale</option>
                      <option value="no-refund">No refund warranted</option>
                    </select>
                  </div>
                )}

                <p className="text-[11px] text-ink-muted">
                  Complete the linked corrective action before resolving or dismissing, and record
                  your verification evidence below.
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Record investigation findings or resolution note..."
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
                        onClick={() => {
                          const ok = onResolveException(
                            exc,
                            'Under Review',
                            decisionNotes[exc.id] || '',
                            outcomes[exc.id],
                          )
                          if (ok) setDecisionNotes((prev) => ({ ...prev, [exc.id]: '' }))
                        }}
                        className="h-9 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                      >
                        Mark Under Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const ok = onResolveException(
                          exc,
                          'Resolved',
                          decisionNotes[exc.id] || '',
                          outcomes[exc.id],
                        )
                        if (ok) setDecisionNotes((prev) => ({ ...prev, [exc.id]: '' }))
                      }}
                      className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ok = onResolveException(
                          exc,
                          'Dismissed',
                          decisionNotes[exc.id] || '',
                          outcomes[exc.id],
                        )
                        if (ok) setDecisionNotes((prev) => ({ ...prev, [exc.id]: '' }))
                      }}
                      className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
