import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { listBranches, type LiveBranch } from '../../branches/api/businessApi'
import {
  listStaff,
  restoreStaffMember,
  revokeStaffMember,
  STAFF_ROLE_LABELS,
  STAFF_ROLES,
  type LiveStaffMember,
  type StaffMemberRole,
  type StaffMembershipStatus,
} from '../api/staffApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from '../../../shared/ui/icons'

function staffInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'ST'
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

function roleBadgeClass(role: StaffMemberRole): string {
  if (role === 'business_owner') return 'bg-selected/60 text-primary border border-primary/25'
  if (role === 'branch_manager') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  if (role === 'sales_person') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (role === 'stockkeeper') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  return 'bg-app text-ink border border-divider'
}

export function LiveStaffView() {
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const isRestricted = Boolean(session?.subscription?.restricted)
  const staffLimit = session?.subscription?.limits?.staff
  const staffUsage = session?.subscription?.usage?.staff

  const [members, setMembers] = useState<LiveStaffMember[]>([])
  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const [statusFilter, setStatusFilter] = useState<'all' | StaffMembershipStatus>('all')
  const [roleFilter, setRoleFilter] = useState<'all' | StaffMemberRole>('all')
  const [branchFilter, setBranchFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Revoke modal state
  const [revokeTarget, setRevokeTarget] = useState<LiveStaffMember | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeError, setRevokeError] = useState<string | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  // Restore modal state
  const [restoreTarget, setRestoreTarget] = useState<LiveStaffMember | null>(null)
  const [restoreReason, setRestoreReason] = useState('')
  const [restoreRole, setRestoreRole] = useState<StaffMemberRole>('cashier')
  const [restoreBranchIds, setRestoreBranchIds] = useState<string[]>([])
  const [restoreCurrentPassword, setRestoreCurrentPassword] = useState('')
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load active branches for filter & labels
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listBranches(token, businessId, {
          status: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (active) setBranches(res.branches)
      } catch {
        // Non-fatal: fallback to IDs if branch list fails
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId])

  // Load staff list
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listStaff(token, businessId, {
          status: statusFilter === 'all' ? undefined : statusFilter,
          role: roleFilter === 'all' ? undefined : roleFilter,
          branchId: branchFilter || undefined,
          search: debouncedSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setMembers(res.members)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load staff members.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, statusFilter, roleFilter, branchFilter, debouncedSearch, refreshTick])

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of branches) {
      map.set(b.id, `${b.name} (${b.code})`)
    }
    return map
  }, [branches])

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
      const res = await listStaff(token, businessId, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        role: roleFilter === 'all' ? undefined : roleFilter,
        branchId: branchFilter || undefined,
        search: debouncedSearch || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setMembers((prev) => [...prev, ...res.members])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more staff members.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleExportCsv = () => {
    downloadCsvFile(`staff_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Full Name', 'Email', 'Role', 'Branches', 'Status', 'Account Status', 'Last Login', 'Joined'],
      ...members.map((m) => [
        m.fullName,
        m.email,
        STAFF_ROLE_LABELS[m.role] || m.role,
        m.allBranches
          ? 'All Branches'
          : m.branchIds.map((id) => branchNameById.get(id) || id).join('; '),
        m.status,
        m.accountStatus,
        m.lastLoginAt || '',
        m.joinedAt,
      ]),
    ])
    setNotice(`Exported ${members.length} staff records to CSV.`)
  }

  const handleConfirmRevoke = async (e: FormEvent) => {
    e.preventDefault()
    if (!revokeTarget) return
    const reason = revokeReason.trim()
    if (!reason || reason.length > 500) {
      setRevokeError('Enter a reason between 1 and 500 characters.')
      return
    }
    setIsRevoking(true)
    setRevokeError(null)
    try {
      const updated = await revokeStaffMember(token, businessId, revokeTarget.membershipId, reason)
      setMembers((prev) => {
        const mapped = prev.map((m) => (m.membershipId === updated.membershipId ? updated : m))
        return statusFilter === 'active' ? mapped.filter((m) => m.status === 'active') : mapped
      })
      setNotice(`Revoked ${updated.fullName}'s access to this business.`)
      setRevokeTarget(null)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LAST_OWNER') {
        setRevokeError('Cannot revoke the last active owner. Promote another owner first.')
      } else {
        setRevokeError(extractErrorMessage(err, 'Could not revoke staff member.'))
      }
    } finally {
      setIsRevoking(false)
    }
  }

  const openRestoreModal = (member: LiveStaffMember) => {
    setRestoreTarget(member)
    setRestoreReason('')
    setRestoreRole(member.role)
    const activeIds = member.branchIds.filter((id) => branchNameById.has(id))
    setRestoreBranchIds(activeIds.length > 0 ? activeIds : branches[0] ? [branches[0].id] : [])
    setRestoreCurrentPassword('')
    setRestoreError(null)
  }

  const toggleRestoreBranch = (branchId: string) => {
    setRestoreBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId],
    )
  }

  const handleConfirmRestore = async (e: FormEvent) => {
    e.preventDefault()
    if (!restoreTarget) return
    const reason = restoreReason.trim()
    if (!reason || reason.length > 500) {
      setRestoreError('Enter a reason between 1 and 500 characters.')
      return
    }
    if (restoreRole !== 'business_owner' && restoreBranchIds.length === 0) {
      setRestoreError('Select at least one active branch for this role.')
      return
    }
    if (restoreRole === 'business_owner' && !restoreCurrentPassword) {
      setRestoreError('Enter your current password to restore someone as a Business Owner.')
      return
    }

    setIsRestoring(true)
    setRestoreError(null)
    try {
      const updated = await restoreStaffMember(token, businessId, restoreTarget.membershipId, {
        reason,
        role: restoreRole,
        branchIds: restoreRole === 'business_owner' ? undefined : restoreBranchIds,
        currentPassword: restoreRole === 'business_owner' ? restoreCurrentPassword : undefined,
      })
      setMembers((prev) => {
        const mapped = prev.map((m) => (m.membershipId === updated.membershipId ? updated : m))
        return statusFilter === 'revoked' ? mapped.filter((m) => m.status === 'revoked') : mapped
      })
      setNotice(`Restored ${updated.fullName} as ${STAFF_ROLE_LABELS[updated.role]}.`)
      setRestoreTarget(null)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REAUTHENTICATION_FAILED') {
        setRestoreError('Your current password is incorrect.')
      } else {
        setRestoreError(extractErrorMessage(err, 'Could not restore staff member.'))
      }
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <UsersIcon className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Staff &amp; Members
            </h1>
            {typeof staffLimit === 'number' && typeof staffUsage === 'number' && (
              <span className="rounded-full border border-divider bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted tabular-nums">
                {staffUsage} / {staffLimit} staff limit
              </span>
            )}
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            Add staff directly, manage roles and branch assignments, and revoke or restore access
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
            disabled={members.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/staff/new"
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap ${
              isRestricted ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Staff</span>
          </Link>
        </div>
      </div>

      {isRestricted && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          This business is currently <strong>read-only</strong> until its subscription is renewed.
          You can still revoke staff access, but adding, editing, or restoring members is paused.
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

      {/* Table Section */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter staff by status"
              value={statusFilter}
              onChange={(e) => {
                setIsLoading(true)
                setStatusFilter(e.target.value as 'all' | StaffMembershipStatus)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="revoked">Revoked</option>
            </select>

            <select
              aria-label="Filter staff by role"
              value={roleFilter}
              onChange={(e) => {
                setIsLoading(true)
                setRoleFilter(e.target.value as 'all' | StaffMemberRole)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Roles</option>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {STAFF_ROLE_LABELS[r]}
                </option>
              ))}
            </select>

            {branches.length > 0 && (
              <select
                aria-label="Filter staff by branch"
                value={branchFilter}
                onChange={(e) => {
                  setIsLoading(true)
                  setBranchFilter(e.target.value)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="relative w-full lg:w-64">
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
          <table className="w-full min-w-[860px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Branches</th>
                <th className="py-2.5 px-3">Last Sign-In</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    Loading staff members...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                    No staff members match the selected filters.
                  </td>
                </tr>
              ) : (
                members.map((member) => (
                  <tr key={member.membershipId} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.fullName}
                            className="h-9 w-9 rounded-lg object-cover border border-divider shrink-0"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app border border-divider font-heading text-xs font-bold text-ink">
                            {staffInitials(member.fullName)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <Link
                            to={`/staff/${member.membershipId}`}
                            className="font-semibold text-ink hover:text-primary hover:underline block truncate max-w-[180px]"
                          >
                            {member.fullName}
                          </Link>
                          <div className="text-xs text-ink-muted truncate max-w-[200px]">
                            {member.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${roleBadgeClass(
                          member.role,
                        )}`}
                      >
                        {STAFF_ROLE_LABELS[member.role] || member.role}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      {member.allBranches ? (
                        <span className="text-xs font-medium text-ink">All active branches</span>
                      ) : member.branchIds.length === 0 ? (
                        <span className="text-xs text-ink-muted">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {member.branchIds.map((id) => (
                            <span
                              key={id}
                              className="rounded-md bg-app border border-divider px-1.5 py-0.5 text-[11px] font-medium text-ink"
                            >
                              {branchNameById.get(id) || id}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                      <div>{formatDateTime(member.lastLoginAt)}</div>
                      <div className="text-[10px] text-ink-muted/80">
                        Email OTP MFA · Account {member.accountStatus}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          member.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                        }`}
                      >
                        {member.status}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/staff/${member.membershipId}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                          <span>View</span>
                        </Link>
                        {member.status === 'active' ? (
                          <>
                            {!isRestricted && (
                              <Link
                                to={`/staff/${member.membershipId}/edit`}
                                className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition"
                              >
                                Edit
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRevokeTarget(member)
                                setRevokeReason('')
                                setRevokeError(null)
                              }}
                              className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          !isRestricted && (
                            <button
                              type="button"
                              onClick={() => openRestoreModal(member)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                            >
                              <CheckCircleIcon className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                          )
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
              {isLoadingMore ? 'Loading more...' : 'Load More Staff'}
            </button>
          </div>
        )}
      </section>

      {/* Revoke Modal */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Revoke {revokeTarget.fullName}&apos;s Access?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                This immediately removes <strong>{revokeTarget.email}</strong> from this business.
                Their history stays intact and their account remains usable in any other businesses.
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
                  <label htmlFor="staff-revoke-reason" className="text-xs font-semibold text-ink">
                    Reason *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {revokeReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="staff-revoke-reason"
                  rows={3}
                  required
                  maxLength={500}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="e.g. Left the company"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRevoking}
                  onClick={() => setRevokeTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRevoking || !revokeReason.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isRevoking ? 'Revoking...' : 'Revoke Access'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restore Modal */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Restore {restoreTarget.fullName}
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Restore access for <strong>{restoreTarget.email}</strong> with the role and active
                branches below.
              </p>
            </div>

            {restoreError && (
              <Alert variant="danger" className="text-xs">
                {restoreError}
              </Alert>
            )}

            <form onSubmit={handleConfirmRestore} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="restore-role" className="text-xs font-semibold text-ink">
                  Role
                </label>
                <select
                  id="restore-role"
                  value={restoreRole}
                  onChange={(e) => setRestoreRole(e.target.value as StaffMemberRole)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {STAFF_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              {restoreRole !== 'business_owner' && branches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-ink">Active Branches *</p>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-divider bg-app/30 p-2.5 space-y-1.5">
                    {branches.map((b) => (
                      <label key={b.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={restoreBranchIds.includes(b.id)}
                          onChange={() => toggleRestoreBranch(b.id)}
                          className="h-3.5 w-3.5 accent-primary cursor-pointer"
                        />
                        <span className="text-ink font-medium">
                          {b.name} ({b.code})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {restoreRole === 'business_owner' && (
                <div className="space-y-1.5">
                  <label htmlFor="restore-owner-pw" className="text-xs font-semibold text-ink">
                    Your Current Password * (required to grant Owner access)
                  </label>
                  <input
                    id="restore-owner-pw"
                    type="password"
                    required
                    value={restoreCurrentPassword}
                    onChange={(e) => setRestoreCurrentPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="restore-reason" className="text-xs font-semibold text-ink">
                    Reason *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {restoreReason.trim().length}/500
                  </span>
                </div>
                <textarea
                  id="restore-reason"
                  rows={2}
                  required
                  maxLength={500}
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  placeholder="e.g. Rehired for holiday season"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => setRestoreTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRestoring || !restoreReason.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isRestoring ? 'Restoring...' : 'Restore Access'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
