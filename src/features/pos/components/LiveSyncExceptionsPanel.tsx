import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, RefreshCwIcon, XIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  getSyncException,
  listSyncExceptions,
  resolveSyncException,
  type LiveSyncException,
  type SyncExceptionKind,
  type SyncExceptionStatus,
} from '../api/tillsAndShiftsApi'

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

function labelWord(raw: string): string {
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function statusPillClass(status: SyncExceptionStatus): string {
  switch (status) {
    case 'accepted':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700'
    case 'investigating':
      return 'border-amber-200 bg-amber-50 text-amber-800'
    default:
      return 'border-rose-200 bg-rose-50 text-rose-700'
  }
}

export function LiveSyncExceptionsPanel() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const branchNameById = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches],
  )

  const [branchId, setBranchId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | SyncExceptionStatus>('')
  const [kindFilter, setKindFilter] = useState<'' | SyncExceptionKind>('')

  const [exceptions, setExceptions] = useState<LiveSyncException[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Detail + resolve modal
  const [selected, setSelected] = useState<LiveSyncException | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [decision, setDecision] = useState<'accept' | 'investigate'>('accept')
  const [reason, setReason] = useState('')
  const [resolving, setResolving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const loadList = useCallback(
    async (opts?: { append?: boolean; cursor?: string | null; signal?: AbortSignal }) => {
      if (!token || !businessId || businessId === 'unassigned') return
      if (opts?.append) setLoadingMore(true)
      else setLoading(true)
      setError(null)
      try {
        const res = await listSyncExceptions(token, businessId, {
          branchId: branchId || undefined,
          status: statusFilter || undefined,
          kind: kindFilter || undefined,
          cursor: opts?.cursor ?? null,
          limit: 25,
          signal: opts?.signal,
        })
        setExceptions((prev) =>
          opts?.append ? [...prev, ...res.exceptions] : res.exceptions,
        )
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
      } catch (err) {
        if (opts?.signal?.aborted) return
        setError(extractErrorMessage(err, 'Could not load offline sync exceptions.'))
      } finally {
        if (!opts?.signal?.aborted) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [token, businessId, branchId, statusFilter, kindFilter],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadList({ append: false, cursor: null, signal: controller.signal })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadList])

  const openDetail = async (id: string) => {
    if (!token || !businessId) return
    setDetailLoading(true)
    setModalError(null)
    try {
      const full = await getSyncException(token, businessId, id)
      setSelected(full)
      setDecision('accept')
      setReason('')
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load exception details.'))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selected || !reason.trim()) return
    setResolving(true)
    setModalError(null)
    try {
      const updated = await resolveSyncException(token, businessId, selected.id, {
        decision,
        reason,
      })
      setSelected(updated)
      setExceptions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      setReason('')
      setNotice(
        decision === 'accept'
          ? 'Sync exception accepted and resolved.'
          : 'Sync exception marked as investigating.',
      )
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Could not submit resolution decision.'))
    } finally {
      setResolving(false)
    }
  }

  return (
    <div className="space-y-4">
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-xs">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" className="text-xs">
          {error}
        </Alert>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          aria-label="Filter exceptions by branch"
          className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink"
        >
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as '' | SyncExceptionStatus)}
          aria-label="Filter exceptions by status"
          className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink"
        >
          <option value="">Open & Investigating</option>
          <option value="open">Open</option>
          <option value="investigating">Investigating</option>
          <option value="accepted">Accepted</option>
        </select>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as '' | SyncExceptionKind)}
          aria-label="Filter exceptions by kind"
          className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink"
        >
          <option value="">All Kinds</option>
          <option value="sale_review">Sale Review</option>
          <option value="shift_review">Shift Review</option>
          <option value="negative_stock">Negative Stock</option>
          <option value="event_conflict">Event Conflict</option>
        </select>

        <button
          type="button"
          onClick={() => void loadList({ append: false, cursor: null })}
          disabled={loading}
          className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
        >
          <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-divider bg-app/50 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th className="px-4 py-3">Kind / Event</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                    Loading offline sync exceptions…
                  </td>
                </tr>
              ) : exceptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                    No offline sync exceptions match the current filter.
                  </td>
                </tr>
              ) : (
                exceptions.map((ex) => (
                  <tr key={ex.id} className="hover:bg-app/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{labelWord(ex.kind)}</div>
                      {ex.event && (
                        <div className="text-[11px] text-ink-muted">
                          {ex.event.type} · seq #{ex.event.sequence}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {branchNameById.get(ex.branchId) || ex.branchId}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(ex.status)}`}
                      >
                        {labelWord(ex.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{formatDateTime(ex.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={detailLoading}
                        onClick={() => void openDetail(ex.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                      >
                        <EyeIcon className="h-3 w-3" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-divider p-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadList({ append: true, cursor: nextCursor })}
              className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
            >
              {loadingMore ? 'Loading…' : 'Load More'}
            </button>
          </div>
        )}
      </div>

      {/* Exception Detail & Resolve Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-divider bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-3.5">
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-sm font-bold text-ink">
                  {labelWord(selected.kind)}
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(selected.status)}`}
                >
                  {labelWord(selected.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close exception detail"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {modalError && <Alert variant="danger">{modalError}</Alert>}

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-divider bg-app/40 p-3">
                <div>
                  <div className="text-ink-muted">Branch</div>
                  <div className="font-semibold text-ink">
                    {branchNameById.get(selected.branchId) || selected.branchId}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Device ID</div>
                  <div className="font-mono text-ink">{selected.deviceId}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Occurred</div>
                  <div className="text-ink">{formatDateTime(selected.event?.occurredAt)}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Received</div>
                  <div className="text-ink">{formatDateTime(selected.event?.receivedAt)}</div>
                </div>
              </div>

              <div>
                <div className="font-semibold text-ink mb-1">Findings</div>
                <pre className="max-h-36 overflow-auto rounded-lg border border-divider bg-app/50 p-3 text-[11px] text-ink">
                  {JSON.stringify(selected.findings ?? {}, null, 2)}
                </pre>
              </div>

              {selected.event?.payload && (
                <div>
                  <div className="font-semibold text-ink mb-1">Uploaded Event Payload</div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-divider bg-app/50 p-3 text-[11px] text-ink">
                    {JSON.stringify(selected.event.payload, null, 2)}
                  </pre>
                </div>
              )}

              {selected.decisions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-ink">Decision History</div>
                  {selected.decisions.map((d, idx) => (
                    <div
                      key={`${d.at}-${idx}`}
                      className="rounded-lg border border-divider/70 bg-app/40 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="capitalize text-ink">{d.decision}</strong>: {d.reason}
                      </span>
                      <span className="text-[11px] text-ink-muted shrink-0">
                        {formatDateTime(d.at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {selected.status !== 'accepted' && (
                <form
                  onSubmit={handleResolveSubmit}
                  className="pt-3 border-t border-divider space-y-3"
                >
                  <div className="font-semibold text-ink">Record Resolution Decision</div>
                  <div className="flex gap-2">
                    {(['accept', 'investigate'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDecision(opt)}
                        className={`h-8 rounded-lg border px-3 text-xs font-semibold capitalize cursor-pointer ${
                          decision === opt
                            ? 'border-primary bg-primary text-white'
                            : 'border-divider bg-surface text-ink hover:bg-app'
                        }`}
                      >
                        {opt === 'accept' ? 'Accept & Resolve' : 'Mark Investigating'}
                      </button>
                    ))}
                  </div>
                  <textarea
                    required
                    rows={2}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain the review finding or why this offline event is accepted…"
                    className="w-full rounded-lg border border-divider bg-surface p-2.5 text-xs text-ink"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={resolving || !reason.trim()}
                      className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {resolving ? 'Saving…' : 'Submit Decision'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
