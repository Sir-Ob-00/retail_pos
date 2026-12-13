import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  getBusinessAuditEvent,
  listBusinessAuditEvents,
  type LiveBusinessAuditEvent,
} from '../../settings/api/businessGovernanceApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LiveBusinessAuditEventsView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )

  const [branchId, setBranchId] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [debouncedAction, setDebouncedAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)

  const [events, setEvents] = useState<LiveBusinessAuditEvent[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inspected, setInspected] = useState<LiveBusinessAuditEvent | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedAction(actionFilter.trim()), 280)
    return () => window.clearTimeout(t)
  }, [actionFilter])

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listBusinessAuditEvents(token, businessId, {
          branchId: branchId || undefined,
          action: debouncedAction || undefined,
          entityType: entityType.trim() || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setEvents(res.events)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load business audit events.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, debouncedAction, entityType, dateFrom, dateTo, refreshTick])

  const openDetail = async (eventId: string) => {
    try {
      const detail = await getBusinessAuditEvent(token, businessId, eventId)
      setInspected(detail)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load audit event details.'))
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Audit History</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Immutable business activity log across staff, inventory, sales, approvals, and support sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            setRefreshTick((n) => n + 1)
          }}
          className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 bg-surface border border-divider rounded-xl p-3.5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value)
              setLoading(true)
            }}
            placeholder="Action (e.g. SALE_COMPLETED)"
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink"
          />
        </div>

        <input
          type="text"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value)
            setLoading(true)
          }}
          placeholder="Entity type (e.g. sale)"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        />

        <select
          value={branchId}
          onChange={(e) => {
            setBranchId(e.target.value)
            setLoading(true)
          }}
          aria-label="Filter by branch"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value)
            setLoading(true)
          }}
          aria-label="Date from"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value)
            setLoading(true)
          }}
          aria-label="Date to"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    Loading audit events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    No audit events match your filters.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-app/40">
                    <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                      {formatDateTime(ev.occurredAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                      {ev.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink">
                      {ev.actor?.fullName || ev.actor?.name || ev.actor?.email || 'System'}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted font-mono">
                      {ev.entity ? `${ev.entity.type}:${ev.entity.id}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openDetail(ev.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={async () => {
                if (!nextCursor) return
                setLoadingMore(true)
                try {
                  const res = await listBusinessAuditEvents(token, businessId, {
                    branchId: branchId || undefined,
                    action: debouncedAction || undefined,
                    entityType: entityType.trim() || undefined,
                    dateFrom: dateFrom || undefined,
                    dateTo: dateTo || undefined,
                    cursor: nextCursor,
                    limit: 25,
                  })
                  setEvents((prev) => [...prev, ...res.events])
                  setNextCursor(res.nextCursor)
                  setHasMore(res.hasMore)
                } finally {
                  setLoadingMore(false)
                }
              }}
              className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load more events'}
            </button>
          </div>
        )}
      </div>

      {inspected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Audit event details"
        >
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between border-b border-divider px-5 py-4">
              <div>
                <h3 className="font-mono text-sm font-semibold text-ink">{inspected.action}</h3>
                <p className="text-xs text-ink-muted">{formatDateTime(inspected.occurredAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspected(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-5 space-y-3 text-xs">
              <div className="rounded-lg bg-app p-3 space-y-1">
                <div>
                  <span className="text-ink-muted">Event ID: </span>
                  <span className="font-mono text-ink">{inspected.id}</span>
                </div>
                <div>
                  <span className="text-ink-muted">Request ID: </span>
                  <span className="font-mono text-ink">{inspected.requestId || '—'}</span>
                </div>
                <div>
                  <span className="text-ink-muted">IP Address: </span>
                  <span className="font-mono text-ink">{inspected.ipAddress || '—'}</span>
                </div>
                {inspected.supportSessionId && (
                  <div>
                    <span className="text-ink-muted">Support Session: </span>
                    <span className="font-mono text-amber-800">{inspected.supportSessionId}</span>
                  </div>
                )}
              </div>
              {inspected.details && (
                <div>
                  <div className="font-semibold text-ink-muted mb-1">Details</div>
                  <pre className="overflow-x-auto rounded-lg border border-divider bg-app p-3 font-mono text-[11px] text-ink">
                    {JSON.stringify(inspected.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
