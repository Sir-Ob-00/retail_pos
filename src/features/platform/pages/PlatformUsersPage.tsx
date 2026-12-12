import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listPlatformOperators,
  togglePlatformOperatorStatus,
  type PlatformOperator,
  type PlatformOperatorStatus,
} from '../api/platformOperatorsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  CheckCircleIcon,
  DownloadIcon,
  PlusIcon,
  SearchIcon,
} from '../../../shared/ui/icons'

function operatorInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'OP'
  )
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never signed in'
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

export function PlatformUsersPage() {
  const location = useLocation()
  const { session, user } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const [operators, setOperators] = useState<PlatformOperator[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | PlatformOperatorStatus>('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Suspend / restore confirmation modal state
  const [toggleTarget, setToggleTarget] = useState<PlatformOperator | null>(null)
  const [toggleReason, setToggleReason] = useState('')
  const [toggleError, setToggleError] = useState<string | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const token = session?.token
    if (!token) return

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const result = await listPlatformOperators(token, {
          status: statusFilter === 'all' ? undefined : statusFilter,
          search: debouncedSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setOperators(result.operators)
        setNextCursor(result.nextCursor)
        setHasMore(result.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load platform operators.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [session?.token, statusFilter, debouncedSearch, refreshTick])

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
      const result = await listPlatformOperators(token, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setOperators((prev) => [...prev, ...result.operators])
      setNextCursor(result.nextCursor)
      setHasMore(result.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more platform operators.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const activeCount = operators.filter((op) => op.status === 'active').length
  const suspendedCount = operators.filter((op) => op.status === 'suspended').length
  const pendingSetupCount = operators.filter(
    (op) => !op.emailVerified || op.passwordChangeRequired,
  ).length

  const statusPill = (status: PlatformOperatorStatus) =>
    status === 'active'
      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
      : 'bg-rose-50 text-rose-800 border border-rose-200/80'

  const handleExport = () => {
    downloadCsvFile(`platform_operators_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Full Name',
        'Email',
        'Phone',
        'Job Title',
        'Status',
        'Email Verified',
        'Password Change Required',
        'MFA Enabled',
        'Last Sign-In',
        'Created At',
      ],
      ...operators.map((op) => [
        op.fullName,
        op.email,
        op.phone || '',
        op.jobTitle || '',
        op.status,
        op.emailVerified ? 'Yes' : 'No',
        op.passwordChangeRequired ? 'Yes' : 'No',
        op.mfaEnabled ? 'Yes' : 'No',
        op.lastLoginAt || '',
        op.createdAt,
      ]),
    ])
    setNotice(`Exported ${operators.length} platform operator records to CSV.`)
  }

  const openToggleModal = (op: PlatformOperator) => {
    setToggleTarget(op)
    setToggleReason('')
    setToggleError(null)
  }

  const closeToggleModal = () => {
    if (isToggling) return
    setToggleTarget(null)
    setToggleReason('')
    setToggleError(null)
  }

  const handleConfirmToggle = async (e: FormEvent) => {
    e.preventDefault()
    if (!toggleTarget) return
    const trimmedReason = toggleReason.trim()
    if (!trimmedReason) {
      setToggleError('Please provide a reason (1–500 characters).')
      return
    }
    if (trimmedReason.length > 500) {
      setToggleError('Reason must be 500 characters or fewer.')
      return
    }

    const token = session?.token
    if (!token) {
      setToggleError('Your session expired. Please sign in again.')
      return
    }

    setIsToggling(true)
    setToggleError(null)

    try {
      const updated = await togglePlatformOperatorStatus(token, toggleTarget.id, trimmedReason)
      setOperators((prev) => {
        const mapped = prev.map((item) => (item.id === updated.id ? updated : item))
        if (statusFilter !== 'all') {
          return mapped.filter((item) => item.status === statusFilter)
        }
        return mapped
      })
      setNotice(
        updated.status === 'suspended'
          ? `Suspended ${updated.fullName} and revoked all active sessions.`
          : `Restored ${updated.fullName}'s platform operator access.`,
      )
      setToggleTarget(null)
      setToggleReason('')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CANNOT_SUSPEND_SELF') {
        setToggleError('You cannot suspend your own platform operator account.')
      } else if (err instanceof ApiError && err.code === 'LAST_PLATFORM_OPERATOR') {
        setToggleError('You cannot suspend the last active platform operator.')
      } else {
        setToggleError(extractErrorMessage(err, 'Could not update operator status.'))
      }
    } finally {
      setIsToggling(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Platform Operators
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage internal RetailPOS Super Admin accounts, onboarding status, and console access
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
            onClick={handleExport}
            disabled={operators.length === 0}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/users/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Operator</span>
          </Link>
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

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Loaded Operators</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {operators.length}
            {hasMore ? '+' : ''}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activeCount} active {hasMore ? '· more pages available' : ''}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Pending First Login</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
            {pendingSetupCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Awaiting OTP or password update</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Email OTP MFA</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            100%
          </p>
          <p className="mt-1 text-xs text-ink-muted">Enforced on every sign-in</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Suspended</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums ${
              suspendedCount > 0 ? 'text-rose-800' : 'text-ink'
            }`}
          >
            {suspendedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Blocked from console</p>
        </div>
      </div>

      {/* Platform Operators Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter operators by status"
              value={statusFilter}
              onChange={(e) => {
                setIsLoading(true)
                setStatusFilter(e.target.value as 'all' | PlatformOperatorStatus)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div className="relative w-full sm:w-72">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Operator</th>
                <th className="py-2.5 px-3">Job Title</th>
                <th className="py-2.5 px-3">Onboarding &amp; MFA</th>
                <th className="py-2.5 px-3">Last Sign-In</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    Loading platform operators...
                  </td>
                </tr>
              ) : operators.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    No platform operators match the selected filters.
                  </td>
                </tr>
              ) : (
                operators.map((op) => {
                  const isSelf = Boolean(user?.id && op.id === user.id)
                  return (
                    <tr key={op.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app border border-divider font-heading text-xs font-bold text-ink">
                            {operatorInitials(op.fullName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-ink truncate">{op.fullName}</span>
                              {isSelf && (
                                <span className="rounded-full bg-selected/60 border border-primary/25 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-ink-muted truncate">{op.email}</div>
                            {op.phone && (
                              <div className="text-[11px] text-ink-muted truncate">{op.phone}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-ink whitespace-nowrap">
                        <span className="font-medium">{op.jobTitle || 'Platform Operator'}</span>
                        <div className="text-[11px] text-ink-muted">Super Admin</div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              op.emailVerified
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                                : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                            }`}
                          >
                            {op.emailVerified ? 'Verified' : 'Unverified'}
                          </span>
                          {op.passwordChangeRequired && (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200/80">
                              Temp Password
                            </span>
                          )}
                          <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-app text-ink-muted border border-divider">
                            Email OTP
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                        <div>{formatDateTime(op.lastLoginAt)}</div>
                        <div className="text-[10px] text-ink-muted/80">
                          Added {formatDateTime(op.createdAt)}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusPill(
                            op.status,
                          )}`}
                        >
                          {op.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => openToggleModal(op)}
                          title={
                            isSelf
                              ? 'You cannot suspend your own account'
                              : op.status === 'suspended'
                                ? 'Restore operator access'
                                : 'Suspend operator'
                          }
                          aria-label={
                            op.status === 'suspended'
                              ? `Restore ${op.fullName}`
                              : `Suspend ${op.fullName}`
                          }
                          className={`inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 text-xs font-semibold transition ${
                            isSelf
                              ? 'border-divider bg-app/50 text-ink-muted opacity-50 cursor-not-allowed'
                              : op.status === 'suspended'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer'
                                : 'border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 cursor-pointer'
                          }`}
                        >
                          {op.status === 'suspended' ? (
                            <>
                              <CheckCircleIcon className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </>
                          ) : (
                            <>
                              <svg
                                className="h-3.5 w-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              >
                                <circle cx="12" cy="12" r="9" />
                                <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                              </svg>
                              <span>Suspend</span>
                            </>
                          )}
                        </button>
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
              {isLoadingMore ? 'Loading more...' : 'Load More Operators'}
            </button>
          </div>
        )}
      </section>

      {/* Suspend / Restore Reason Modal */}
      {toggleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="toggle-operator-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 id="toggle-operator-title" className="font-heading text-base font-bold text-ink">
                {toggleTarget.status === 'suspended'
                  ? `Restore ${toggleTarget.fullName}?`
                  : `Suspend ${toggleTarget.fullName}?`}
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {toggleTarget.status === 'suspended'
                  ? `Restoring ${toggleTarget.email} will allow them to sign back into the Super Admin console.`
                  : `Suspending ${toggleTarget.email} immediately revokes all of their active sessions and blocks console sign-in.`}
              </p>
            </div>

            {toggleError && (
              <Alert variant="danger" className="text-xs">
                {toggleError}
              </Alert>
            )}

            <form onSubmit={handleConfirmToggle} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="toggle-reason" className="text-xs font-semibold text-ink">
                    Reason *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {toggleReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="toggle-reason"
                  rows={3}
                  required
                  maxLength={500}
                  value={toggleReason}
                  onChange={(e) => setToggleReason(e.target.value)}
                  placeholder={
                    toggleTarget.status === 'suspended'
                      ? 'e.g. Returned from leave / access verified'
                      : 'e.g. Role ended or temporary security hold'
                  }
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeToggleModal}
                  disabled={isToggling}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isToggling || !toggleReason.trim()}
                  className={`inline-flex h-9 items-center justify-center rounded-lg px-4 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                    toggleTarget.status === 'suspended'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-rose-600 text-white hover:bg-rose-700'
                  }`}
                >
                  {isToggling
                    ? 'Saving...'
                    : toggleTarget.status === 'suspended'
                      ? 'Restore Operator'
                      : 'Suspend Operator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default PlatformUsersPage
