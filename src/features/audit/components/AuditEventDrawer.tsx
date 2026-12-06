import { useEffect } from 'react'
import type { AuditEntry } from '../../../app/context/workspaceDataDef'
import { XIcon } from '../../../shared/ui/icons'
import { categoryBadgeClass, formatAuditTimestamp } from '../lib/auditHelpers'

interface AuditEventDrawerProps {
  entry: AuditEntry
  onClose: () => void
}

export function AuditEventDrawer({ entry, onClose }: AuditEventDrawerProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-event-detail-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-surface shadow-2xl border-l border-divider">
        <div className="flex items-start justify-between gap-3 bg-gray-200/80 border-b border-divider px-5 py-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${categoryBadgeClass(
                  entry.category,
                )}`}
              >
                {entry.category}
              </span>
              <span className="inline-flex rounded-full border border-divider bg-surface px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                {entry.entityRef}
              </span>
            </div>
            <h2
              id="audit-event-detail-title"
              className="font-heading text-base font-bold text-black leading-snug"
            >
              {entry.action}
            </h2>
            <p className="text-xs text-ink-muted tabular-nums">
              {formatAuditTimestamp(entry.timestamp)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit detail drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:bg-app hover:text-ink cursor-pointer"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="rounded-xl border border-divider bg-app/35 p-4 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Event Summary
            </p>
            <p className="text-sm text-ink leading-relaxed">{entry.summary}</p>
          </div>

          {entry.details && (
            <div className="rounded-xl border border-divider bg-surface p-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Recorded Details / Note
              </p>
              <p className="text-xs sm:text-sm text-ink whitespace-pre-line leading-relaxed">
                {entry.details}
              </p>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Event Metadata
            </p>
            <dl className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-divider bg-surface p-3">
                <dt className="text-[11px] text-ink-muted">Event ID</dt>
                <dd className="mt-0.5 text-xs font-bold font-mono text-ink break-all">
                  {entry.id}
                </dd>
              </div>
              <div className="rounded-xl border border-divider bg-surface p-3">
                <dt className="text-[11px] text-ink-muted">Reference</dt>
                <dd className="mt-0.5 text-xs font-bold font-mono text-ink break-all">
                  {entry.entityRef}
                </dd>
              </div>
              <div className="rounded-xl border border-divider bg-surface p-3">
                <dt className="text-[11px] text-ink-muted">Actor</dt>
                <dd className="mt-0.5 text-xs font-bold text-ink">{entry.actor}</dd>
              </div>
              <div className="rounded-xl border border-divider bg-surface p-3">
                <dt className="text-[11px] text-ink-muted">Role</dt>
                <dd className="mt-0.5 text-xs font-bold text-ink">{entry.role}</dd>
              </div>
              <div className="col-span-2 rounded-xl border border-divider bg-surface p-3">
                <dt className="text-[11px] text-ink-muted">Shop</dt>
                <dd className="mt-0.5 text-xs font-bold text-ink">{entry.branchName}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="border-t border-divider px-5 py-3 bg-app/30 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
