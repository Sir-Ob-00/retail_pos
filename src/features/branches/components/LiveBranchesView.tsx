import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  archiveBranch,
  getBranchArchiveReadiness,
  listBranches,
  reactivateBranch,
  type BranchArchiveReadiness,
  type BranchListStatusFilter,
  type LiveBranch,
  type LiveBranchArchiveBlocker,
} from '../api/businessApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
} from '../../../shared/ui/icons'

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function LiveBranchesView() {
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const isRestricted = Boolean(session?.subscription?.restricted)
  const branchLimit = session?.subscription?.limits?.branches
  const branchUsage = session?.subscription?.usage?.branches

  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [statusFilter, setStatusFilter] = useState<BranchListStatusFilter>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Archive modal state
  const [archiveTarget, setArchiveTarget] = useState<LiveBranch | null>(null)
  const [readiness, setReadiness] = useState<BranchArchiveReadiness | null>(null)
  const [isCheckingReadiness, setIsCheckingReadiness] = useState(false)
  const [archiveReason, setArchiveReason] = useState('')
  const [archiveError, setArchiveError] = useState<string | null>(null)
  const [archiveBlockers, setArchiveBlockers] = useState<LiveBranchArchiveBlocker[]>([])
  const [isSubmittingArchive, setIsSubmittingArchive] = useState(false)

  // Reactivate modal state
  const [reactivateTarget, setReactivateTarget] = useState<LiveBranch | null>(null)
  const [reactivateReason, setReactivateReason] = useState('')
  const [reactivateError, setReactivateError] = useState<string | null>(null)
  const [isSubmittingReactivate, setIsSubmittingReactivate] = useState(false)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listBranches(token, businessId, {
          status: isOwner ? statusFilter : 'active',
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setBranches(res.branches)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load branches.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, isOwner, statusFilter, refreshTick])

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return branches
    return branches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.city || '').toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q) ||
        (b.manager?.fullName || '').toLowerCase().includes(q),
    )
  }, [branches, searchQuery])

  const handleRefresh = () => {
    setIsLoading(true)
    setError(null)
    setRefreshTick((n) => n + 1)
  }

  const handleLoadMore = async () => {
    if (!token || !businessId || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    setError(null)
    try {
      const res = await listBranches(token, businessId, {
        status: isOwner ? statusFilter : 'active',
        cursor: nextCursor,
        limit: 25,
      })
      setBranches((prev) => [...prev, ...res.branches])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more branches.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleExportCsv = () => {
    downloadCsvFile(`branches_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Name', 'Code', 'Status', 'Headquarters', 'City', 'Address', 'Timezone', 'Manager'],
      ...filteredBranches.map((b) => [
        b.name,
        b.code,
        b.status,
        b.isHeadquarters ? 'Yes' : 'No',
        b.city || '',
        b.address || '',
        b.timezone,
        b.manager?.fullName || '',
      ]),
    ])
    setNotice(`Exported ${filteredBranches.length} branch records to CSV.`)
  }

  const openArchiveModal = async (branch: LiveBranch) => {
    setArchiveTarget(branch)
    setReadiness(null)
    setArchiveReason('')
    setArchiveError(null)
    setArchiveBlockers([])
    setIsCheckingReadiness(true)
    try {
      const check = await getBranchArchiveReadiness(token, businessId, branch.id)
      setReadiness(check)
      setArchiveBlockers(check.blockers || [])
    } catch (err) {
      setArchiveError(extractErrorMessage(err, 'Could not check archive readiness.'))
    } finally {
      setIsCheckingReadiness(false)
    }
  }

  const handleConfirmArchive = async (e: FormEvent) => {
    e.preventDefault()
    if (!archiveTarget) return
    const reason = archiveReason.trim()
    if (!reason || reason.length > 500) {
      setArchiveError('Enter a reason between 1 and 500 characters.')
      return
    }

    setIsSubmittingArchive(true)
    setArchiveError(null)
    try {
      const updated = await archiveBranch(token, businessId, archiveTarget.id, reason)
      setBranches((prev) => {
        const mapped = prev.map((b) => (b.id === updated.id ? updated : b))
        return statusFilter === 'active' ? mapped.filter((b) => b.status === 'active') : mapped
      })
      setNotice(`Archived branch ${updated.name} (${updated.code}).`)
      setArchiveTarget(null)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'BRANCH_ARCHIVE_BLOCKED') {
        const blockers = Array.isArray(err.details?.blockers)
          ? (err.details.blockers as LiveBranchArchiveBlocker[])
          : []
        setArchiveBlockers(blockers)
        setArchiveError(err.message)
      } else {
        setArchiveError(extractErrorMessage(err, 'Could not archive branch.'))
      }
    } finally {
      setIsSubmittingArchive(false)
    }
  }

  const handleConfirmReactivate = async (e: FormEvent) => {
    e.preventDefault()
    if (!reactivateTarget) return
    const reason = reactivateReason.trim()
    if (!reason || reason.length > 500) {
      setReactivateError('Enter a reason between 1 and 500 characters.')
      return
    }

    setIsSubmittingReactivate(true)
    setReactivateError(null)
    try {
      const updated = await reactivateBranch(token, businessId, reactivateTarget.id, reason)
      setBranches((prev) => {
        const mapped = prev.map((b) => (b.id === updated.id ? updated : b))
        return statusFilter === 'archived'
          ? mapped.filter((b) => b.status === 'archived')
          : mapped
      })
      setNotice(`Reactivated branch ${updated.name} (${updated.code}).`)
      setReactivateTarget(null)
    } catch (err) {
      setReactivateError(extractErrorMessage(err, 'Could not reactivate branch.'))
    } finally {
      setIsSubmittingReactivate(false)
    }
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <StoreIcon className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Branches
            </h1>
            {typeof branchLimit === 'number' && typeof branchUsage === 'number' && (
              <span className="rounded-full border border-divider bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted tabular-nums">
                {branchUsage} / {branchLimit} plan limit
              </span>
            )}
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage store locations, head-office assignment, time zones, and archive status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredBranches.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          {isOwner && (
            <Link
              to="/branches/new"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap ${
                isRestricted ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add Branch</span>
            </Link>
          )}
        </div>
      </div>

      {isRestricted && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          This business is currently <strong>read-only</strong> because its subscription is
          restricted. Renew your plan to create, edit, archive, or reactivate branches.
        </Alert>
      )}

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

      {/* Table Card */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {isOwner ? (
              <select
                aria-label="Filter branches by status"
                value={statusFilter}
                onChange={(e) => {
                  setIsLoading(true)
                  setStatusFilter(e.target.value as BranchListStatusFilter)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="active">Active Branches</option>
                <option value="archived">Archived Branches</option>
                <option value="all">All Branches</option>
              </select>
            ) : (
              <span className="text-xs font-semibold text-ink-muted">Assigned Active Branches</span>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name, code, city, manager..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Branch</th>
                <th className="py-2.5 px-3">Location &amp; Time Zone</th>
                <th className="py-2.5 px-3">Manager</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-ink-muted">
                    Loading branches...
                  </td>
                </tr>
              ) : filteredBranches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-ink-muted">
                    No branches match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredBranches.map((branch) => (
                  <tr key={branch.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/branches/${branch.id}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {branch.name}
                        </Link>
                        <span className="rounded-md bg-app border border-divider px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                          {branch.code}
                        </span>
                        {branch.isHeadquarters && (
                          <span className="rounded-full bg-selected/60 border border-primary/25 px-2 py-0.5 text-[10px] font-bold text-primary">
                            Head Office
                          </span>
                        )}
                      </div>
                      {branch.archivedReason && (
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          Archived ({formatDateTime(branch.archivedAt)}): {branch.archivedReason}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-xs text-ink">
                        {[branch.address, branch.city].filter(Boolean).join(', ') || '—'}
                      </div>
                      <div className="font-mono text-[11px] text-ink-muted">{branch.timezone}</div>
                    </td>

                    <td className="py-3 px-3">
                      {branch.manager ? (
                        <div>
                          <div className="text-xs font-semibold text-ink">
                            {branch.manager.fullName}
                          </div>
                          <div className="text-[11px] text-ink-muted capitalize">
                            {branch.manager.role.replace(/_/g, ' ')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">Unassigned</span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          branch.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {branch.status}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/branches/${branch.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                          <span>View</span>
                        </Link>
                        {isOwner && branch.status === 'active' && !isRestricted && (
                          <>
                            <Link
                              to={`/branches/${branch.id}/edit`}
                              className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition"
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => void openArchiveModal(branch)}
                              className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                            >
                              Archive
                            </button>
                          </>
                        )}
                        {isOwner && branch.status === 'archived' && !isRestricted && (
                          <button
                            type="button"
                            onClick={() => {
                              setReactivateTarget(branch)
                              setReactivateReason('')
                              setReactivateError(null)
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                          >
                            <CheckCircleIcon className="h-3.5 w-3.5" />
                            <span>Reactivate</span>
                          </button>
                        )}
                      </div>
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
              {isLoadingMore ? 'Loading more...' : 'Load More Branches'}
            </button>
          </div>
        )}
      </section>

      {/* Archive Readiness & Confirmation Modal */}
      {archiveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Archive {archiveTarget.name} ({archiveTarget.code})?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Archiving stops the branch from being used while preserving all sales and inventory
                history. You can reactivate it later.
              </p>
            </div>

            {isCheckingReadiness ? (
              <p className="py-3 text-xs text-ink-muted">Checking archive readiness...</p>
            ) : (
              <>
                {archiveError && (
                  <Alert variant="danger" className="text-xs">
                    {archiveError}
                  </Alert>
                )}

                {archiveBlockers.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                      <span>Resolve these blockers before archiving:</span>
                    </div>
                    <ul className="space-y-2 text-xs text-amber-900">
                      {archiveBlockers.map((blocker) => (
                        <li key={blocker.kind} className="space-y-1">
                          <p>{blocker.detail}</p>
                          {blocker.links.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {blocker.links.map((href) => (
                                <Link
                                  key={href}
                                  to={href}
                                  onClick={() => setArchiveTarget(null)}
                                  className="inline-flex rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                >
                                  Fix at {href} &rarr;
                                </Link>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {readiness?.ready && archiveBlockers.length === 0 ? (
                  <form onSubmit={handleConfirmArchive} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="archive-reason" className="text-xs font-semibold text-ink">
                          Reason *
                        </label>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {archiveReason.trim().length}/500
                        </span>
                      </div>
                      <textarea
                        id="archive-reason"
                        rows={3}
                        required
                        maxLength={500}
                        value={archiveReason}
                        onChange={(e) => setArchiveReason(e.target.value)}
                        placeholder="e.g. Lease ended"
                        className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isSubmittingArchive}
                        onClick={() => setArchiveTarget(null)}
                        className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingArchive || !archiveReason.trim()}
                        className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingArchive ? 'Archiving...' : 'Archive Branch'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(null)}
                      className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Reactivate Confirmation Modal */}
      {reactivateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Reactivate {reactivateTarget.name} ({reactivateTarget.code})?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Reactivating counts toward your plan&apos;s active branch limit and restores access
                for staff assigned to this branch.
              </p>
            </div>

            {reactivateError && (
              <Alert variant="danger" className="text-xs">
                {reactivateError}
              </Alert>
            )}

            <form onSubmit={handleConfirmReactivate} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="reactivate-reason" className="text-xs font-semibold text-ink">
                    Reason *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {reactivateReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="reactivate-reason"
                  rows={3}
                  required
                  maxLength={500}
                  value={reactivateReason}
                  onChange={(e) => setReactivateReason(e.target.value)}
                  placeholder="e.g. Store reopened after renovation"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingReactivate}
                  onClick={() => setReactivateTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReactivate || !reactivateReason.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingReactivate ? 'Reactivating...' : 'Reactivate Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
