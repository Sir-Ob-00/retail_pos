import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listPlatformAuditEvents,
  type PlatformAuditEvent,
} from '../api/platformAuditApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  ShieldCheckIcon,
  XIcon,
} from '../../../shared/ui/icons'

const QUICK_ACTIONS = [
  'SUPPORT_REQUEST',
  'SUPPORT_SESSION_STARTED',
  'SUPPORT_SESSION_ENDED',
  'PLATFORM_ADMIN_CREATED',
  'PLATFORM_ADMIN_SUSPENDED',
  'PLATFORM_ADMIN_RESTORED',
  'PLATFORM_BUSINESS_ONBOARDED',
]

interface AuditFilters {
  action: string
  businessId: string
  actorUserId: string
  supportSessionId: string
  requestId: string
  dateFrom: string
  dateTo: string
}

function readFiltersFromSearchParams(params: URLSearchParams): AuditFilters {
  return {
    action: params.get('action') || '',
    businessId: params.get('businessId') || '',
    actorUserId: params.get('actorUserId') || '',
    supportSessionId: params.get('supportSessionId') || '',
    requestId: params.get('requestId') || '',
    dateFrom: params.get('dateFrom') || '',
    dateTo: params.get('dateTo') || '',
  }
}

function getEventTimestamp(event: PlatformAuditEvent): string {
  return event.createdAt || event.timestamp || ''
}

function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

function actionBadgeClass(action: string): string {
  const upper = action.toUpperCase()
  if (upper.includes('SUSPENDED') || upper.includes('REFUSED') || upper.includes('FAILED')) {
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }
  if (upper.includes('SUPPORT_')) {
    return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  }
  if (upper.includes('CREATED') || upper.includes('ONBOARDED') || upper.includes('RESTORED')) {
    return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  }
  return 'bg-selected/50 text-primary border border-primary/20'
}

function actorTypeBadge(type?: string): string {
  if (type === 'platform_operator') {
    return 'bg-selected/60 text-primary border border-primary/20'
  }
  if (type === 'system') {
    return 'bg-app text-ink-muted border border-divider'
  }
  return 'bg-sky-50 text-sky-800 border border-sky-200/80'
}

export function PlatformAuditEventsView() {
  const { session } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialFilters = readFiltersFromSearchParams(searchParams)
  const [draftFilters, setDraftFilters] = useState<AuditFilters>(initialFilters)
  const [appliedFilters, setAppliedFilters] = useState<AuditFilters>(initialFilters)

  const [events, setEvents] = useState<PlatformAuditEvent[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [selectedEvent, setSelectedEvent] = useState<PlatformAuditEvent | null>(null)

  useEffect(() => {
    const token = session?.token
    if (!token) return

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const result = await listPlatformAuditEvents(token, {
          action: appliedFilters.action || undefined,
          businessId: appliedFilters.businessId || undefined,
          actorUserId: appliedFilters.actorUserId || undefined,
          supportSessionId: appliedFilters.supportSessionId || undefined,
          requestId: appliedFilters.requestId || undefined,
          dateFrom: appliedFilters.dateFrom || undefined,
          dateTo: appliedFilters.dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setEvents(result.events)
        setNextCursor(result.nextCursor)
        setHasMore(result.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load platform audit events.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [session?.token, appliedFilters, refreshTick])

  const commitFilters = (next: AuditFilters) => {
    setDraftFilters(next)
    setAppliedFilters(next)
    setIsLoading(true)
    setError(null)

    const params = new URLSearchParams()
    if (next.action.trim()) params.set('action', next.action.trim())
    if (next.businessId.trim()) params.set('businessId', next.businessId.trim())
    if (next.actorUserId.trim()) params.set('actorUserId', next.actorUserId.trim())
    if (next.supportSessionId.trim()) params.set('supportSessionId', next.supportSessionId.trim())
    if (next.requestId.trim()) params.set('requestId', next.requestId.trim())
    if (next.dateFrom.trim()) params.set('dateFrom', next.dateFrom.trim())
    if (next.dateTo.trim()) params.set('dateTo', next.dateTo.trim())
    setSearchParams(params, { replace: true })
  }

  const handleApplyFilters = (e: FormEvent) => {
    e.preventDefault()
    commitFilters(draftFilters)
  }

  const handleResetFilters = () => {
    commitFilters({
      action: '',
      businessId: '',
      actorUserId: '',
      supportSessionId: '',
      requestId: '',
      dateFrom: '',
      dateTo: '',
    })
  }

  const handleRefresh = () => {
    setIsLoading(true)
    setError(null)
    setRefreshTick((n) => n + 1)
  }

  const handleLoadMore = async () => {
    const token = session?.token
    if (!token || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    setError(null)
    try {
      const result = await listPlatformAuditEvents(token, {
        action: appliedFilters.action || undefined,
        businessId: appliedFilters.businessId || undefined,
        actorUserId: appliedFilters.actorUserId || undefined,
        supportSessionId: appliedFilters.supportSessionId || undefined,
        requestId: appliedFilters.requestId || undefined,
        dateFrom: appliedFilters.dateFrom || undefined,
        dateTo: appliedFilters.dateTo || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setEvents((prev) => [...prev, ...result.events])
      setNextCursor(result.nextCursor)
      setHasMore(result.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more audit events.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleExportCsv = () => {
    downloadCsvFile(`platform_audit_events_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Event ID',
        'Timestamp',
        'Action',
        'Actor Type',
        'Actor Name',
        'Actor Email',
        'Actor User ID',
        'Business ID',
        'Support Session ID',
        'Request ID',
      ],
      ...events.map((ev) => [
        ev.id,
        getEventTimestamp(ev),
        ev.action,
        ev.actor?.type || '',
        ev.actor?.fullName || '',
        ev.actor?.email || '',
        ev.actor?.userId || '',
        ev.businessId || '',
        ev.supportSessionId || '',
        ev.requestId || '',
      ]),
    ])
    setNotice(`Exported ${events.length} platform audit events to CSV.`)
  }

  const hasActiveFilters = Object.values(appliedFilters).some((v) => v.trim() !== '')

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Platform Audit Events
            </h1>
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            Live audit trail of Super Admin actions and all requests made inside support sessions
            (Ghana time, credentials redacted)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            <span>{isLoading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={events.length === 0}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {/* Filter Bar */}
      <form
        onSubmit={handleApplyFilters}
        className="rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label htmlFor="audit-action" className="text-[11px] font-semibold text-ink-muted">
              Action (case-insensitive)
            </label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                id="audit-action"
                type="text"
                list="platform-audit-actions"
                value={draftFilters.action}
                onChange={(e) => setDraftFilters((f) => ({ ...f, action: e.target.value }))}
                placeholder="e.g. SUPPORT_REQUEST"
                className="h-9 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
              />
              <datalist id="platform-audit-actions">
                {QUICK_ACTIONS.map((act) => (
                  <option key={act} value={act} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-business" className="text-[11px] font-semibold text-ink-muted">
              Business ID
            </label>
            <input
              id="audit-business"
              type="text"
              value={draftFilters.businessId}
              onChange={(e) => setDraftFilters((f) => ({ ...f, businessId: e.target.value }))}
              placeholder="clx9business001"
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-actor" className="text-[11px] font-semibold text-ink-muted">
              Actor User ID
            </label>
            <input
              id="audit-actor"
              type="text"
              value={draftFilters.actorUserId}
              onChange={(e) => setDraftFilters((f) => ({ ...f, actorUserId: e.target.value }))}
              placeholder="clx9user000009"
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-support" className="text-[11px] font-semibold text-ink-muted">
              Support Session ID
            </label>
            <input
              id="audit-support"
              type="text"
              value={draftFilters.supportSessionId}
              onChange={(e) => setDraftFilters((f) => ({ ...f, supportSessionId: e.target.value }))}
              placeholder="clx9support001"
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-request" className="text-[11px] font-semibold text-ink-muted">
              Request ID
            </label>
            <input
              id="audit-request"
              type="text"
              value={draftFilters.requestId}
              onChange={(e) => setDraftFilters((f) => ({ ...f, requestId: e.target.value }))}
              placeholder="req_..."
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-date-from" className="text-[11px] font-semibold text-ink-muted">
              Date From (Ghana time)
            </label>
            <input
              id="audit-date-from"
              type="date"
              value={draftFilters.dateFrom}
              onChange={(e) => setDraftFilters((f) => ({ ...f, dateFrom: e.target.value }))}
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-date-to" className="text-[11px] font-semibold text-ink-muted">
              Date To (Ghana time)
            </label>
            <input
              id="audit-date-to"
              type="date"
              value={draftFilters.dateTo}
              onChange={(e) => setDraftFilters((f) => ({ ...f, dateTo: e.target.value }))}
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              Apply Filters
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Live Audit Events Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Actor</th>
                <th className="py-2.5 px-3">Business &amp; Support</th>
                <th className="py-2.5 px-3">Request ID</th>
                <th className="py-2.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    Loading platform audit events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    No platform audit events match the selected filters.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4 text-xs text-ink-muted whitespace-nowrap tabular-nums">
                      {formatDateTime(getEventTimestamp(ev))}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${actionBadgeClass(
                          ev.action,
                        )}`}
                      >
                        {ev.action}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-ink truncate max-w-[160px]">
                          {ev.actor?.fullName || ev.actor?.email || ev.actor?.type || 'System'}
                        </span>
                        {ev.actor?.type && (
                          <span
                            className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${actorTypeBadge(
                              ev.actor.type,
                            )}`}
                          >
                            {ev.actor.type}
                          </span>
                        )}
                      </div>
                      {ev.actor?.email && (
                        <div className="text-[11px] text-ink-muted truncate max-w-[200px]">
                          {ev.actor.email}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      {ev.businessId ? (
                        <Link
                          to={`/platform/businesses/${ev.businessId}`}
                          className="font-mono text-xs font-semibold text-primary hover:underline block truncate max-w-[170px]"
                        >
                          {ev.businessName || ev.businessId}
                        </Link>
                      ) : (
                        <span className="text-xs text-ink-muted">Account-level</span>
                      )}
                      {ev.supportSessionId && (
                        <button
                          type="button"
                          onClick={() =>
                            commitFilters({
                              ...appliedFilters,
                              supportSessionId: ev.supportSessionId || '',
                            })
                          }
                          className="mt-0.5 inline-flex items-center rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          title="Filter by this support session"
                        >
                          support: {ev.supportSessionId}
                        </button>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {ev.requestId ? (
                        <button
                          type="button"
                          onClick={() =>
                            commitFilters({
                              ...appliedFilters,
                              requestId: ev.requestId || '',
                            })
                          }
                          className="font-mono text-[11px] text-ink-muted hover:text-primary hover:underline cursor-pointer truncate max-w-[150px] block"
                          title={`Filter by request ${ev.requestId}`}
                        >
                          {ev.requestId}
                        </button>
                      ) : (
                        <span className="text-xs text-ink-muted">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="inline-flex items-center gap-1 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition cursor-pointer"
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

        {hasMore && nextCursor && (
          <div className="px-4 py-3.5 border-t border-divider/80 flex items-center justify-center bg-app/30">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMore()}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? 'Loading more...' : 'Load More Audit Events'}
            </button>
          </div>
        )}
      </section>

      {/* Event Detail Slide-Over Drawer */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-event-drawer-title"
        >
          <div className="w-full max-w-lg bg-surface h-full shadow-2xl border-l border-divider flex flex-col">
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="audit-event-drawer-title"
                  className="font-heading text-base font-bold text-ink truncate"
                >
                  {selectedEvent.action}
                </h2>
                <p className="font-mono text-[11px] text-ink-muted truncate">{selectedEvent.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close audit event details"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="rounded-xl border border-divider bg-app/50 p-4 space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">Timestamp</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatDateTime(getEventTimestamp(selectedEvent))}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">Actor</span>
                  <span className="font-semibold text-ink text-right">
                    {selectedEvent.actor?.fullName || '—'} ({selectedEvent.actor?.type || 'system'})
                  </span>
                </div>
                {selectedEvent.actor?.email && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Actor Email</span>
                    <span className="font-mono text-ink">{selectedEvent.actor.email}</span>
                  </div>
                )}
                {selectedEvent.actor?.userId && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Actor User ID</span>
                    <span className="font-mono text-ink">{selectedEvent.actor.userId}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">Business ID</span>
                  <span className="font-mono text-ink">
                    {selectedEvent.businessId || 'Account-level'}
                  </span>
                </div>
                {selectedEvent.supportSessionId && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Support Session</span>
                    <span className="font-mono text-ink">{selectedEvent.supportSessionId}</span>
                  </div>
                )}
                {selectedEvent.requestId && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Request ID</span>
                    <span className="font-mono text-ink break-all text-right">
                      {selectedEvent.requestId}
                    </span>
                  </div>
                )}
              </div>

              {/* Quick Correlation Filters */}
              <div className="flex flex-wrap gap-1.5">
                {selectedEvent.requestId && (
                  <button
                    type="button"
                    onClick={() => {
                      commitFilters({ ...appliedFilters, requestId: selectedEvent.requestId || '' })
                      setSelectedEvent(null)
                    }}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    Filter by Request ID
                  </button>
                )}
                {selectedEvent.supportSessionId && (
                  <button
                    type="button"
                    onClick={() => {
                      commitFilters({
                        ...appliedFilters,
                        supportSessionId: selectedEvent.supportSessionId || '',
                      })
                      setSelectedEvent(null)
                    }}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    Filter by Support Session
                  </button>
                )}
                {selectedEvent.businessId && (
                  <button
                    type="button"
                    onClick={() => {
                      commitFilters({
                        ...appliedFilters,
                        businessId: selectedEvent.businessId || '',
                      })
                      setSelectedEvent(null)
                    }}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    Filter by Business
                  </button>
                )}
                {selectedEvent.actor?.userId && (
                  <button
                    type="button"
                    onClick={() => {
                      commitFilters({
                        ...appliedFilters,
                        actorUserId: selectedEvent.actor?.userId || '',
                      })
                      setSelectedEvent(null)
                    }}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    Filter by Actor
                  </button>
                )}
              </div>

              {/* Redacted Raw Payload */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Redacted Event Payload
                </p>
                <pre className="rounded-xl border border-divider bg-app/70 p-3.5 font-mono text-[11px] text-ink overflow-x-auto leading-relaxed">
                  {JSON.stringify(selectedEvent, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
