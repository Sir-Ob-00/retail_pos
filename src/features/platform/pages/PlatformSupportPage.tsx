import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import {
  listSupportSessions,
  revokeSupportSession,
  startSupportSession,
  type SupportSession,
  type SupportSessionEndedBy,
  type SupportSessionStatus,
} from '../api/platformSupportApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  CheckCircleIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'

const DURATION_PRESETS = [15, 30, 60, 120, 240]

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function formatEndedBy(endedBy: SupportSessionEndedBy | null): string {
  if (!endedBy) return 'Ended'
  if (endedBy === 'operator') return 'Ended by operator'
  if (endedBy === 'owner') return 'Ended by owner'
  if (endedBy === 'sign_out') return 'Ended on sign-out'
  return 'Expired'
}

export function PlatformSupportPage() {
  const { session, user } = useAuth()
  const {
    platformBusinesses,
    platformSettings,
    updatePlatformSettings,
  } = useWorkspaceData()

  // Live support sessions state
  const [sessions, setSessions] = useState<SupportSession[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | SupportSessionStatus>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const [businessIdInput, setBusinessIdInput] = useState('')
  const [debouncedBusinessId, setDebouncedBusinessId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Start support session modal state
  const [isStartOpen, setIsStartOpen] = useState(false)
  const [startBusinessId, setStartBusinessId] = useState('')
  const [startReason, setStartReason] = useState('')
  const [startDuration, setStartDuration] = useState('60')
  const [startError, setStartError] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)

  // End (revoke) support session modal state
  const [revokeTarget, setRevokeTarget] = useState<SupportSession | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeError, setRevokeError] = useState<string | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  // Governance settings state
  const [bannerDraft, setBannerDraft] = useState(platformSettings.maintenanceBanner)
  const [graceDaysDraft, setGraceDaysDraft] = useState(String(platformSettings.autoGracePeriodDays))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBusinessId(businessIdInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [businessIdInput])

  useEffect(() => {
    const token = session?.token
    if (!token) return

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const result = await listSupportSessions(token, {
          status: statusFilter === 'all' ? undefined : statusFilter,
          businessId: debouncedBusinessId || undefined,
          mine: mineOnly || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setSessions(result.sessions)
        setNextCursor(result.nextCursor)
        setHasMore(result.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load support sessions.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [session?.token, statusFilter, debouncedBusinessId, mineOnly, refreshTick])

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
      const result = await listSupportSessions(token, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        businessId: debouncedBusinessId || undefined,
        mine: mineOnly || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setSessions((prev) => [...prev, ...result.sessions])
      setNextCursor(result.nextCursor)
      setHasMore(result.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more support sessions.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleStartSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setStartError(null)

    const bizId = startBusinessId.trim()
    const reason = startReason.trim()
    const duration = Number(startDuration)

    if (!bizId) {
      setStartError('Enter the Business ID to open a support session for.')
      return
    }
    if (reason.length < 10 || reason.length > 500) {
      setStartError('Reason must be between 10 and 500 characters (business owners see it).')
      return
    }
    if (!Number.isInteger(duration) || duration < 15 || duration > 240) {
      setStartError('Duration must be a whole number between 15 and 240 minutes.')
      return
    }

    const token = session?.token
    if (!token) {
      setStartError('Your session expired. Please sign in again.')
      return
    }

    setIsStarting(true)
    try {
      const created = await startSupportSession(token, bizId, {
        reason,
        durationMinutes: duration,
      })
      setSessions((prev) => {
        if (statusFilter === 'ended') return prev
        if (debouncedBusinessId && created.businessId !== debouncedBusinessId) return prev
        return [created, ...prev]
      })
      setNotice(
        `Support session ${created.id} started for ${created.businessName} (expires ${formatDateTime(created.expiresAt)}).`,
      )
      setIsStartOpen(false)
      setStartBusinessId('')
      setStartReason('')
      setStartDuration('60')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SUPPORT_SESSION_ACTIVE') {
        const existingId =
          typeof err.details?.supportSessionId === 'string'
            ? ` (${err.details.supportSessionId})`
            : ''
        setStartError(
          `You already have an active support session in this business${existingId}. End it before starting a new one.`,
        )
      } else if (err instanceof ApiError && err.code === 'BUSINESS_SUSPENDED') {
        setStartError('Cannot start a support session in a suspended business.')
      } else if (err instanceof ApiError && err.code === 'ALREADY_MEMBER') {
        setStartError('You are already a member of this business — open it directly as a member.')
      } else {
        setStartError(extractErrorMessage(err, 'Could not start support session.'))
      }
    } finally {
      setIsStarting(false)
    }
  }

  const handleConfirmRevoke = async (e: FormEvent) => {
    e.preventDefault()
    if (!revokeTarget) return
    const reason = revokeReason.trim()
    if (reason.length > 500) {
      setRevokeError('End reason must be 500 characters or fewer.')
      return
    }

    const token = session?.token
    if (!token) {
      setRevokeError('Your session expired. Please sign in again.')
      return
    }

    setIsRevoking(true)
    setRevokeError(null)
    try {
      const ended = await revokeSupportSession(token, revokeTarget.id, reason || undefined)
      setSessions((prev) => {
        const mapped = prev.map((item) => (item.id === ended.id ? ended : item))
        if (statusFilter === 'active') {
          return mapped.filter((item) => item.status === 'active')
        }
        return mapped
      })
      setNotice(`Ended support session ${ended.id} for ${ended.businessName}.`)
      setRevokeTarget(null)
      setRevokeReason('')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SUPPORT_SESSION_ENDED') {
        setRevokeError('This support session has already ended or expired.')
        handleRefresh()
      } else if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        setRevokeError('Only the operator who started this session can end it.')
      } else {
        setRevokeError(extractErrorMessage(err, 'Could not end support session.'))
      }
    } finally {
      setIsRevoking(false)
    }
  }

  const activeCount = sessions.filter((s) => s.status === 'active').length
  const fleetWatchlist = platformBusinesses.filter(
    (b) => b.pendingSyncEvents > 0 || b.onlineTills < b.activeTills || b.healthStatus !== 'Healthy',
  )

  const handleSavePolicy = () => {
    updatePlatformSettings({
      maintenanceBanner: bannerDraft.trim(),
      autoGracePeriodDays: Math.max(1, Math.min(30, Number(graceDaysDraft) || 7)),
    })
    setNotice('Saved global platform policies and logged in Audit History.')
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Support Desk &amp; Fleet Controls
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Start and audit time-limited business support sessions (15–240 min), monitor sync
            queues, and manage platform policies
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
            onClick={() => {
              setStartError(null)
              setIsStartOpen(true)
            }}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Start Support Session</span>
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

      {/* Active & Historical Support Sessions */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4.5 w-4.5 text-amber-600 shrink-0" />
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Audited Support Access Sessions ({activeCount} active)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter support sessions by status"
              value={statusFilter}
              onChange={(e) => {
                setIsLoading(true)
                setStatusFilter(e.target.value as 'all' | SupportSessionStatus)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="ended">Ended</option>
            </select>

            <label className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => {
                  setIsLoading(true)
                  setMineOnly(e.target.checked)
                }}
                className="h-3.5 w-3.5 accent-primary cursor-pointer"
              />
              <span>My sessions only</span>
            </label>

            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Filter by Business ID..."
                value={businessIdInput}
                onChange={(e) => setBusinessIdInput(e.target.value)}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Business &amp; Session</th>
                <th className="py-2.5 px-3">Operator</th>
                <th className="py-2.5 px-3">Reason</th>
                <th className="py-2.5 px-3">Window &amp; Requests</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    Loading support sessions...
                  </td>
                </tr>
              ) : sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    No support sessions match the selected filters.
                  </td>
                </tr>
              ) : (
                sessions.map((sess) => {
                  const isMine = Boolean(user?.id && sess.operator.id === user.id)
                  return (
                    <tr key={sess.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          to={`/platform/businesses/${sess.businessId}`}
                          className="font-semibold text-primary hover:underline block truncate max-w-[200px]"
                        >
                          {sess.businessName}
                        </Link>
                        <div className="font-mono text-[11px] text-ink-muted truncate max-w-[200px]">
                          {sess.id}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-ink">{sess.operator.fullName}</span>
                          {isMine && (
                            <span className="rounded-full bg-selected/60 border border-primary/25 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted">{sess.operator.email}</div>
                      </td>

                      <td className="py-3 px-3 max-w-[260px]">
                        <p className="text-xs text-ink line-clamp-2">{sess.reason}</p>
                        {sess.endReason && (
                          <p className="text-[11px] text-ink-muted mt-0.5 truncate">
                            End note: {sess.endReason}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                        <div>Started: {formatDateTime(sess.startedAt)}</div>
                        <div>Expires: {formatDateTime(sess.expiresAt)}</div>
                        <div className="text-[11px] font-semibold text-ink tabular-nums mt-0.5">
                          {sess.requestCount}{' '}
                          {sess.requestCount === 1 ? 'audited request' : 'audited requests'}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            sess.status === 'active'
                              ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                              : 'bg-app text-ink-muted border border-divider'
                          }`}
                        >
                          {sess.status}
                        </span>
                        {sess.status === 'ended' && (
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            {formatEndedBy(sess.endedBy)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/audit?supportSessionId=${encodeURIComponent(sess.id)}`}
                            className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                          >
                            Audit
                          </Link>
                          {sess.status === 'active' ? (
                            isMine ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeTarget(sess)
                                  setRevokeReason('')
                                  setRevokeError(null)
                                }}
                                className="inline-flex items-center h-8 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer"
                              >
                                End Session
                              </button>
                            ) : (
                              <span
                                className="text-[11px] text-ink-muted"
                                title="Only the operator who started this session can end it"
                              >
                                Other operator
                              </span>
                            )
                          ) : (
                            <span className="text-[11px] text-ink-muted">
                              {formatDateTime(sess.endedAt)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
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
              {isLoadingMore ? 'Loading more...' : 'Load More Sessions'}
            </button>
          </div>
        )}
      </section>

      {/* Fleet Sync Watchlist & Platform Policy Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Fleet Sync &amp; Offline Till Watchlist ({fleetWatchlist.length})
            </h2>
          </div>
          {fleetWatchlist.length === 0 ? (
            <p className="p-5 text-xs text-ink-muted">
              All tenant tills are online with zero queued offline sync events.
            </p>
          ) : (
            <div className="divide-y divide-divider/60">
              {fleetWatchlist.map((biz) => (
                <div
                  key={biz.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="text-sm font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {biz.name}
                    </Link>
                    <p className="text-ink-muted mt-0.5 tabular-nums">
                      {biz.onlineTills}/{biz.activeTills} tills online · {biz.pendingSyncEvents}{' '}
                      queued sync events · Last active {biz.lastActivityAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        biz.healthStatus === 'Critical'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                          : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                      }`}
                    >
                      {biz.healthStatus}
                    </span>
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="inline-flex items-center h-7.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-selected/40"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface p-5 space-y-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Global Platform Policies
          </h2>

          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-ink">Allow Self-Serve Company Signups</p>
              <p className="text-[11px] text-ink-muted">
                Let new business owners register trials directly from the landing page
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.allowSelfServeSignups}
              onChange={(e) => {
                updatePlatformSettings({ allowSelfServeSignups: e.target.checked })
                setNotice(
                  `Self-serve signups ${e.target.checked ? 'enabled' : 'paused'} across the platform.`,
                )
              }}
              className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-divider/60">
            <div>
              <p className="text-xs font-semibold text-ink">Enforce MFA for Business Owners</p>
              <p className="text-[11px] text-ink-muted">
                Require 2-step verification on all company admin accounts
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.enforceOwnerMfa}
              onChange={(e) => {
                updatePlatformSettings({ enforceOwnerMfa: e.target.checked })
                setNotice(
                  `Owner MFA enforcement ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }}
              className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
            />
          </label>

          <div className="space-y-1.5 pt-2 border-t border-divider/60">
            <label htmlFor="grace-days" className="text-xs font-semibold text-ink">
              Auto-Grace Window Before Suspension (days)
            </label>
            <input
              id="grace-days"
              type="number"
              min="1"
              max="30"
              value={graceDaysDraft}
              onChange={(e) => setGraceDaysDraft(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="maint-banner" className="text-xs font-semibold text-ink">
              Maintenance Notice Banner (leave blank to hide)
            </label>
            <input
              id="maint-banner"
              type="text"
              value={bannerDraft}
              onChange={(e) => setBannerDraft(e.target.value)}
              placeholder="e.g. Scheduled billing gateway maintenance Sunday 02:00 UTC"
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleSavePolicy}
            className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Save Governance Settings</span>
          </button>
        </section>
      </div>

      {/* Start Support Session Modal */}
      {isStartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-support-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 id="start-support-title" className="font-heading text-base font-bold text-ink">
                Start Support Session
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Opens audited, time-limited support access to a business for this sign-in only.
                Every owner of the business will be notified with your reason.
              </p>
            </div>

            {startError && (
              <Alert variant="danger" className="text-xs">
                {startError}
              </Alert>
            )}

            <form onSubmit={handleStartSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="support-biz-id" className="text-xs font-semibold text-ink">
                  Business ID *
                </label>
                <input
                  id="support-biz-id"
                  type="text"
                  required
                  value={startBusinessId}
                  onChange={(e) => setStartBusinessId(e.target.value)}
                  placeholder="e.g. clx9business001"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="support-reason" className="text-xs font-semibold text-ink">
                    Reason (10–500 chars, shown to owners) *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {startReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="support-reason"
                  rows={3}
                  required
                  minLength={10}
                  maxLength={500}
                  value={startReason}
                  onChange={(e) => setStartReason(e.target.value)}
                  placeholder="e.g. Owner reported a wrong stock count at Osu branch"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="support-duration" className="text-xs font-semibold text-ink">
                  Duration (15–240 minutes)
                </label>
                <input
                  id="support-duration"
                  type="number"
                  min={15}
                  max={240}
                  value={startDuration}
                  onChange={(e) => setStartDuration(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setStartDuration(String(mins))}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition cursor-pointer ${
                        Number(startDuration) === mins
                          ? 'bg-selected/60 border-primary/40 text-primary'
                          : 'bg-app/60 border-divider text-ink-muted hover:text-ink'
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => !isStarting && setIsStartOpen(false)}
                  disabled={isStarting}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isStarting}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
                >
                  {isStarting ? 'Starting...' : 'Start Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* End (Revoke) Support Session Modal */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-support-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 id="revoke-support-title" className="font-heading text-base font-bold text-ink">
                End Support Session?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                This immediately ends your support access to{' '}
                <strong>{revokeTarget.businessName}</strong> ({revokeTarget.id}).
              </p>
            </div>

            {revokeError && (
              <Alert variant="danger" className="text-xs">
                {revokeError}
              </Alert>
            )}

            <form onSubmit={handleConfirmRevoke} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="revoke-reason" className="text-xs font-semibold text-ink">
                    Closing Note <span className="font-normal text-ink-muted">(optional)</span>
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {revokeReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="revoke-reason"
                  rows={2}
                  maxLength={500}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="e.g. Fixed stock discrepancy"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !isRevoking && setRevokeTarget(null)}
                  disabled={isRevoking}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRevoking}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isRevoking ? 'Ending...' : 'End Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default PlatformSupportPage
