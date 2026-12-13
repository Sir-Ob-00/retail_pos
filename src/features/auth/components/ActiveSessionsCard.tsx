import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../context/useAuth'
import { authApi, type ActiveSessionItem } from '../api/authApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { LockIcon, ShieldCheckIcon } from '../../../shared/ui/icons'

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
  }).format(date)
}

export function ActiveSessionsCard() {
  const navigate = useNavigate()
  const { session, logout } = useAuth()

  const [sessions, setSessions] = useState<ActiveSessionItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Sign out everywhere else modal state
  const [isRevokeOthersOpen, setIsRevokeOthersOpen] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [revokeOthersError, setRevokeOthersError] = useState<string | null>(null)
  const [isRevokingOthers, setIsRevokingOthers] = useState(false)

  useEffect(() => {
    const token = session?.token
    if (!token || !authApi.listSessions) return

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await authApi.listSessions!(token, {
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setSessions(res.items)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load active sessions.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [session?.token, refreshTick])

  const handleRefresh = () => {
    setIsLoading(true)
    setError(null)
    setRefreshTick((n) => n + 1)
  }

  const handleLoadMore = async () => {
    const token = session?.token
    if (!token || !nextCursor || isLoadingMore || !authApi.listSessions) return
    setIsLoadingMore(true)
    setError(null)
    try {
      const res = await authApi.listSessions(token, {
        cursor: nextCursor,
        limit: 25,
      })
      setSessions((prev) => [...prev, ...res.items])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load more sessions.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleRevokeOne = async (item: ActiveSessionItem) => {
    const token = session?.token
    if (!token || !authApi.revokeSession) return
    setRevokingId(item.id)
    setError(null)
    try {
      await authApi.revokeSession(token, item.id)
      if (item.current) {
        await logout()
        navigate('/login', { replace: true })
        return
      }
      setSessions((prev) => prev.filter((s) => s.id !== item.id))
      setNotice(`Signed out "${item.deviceLabel}" (${item.ipAddress}).`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not end that session.'))
    } finally {
      setRevokingId(null)
    }
  }

  const handleRevokeOthers = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirmPassword) {
      setRevokeOthersError('Enter your current password to confirm.')
      return
    }
    const token = session?.token
    if (!token || !authApi.revokeOtherSessions) return

    setIsRevokingOthers(true)
    setRevokeOthersError(null)
    try {
      const res = await authApi.revokeOtherSessions(token, confirmPassword)
      setSessions((prev) => prev.filter((s) => s.current))
      setNextCursor(null)
      setHasMore(false)
      setNotice(
        res.revokedCount > 0
          ? `Signed out ${res.revokedCount} other active ${res.revokedCount === 1 ? 'session' : 'sessions'}.`
          : 'No other active sessions were signed in.',
      )
      setIsRevokeOthersOpen(false)
      setConfirmPassword('')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REAUTHENTICATION_FAILED') {
        setRevokeOthersError('The password you entered is incorrect.')
      } else {
        setRevokeOthersError(extractErrorMessage(err, 'Could not sign out other sessions.'))
      }
    } finally {
      setIsRevokingOthers(false)
    }
  }

  const otherSessionsCount = sessions.filter((s) => !s.current).length

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="h-4 w-4 text-primary shrink-0" />
          <h2 className="font-heading text-sm font-bold text-black">
            Active Sessions &amp; Devices
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex h-7.5 items-center rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            disabled={otherSessionsCount === 0 && !hasMore}
            onClick={() => {
              setConfirmPassword('')
              setRevokeOthersError(null)
              setIsRevokeOthersOpen(true)
            }}
            className="inline-flex h-7.5 items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
          >
            Sign Out Everywhere Else
          </button>
        </div>
      </div>

      <div className="p-5 space-y-3">
        {notice && (
          <Alert variant="success" onDismiss={() => setNotice(null)} className="text-xs">
            {notice}
          </Alert>
        )}
        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)} className="text-xs">
            {error}
          </Alert>
        )}

        {isLoading ? (
          <p className="py-4 text-center text-xs text-ink-muted">Loading active sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">No active sessions found.</p>
        ) : (
          <div className="divide-y divide-divider/60 rounded-xl border border-divider/80 overflow-hidden">
            {sessions.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-surface"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-semibold text-ink">
                      {item.deviceLabel || 'Unknown device'}
                    </span>
                    {item.current && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        This device
                      </span>
                    )}
                    {item.rememberMe && (
                      <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                        Remembered (14d)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    IP <span className="font-mono text-ink">{item.ipAddress || '—'}</span> · Last
                    active {formatDateTime(item.lastUsedAt)} · Signed in{' '}
                    {formatDateTime(item.createdAt)}
                  </p>
                  <p className="text-[10px] text-ink-muted/80 tabular-nums">
                    Expires {formatDateTime(item.expiresAt)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={revokingId === item.id}
                  onClick={() => void handleRevokeOne(item)}
                  className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                >
                  {revokingId === item.id
                    ? 'Ending...'
                    : item.current
                      ? 'Sign Out'
                      : 'Revoke'}
                </button>
              </div>
            ))}
          </div>
        )}

        {hasMore && nextCursor && (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMore()}
              className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? 'Loading...' : 'Load More Sessions'}
            </button>
          </div>
        )}
      </div>

      {/* Password confirmation modal for POST /auth/sessions/revoke-others */}
      {isRevokeOthersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-others-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h3 id="revoke-others-title" className="font-heading text-base font-bold text-ink">
                Sign Out Everywhere Else
              </h3>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Confirm your current password to immediately sign out all other devices. This
                browser session will stay signed in.
              </p>
            </div>

            {revokeOthersError && (
              <Alert variant="danger" className="text-xs">
                {revokeOthersError}
              </Alert>
            )}

            <form onSubmit={handleRevokeOthers} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="revoke-others-password" className="text-xs font-semibold text-ink">
                  Current Password *
                </label>
                <input
                  id="revoke-others-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRevokingOthers}
                  onClick={() => setIsRevokeOthersOpen(false)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRevokingOthers || !confirmPassword}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                >
                  <LockIcon className="h-3.5 w-3.5" />
                  <span>{isRevokingOthers ? 'Signing Out...' : 'Sign Out Other Devices'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
