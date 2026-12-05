import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import {
  PLATFORM_ADMIN_ROLE_META,
  type PlatformAdminRole,
  type PlatformAdminStatus,
} from '../data/platformOperations'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  CheckCircleIcon,
  DownloadIcon,
  MailIcon,
  PlusIcon,
  SearchIcon,
} from '../../../shared/ui/icons'

function staffInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function PlatformUsersPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const {
    platformAdmins,
    togglePlatformAdminStatus,
    resendPlatformAdminInvite,
  } = useWorkspaceData()

  const [roleFilter, setRoleFilter] = useState<'All' | PlatformAdminRole>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | PlatformAdminStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(navNotice)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformAdmins.filter((m) => {
      if (roleFilter !== 'All' && m.role !== roleFilter) return false
      if (statusFilter !== 'All' && m.status !== statusFilter) return false
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      )
    })
  }, [platformAdmins, roleFilter, statusFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const superAdminCount = platformAdmins.filter((m) => m.role === 'Super Admin').length
  const activeCount = platformAdmins.filter((m) => m.status === 'Active').length
  const suspendedCount = platformAdmins.filter((m) => m.status === 'Suspended').length
  const mfaCount = platformAdmins.filter((m) => m.mfaEnabled).length
  const mfaRate = platformAdmins.length
    ? Math.round((mfaCount / platformAdmins.length) * 100)
    : 100

  const rolePill = (role: PlatformAdminRole) => {
    if (role === 'Super Admin') return 'bg-selected/60 text-primary border border-primary/20'
    if (role === 'Operations Staff') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (role === 'Billing Staff') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (role === 'Support Staff') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink border border-divider'
  }

  const statusPill = (status: PlatformAdminStatus) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Invited') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleExport = () => {
    downloadCsvFile(`platform_staff_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Name', 'Email', 'Phone', 'Role', 'Department', 'MFA', 'Status', 'Last Login', 'Joined'],
      ...filtered.map((m) => [
        m.name,
        m.email,
        m.phone || '',
        m.role,
        m.department,
        m.mfaEnabled ? 'Enabled' : 'Off',
        m.status,
        m.lastLoginAt,
        m.createdAt,
      ]),
    ])
    setNotice(`Exported ${filtered.length} platform admin & staff records to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Super Admin &amp; Staff
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage internal Super Admins, operations, billing, support, and audit staff (merchant users live under each company)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/users/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Staff</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Staff</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {platformAdmins.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activeCount} active members
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Super Admins</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
            {superAdminCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Full platform control</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">MFA Enabled</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            {mfaRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {mfaCount} of {platformAdmins.length} protected
          </p>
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

      {/* Platform Staff Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter staff by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'All' | PlatformAdminRole)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Roles</option>
              <option value="Super Admin">Super Admin</option>
              <option value="Operations Staff">Operations Staff</option>
              <option value="Billing Staff">Billing Staff</option>
              <option value="Support Staff">Support Staff</option>
              <option value="Auditor">Auditor</option>
            </select>

            <select
              aria-label="Filter staff by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | PlatformAdminStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Invited">Invited</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name, email, department..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Staff Member</th>
                <th className="py-2.5 px-3">Role &amp; Access</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3 text-center">MFA</th>
                <th className="py-2.5 px-3">Last Login</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                    No platform staff match the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((m) => (
                  <tr key={m.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app border border-divider font-heading text-xs font-bold text-ink">
                          {staffInitials(m.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-ink truncate">{m.name}</span>
                            {m.isRoot && (
                              <span className="rounded-full bg-app border border-divider px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                                Primary
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-ink-muted truncate">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${rolePill(m.role)}`}>
                        {m.role}
                      </span>
                      <div className="text-[11px] text-ink-muted mt-0.5 max-w-[220px] truncate">
                        {PLATFORM_ADMIN_ROLE_META[m.role].permissions[0]}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-ink whitespace-nowrap">{m.department}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          m.mfaEnabled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {m.mfaEnabled ? 'On' : 'Off'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                      {m.lastLoginAt}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(m.status)}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/platform/users/${m.id}/edit`}
                          title="Edit staff member"
                          aria-label={`Edit ${m.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                        >
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" />
                          </svg>
                        </Link>
                        {m.status === 'Invited' && (
                          <button
                            type="button"
                            onClick={() => {
                              resendPlatformAdminInvite(m.id)
                              setNotice(`Invitation resent to ${m.email}.`)
                            }}
                            title="Resend invite"
                            aria-label={`Resend invite to ${m.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
                          >
                            <MailIcon className="h-4 w-4" />
                          </button>
                        )}
                        {!m.isRoot && (
                          <button
                            type="button"
                            onClick={() => {
                              togglePlatformAdminStatus(m.id)
                              setNotice(
                                `${m.status === 'Suspended' ? 'Activated' : 'Suspended'} ${m.name}.`,
                              )
                            }}
                            title={m.status === 'Suspended' ? 'Activate staff' : 'Suspend staff'}
                            aria-label={
                              m.status === 'Suspended'
                                ? `Activate ${m.name}`
                                : `Suspend ${m.name}`
                            }
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                              m.status === 'Suspended'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50'
                            }`}
                          >
                            {m.status === 'Suspended' ? (
                              <CheckCircleIcon className="h-4 w-4" />
                            ) : (
                              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                <circle cx="12" cy="12" r="9" />
                                <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
                              </svg>
                            )}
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

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="staff"
          />
        )}
      </section>
    </div>
  )
}

export default PlatformUsersPage
