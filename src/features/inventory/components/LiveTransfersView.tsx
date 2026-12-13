import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listTransfers,
  type LiveTransfer,
  type LiveTransferStatus,
} from '../api/transfersApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowRightIcon, EyeIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'

function statusTone(status: LiveTransferStatus): string {
  switch (status) {
    case 'received':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'dispatched':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'shortfall':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    case 'cancelled':
      return 'bg-app text-ink-muted border border-divider'
    default:
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  }
}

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

export function LiveTransfersView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)

  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState<'' | LiveTransferStatus>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [transfers, setTransfers] = useState<LiveTransfer[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listTransfers(token, businessId, {
          branchId: branchId || undefined,
          status: status || undefined,
          search: debouncedSearch || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setTransfers(res.transfers)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load stock transfers.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, status, debouncedSearch, dateFrom, dateTo, refreshTick])

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await listTransfers(token, businessId, {
        branchId: branchId || undefined,
        status: status || undefined,
        search: debouncedSearch || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setTransfers((prev) => [...prev, ...res.transfers])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load more transfers.'))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Stock Transfers</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Move stock between branches: draft, dispatch, receive deliveries, and resolve shortfalls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          {!restricted && branches.length >= 2 && (
            <Link
              to="/inventory/transfers/new"
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
            >
              <PlusIcon className="h-4 w-4" />
              <span>New Transfer</span>
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Creating, dispatching, or receiving transfers is disabled.
        </Alert>
      )}
      {!restricted && branches.length < 2 && (
        <Alert variant="info">
          You need access to at least two active branches to draft a new inter-branch transfer.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 bg-surface border border-divider rounded-xl p-3.5">
        <div className="relative lg:col-span-2">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLoading(true)
            }}
            placeholder="Search TRF number or reference..."
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
          />
        </div>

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

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as '' | LiveTransferStatus)
            setLoading(true)
          }}
          aria-label="Filter by status"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="dispatched">Dispatched</option>
          <option value="shortfall">Shortfall</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setLoading(true)
            }}
            aria-label="Date from"
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setLoading(true)
            }}
            aria-label="Date to"
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Transfer</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3 text-right">Lines</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                    Loading stock transfers...
                  </td>
                </tr>
              ) : transfers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                    No stock transfers match your filters.
                  </td>
                </tr>
              ) : (
                transfers.map((trf) => (
                  <tr key={trf.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{trf.number}</div>
                      <div className="text-xs text-ink-muted">{trf.reference}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1.5 text-ink font-medium">
                        <span>{trf.fromBranch.name}</span>
                        <ArrowRightIcon className="h-3.5 w-3.5 text-ink-muted" />
                        <span>{trf.toBranch.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {trf.lineCount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusTone(trf.status)}`}
                      >
                        {trf.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      <div>{formatDateTime(trf.createdAt)}</div>
                      {trf.createdBy && <div>by {trf.createdBy.name}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/inventory/transfers/${encodeURIComponent(trf.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>Open</span>
                      </Link>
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
              onClick={handleLoadMore}
              className="inline-flex items-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load more transfers'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
