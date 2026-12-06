import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StaffMember, StaffRole, StaffStatus } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  DownloadIcon,
  EyeIcon,
  LockIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
} from '../../../shared/ui/icons'
import {
  STAFF_ROLES,
  staffRoleBadge,
  staffStatusLabel,
  staffStatusPill,
} from '../lib/staffHelpers'

type StaffSortBy = 'role' | 'name_asc' | 'status'
type StaffViewMode = 'cards' | 'list'

const ROLE_ORDER: Record<StaffRole, number> = {
  Owner: 0,
  'Branch Manager': 1,
  'Sales Person': 2,
  Stockkeeper: 3,
  Cashier: 4,
}

function GridSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

export function StaffPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const {
    staff = [],
    branches = [],
    planMaxStaff = 10,
    toggleRevokeStaff,
    acceptStaffInvite,
  } = useWorkspaceData()

  const [viewMode, setViewMode] = useState<StaffViewMode>('cards')
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | StaffStatus>('all')
  const [shopFilter, setShopFilter] = useState('all')
  const [mfaOnly, setMfaOnly] = useState(false)
  const [sortBy, setSortBy] = useState<StaffSortBy>('role')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [revokeTarget, setRevokeTarget] = useState<StaffMember | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!revokeTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRevokeTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [revokeTarget])

  const shopOptions = useMemo(() => {
    const names = new Set<string>()
    for (const br of branches) {
      if (br.name) names.add(br.name)
    }
    for (const member of staff) {
      for (const bName of member.branches) {
        if (bName && bName !== 'All Branches') names.add(bName)
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [branches, staff])

  const hasLegacyInvites = useMemo(
    () => staff.some((s) => s.status === 'Invited' || s.status === 'Expired'),
    [staff],
  )

  const kpis = useMemo(() => {
    let active = 0
    let mfa = 0
    let revoked = 0
    let seatsUsed = 0
    for (const s of staff) {
      if (s.status === 'Active') active += 1
      if (s.status === 'Revoked') revoked += 1
      if (s.status === 'Active' || s.status === 'Invited') seatsUsed += 1
      if (s.mfaEnabled) mfa += 1
    }
    return { total: staff.length, active, mfa, revoked, seatsUsed }
  }, [staff])

  const atSeatCap = kpis.seatsUsed >= planMaxStaff

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = staff.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false
      if (statusFilter !== 'all' && m.status !== statusFilter) return false
      if (mfaOnly && !m.mfaEnabled) return false
      if (
        shopFilter !== 'all' &&
        !m.branches.includes(shopFilter) &&
        !m.branches.includes('All Branches')
      ) {
        return false
      }
      if (!q) return true
      return [m.name, m.email, m.role, m.status, ...m.branches]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name)
      if (sortBy === 'status') {
        if (a.status !== b.status) return a.status.localeCompare(b.status)
        return a.name.localeCompare(b.name)
      }
      if (ROLE_ORDER[a.role] !== ROLE_ORDER[b.role]) {
        return ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
      }
      return a.name.localeCompare(b.name)
    })
  }, [staff, roleFilter, statusFilter, mfaOnly, shopFilter, searchQuery, sortBy])

  const hasFilters =
    roleFilter !== 'all' ||
    statusFilter !== 'all' ||
    shopFilter !== 'all' ||
    mfaOnly ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setRoleFilter('all')
    setStatusFilter('all')
    setShopFilter('all')
    setMfaOnly(false)
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsvFile(`staff_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Name', 'Email', 'Role', 'Assigned Shops', 'MFA', 'Status'],
      ...filtered.map((m) => [
        m.name,
        m.email,
        m.role,
        m.branches.join('; '),
        m.mfaEnabled ? 'Enabled' : 'Off',
        staffStatusLabel(m.status),
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filtered.length} staff member${filtered.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const handleRestoreAccess = (member: StaffMember) => {
    try {
      const next = toggleRevokeStaff(member.id)
      if (next) {
        setFeedback({ variant: 'success', message: `Restored access for ${member.name}.` })
      }
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to restore staff member.',
      })
    }
  }

  const handleConfirmRevoke = () => {
    if (!revokeTarget) return
    try {
      const next = toggleRevokeStaff(revokeTarget.id)
      if (next) {
        setFeedback({ variant: 'info', message: `Revoked access for ${revokeTarget.name}.` })
      }
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to revoke staff access.',
      })
    }
    setRevokeTarget(null)
  }

  const handleActivateLegacy = (member: StaffMember) => {
    if (typeof acceptStaffInvite !== 'function') return
    try {
      acceptStaffInvite(member.id)
      setFeedback({ variant: 'success', message: `${member.name} is now Active.` })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to activate staff member.',
      })
    }
  }

  const renderActions = (m: StaffMember) => (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Link
        to={`/staff/${encodeURIComponent(m.id)}`}
        title={`View ${m.name}`}
        aria-label={`View ${m.name}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
      >
        <EyeIcon className="h-3.5 w-3.5" />
      </Link>

      <Link
        to={`/staff/${encodeURIComponent(m.id)}/edit`}
        title={`Edit ${m.name}`}
        aria-label={`Edit ${m.name}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
      >
        <PencilSvg className="h-3.5 w-3.5" />
      </Link>

      {m.status === 'Invited' && (
        <button
          type="button"
          onClick={() => handleActivateLegacy(m)}
          title={`Activate ${m.name}`}
          aria-label={`Activate ${m.name}`}
          className="inline-flex h-7.5 items-center rounded-lg border border-emerald-200/80 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
        >
          Activate
        </button>
      )}

      {m.role !== 'Owner' &&
        (m.status === 'Revoked' ? (
          <button
            type="button"
            onClick={() => handleRestoreAccess(m)}
            title={`Restore ${m.name}`}
            aria-label={`Restore ${m.name}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setRevokeTarget(m)}
            title={`Revoke ${m.name}`}
            aria-label={`Revoke ${m.name}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <LockIcon className="h-3.5 w-3.5" />
          </button>
        ))}
    </div>
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Staff &amp; Roles
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage team accounts, role permissions, shop access, and two-factor security
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs text-ink-muted">
            <span>Plan Seats:</span>
            <strong className="text-ink tabular-nums">
              {kpis.seatsUsed} / {planMaxStaff}
            </strong>
            {atSeatCap && (
              <Link to="/subscriptions" className="font-semibold text-primary hover:underline ml-1">
                Upgrade
              </Link>
            )}
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/staff/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Staff</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all')
            setMfaOnly(false)
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'all' && !mfaOnly
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Total Staff</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {kpis.seatsUsed} / {planMaxStaff} seats used
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Active' ? 'all' : 'Active'))
            setMfaOnly(false)
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Active' && !mfaOnly
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Active</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {kpis.active}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active team members</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setMfaOnly((prev) => !prev)
            setStatusFilter('all')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            mfaOnly
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">MFA Enabled</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {kpis.mfa}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Two-factor verified</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Revoked' ? 'all' : 'Revoked'))
            setMfaOnly(false)
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Revoked'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Revoked</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              kpis.revoked > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {kpis.revoked}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {kpis.revoked > 0 ? 'Disabled accounts' : 'No revoked accounts'}
          </p>
        </button>
      </div>

      {/* Directory Container */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Single Filter Toolbar */}
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search name, email, role, shop..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter staff by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | StaffRole)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Roles</option>
              {STAFF_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.value}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter staff by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | StaffStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Revoked">Revoked</option>
              {hasLegacyInvites && (
                <>
                  <option value="Invited">Pending Invite</option>
                  <option value="Expired">Expired</option>
                </>
              )}
            </select>

            {shopOptions.length > 0 && (
              <div className="relative flex items-center">
                <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
                <select
                  aria-label="Filter staff by shop"
                  value={shopFilter}
                  onChange={(e) => {
                    setShopFilter(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-6 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="all">All Shops</option>
                  {shopOptions.map((shop) => (
                    <option key={shop} value={shop}>
                      {shop}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <select
              aria-label="Sort staff"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as StaffSortBy)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="role">Role Hierarchy</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="status">Status</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <XIcon className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-2.5 shrink-0">
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} member{filtered.length === 1 ? '' : 's'}
            </span>

            <div
              className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <UsersIcon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              {staff.length === 0 ? 'No staff members added yet' : 'No matching team members'}
            </p>
            <p className="text-xs text-ink-muted">
              {staff.length === 0
                ? 'Add your first staff member to assign roles and shop access.'
                : 'Try adjusting your search or filter criteria.'}
            </p>
            <div className="pt-1">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-app transition cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <Link
                  to="/staff/new"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Staff</span>
                </Link>
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* Compact 3-per-row Staff Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
            {paginated.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/staff/${encodeURIComponent(m.id)}`)}
                className="relative rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
              >
                {/* Top-Right Status Pill */}
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${staffStatusPill(
                    m.status,
                  )}`}
                >
                  {staffStatusLabel(m.status)}
                </span>

                {/* Member Header */}
                <div className="flex items-start gap-2.5 pr-20 min-w-0">
                  <ThumbnailImage
                    src={m.avatar}
                    alt={m.name}
                    className="h-9.5 w-9.5 shrink-0"
                    isAvatar
                  />
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-ink truncate">{m.name}</h3>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">{m.email}</p>
                  </div>
                </div>

                {/* Compact Role & MFA Strip */}
                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${staffRoleBadge(
                      m.role,
                    )}`}
                  >
                    {m.role}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      m.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
                    }`}
                  >
                    {m.mfaEnabled ? 'MFA On' : 'MFA Off'}
                  </span>
                </div>

                {m.status === 'Invited' && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <Link
                      to={`/auth/invite?invite=${encodeURIComponent(m.id)}`}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Open invite link &rarr;
                    </Link>
                  </div>
                )}

                {/* Footer: Shop Access + Semantic Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                  <span className="text-xs text-ink-muted truncate">
                    {m.branches.join(', ')}
                  </span>
                  {renderActions(m)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Clean Simplified List View */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Shop Access</th>
                  <th className="py-2.5 px-3 text-center">MFA</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => navigate(`/staff/${encodeURIComponent(m.id)}`)}
                    className="hover:bg-app/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <ThumbnailImage
                          src={m.avatar}
                          alt={m.name}
                          className="h-8 w-8 shrink-0"
                          isAvatar
                        />
                        <div>
                          <div className="font-semibold text-ink">{m.name}</div>
                          <div className="text-[11px] text-ink-muted">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${staffRoleBadge(
                          m.role,
                        )}`}
                      >
                        {m.role}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted max-w-xs truncate">
                      {m.branches.join(', ')}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          m.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
                        }`}
                      >
                        {m.mfaEnabled ? 'Enabled' : 'Off'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${staffStatusPill(
                          m.status,
                        )}`}
                      >
                        {staffStatusLabel(m.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">{renderActions(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            pageSizeOptions={[9, 18, 27]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setCurrentPage(1)
            }}
            itemLabel="members"
          />
        )}
      </section>

      {/* Revoke Access Confirmation Dialog */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="revoke-staff-title"
          onClick={() => setRevokeTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2 id="revoke-staff-title" className="font-heading text-sm font-bold text-black">
                  Revoke Staff Access
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted">
              <p>
                Revoke access for <strong className="text-ink">{revokeTarget.name}</strong> (
                {revokeTarget.role})? They will no longer be able to sign in, and one staff seat
                will be freed. You can restore access anytime.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRevoke}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <LockIcon className="h-3.5 w-3.5" />
                <span>Revoke Access</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default StaffPage
