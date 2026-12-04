import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { PlatformUserRole, PlatformUserStatus } from '../data/platformOperations'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, SearchIcon } from '../../../shared/ui/icons'

export function PlatformUsersPage() {
  const { platformUsers, platformBusinesses, togglePlatformUserStatus } = useWorkspaceData()

  const [companyFilter, setCompanyFilter] = useState('All')
  const [roleFilter, setRoleFilter] = useState<'All' | PlatformUserRole>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | PlatformUserStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformUsers.filter((u) => {
      if (companyFilter !== 'All' && u.businessId !== companyFilter) return false
      if (roleFilter !== 'All' && u.role !== roleFilter) return false
      if (statusFilter !== 'All' && u.status !== statusFilter) return false
      if (!q) return true
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.businessName.toLowerCase().includes(q) ||
        u.branchScope.toLowerCase().includes(q)
      )
    })
  }, [platformUsers, companyFilter, roleFilter, statusFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const activeCount = platformUsers.filter((u) => u.status === 'Active').length
  const suspendedCount = platformUsers.filter((u) => u.status === 'Suspended').length
  const mfaCount = platformUsers.filter((u) => u.mfaEnabled).length
  const mfaRate = platformUsers.length > 0 ? Math.round((mfaCount / platformUsers.length) * 100) : 0

  const rolePill = (role: PlatformUserRole) => {
    if (role === 'Business Owner') return 'bg-selected/60 text-primary border border-primary/20'
    if (role === 'Sales Person') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    return 'bg-app text-ink border border-divider'
  }

  const statusPill = (status: PlatformUserStatus) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Invited') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleExport = () => {
    downloadCsvFile(`platform_users_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Name', 'Email', 'Company', 'Role', 'Branch Scope', 'MFA', 'Status', 'Last Login'],
      ...filtered.map((u) => [
        u.name,
        u.email,
        u.businessName,
        u.role,
        u.branchScope,
        u.mfaEnabled ? 'Enabled' : 'Off',
        u.status,
        u.lastLoginAt,
      ]),
    ])
    setNotice(`Exported ${filtered.length} platform user accounts to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Platform Users &amp; Staff
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Monitor all registered business owners, sales persons, and cashiers across every merchant
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer self-start sm:self-auto"
        >
          <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Export CSV</span>
        </button>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Total Users</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {platformUsers.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Across {platformBusinesses.length} companies</p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Active Users</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Authorized to sign in</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">MFA Adoption</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {mfaRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {mfaCount} of {platformUsers.length} protected
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            suspendedCount > 0 ? 'border-rose-200/80 bg-rose-50/35' : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm font-bold text-black">Suspended</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              suspendedCount > 0 ? 'text-rose-800' : 'text-ink'
            }`}
          >
            {suspendedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Blocked from POS access</p>
        </div>
      </div>

      {/* Directory Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter users by company"
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Companies</option>
              {platformBusinesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter users by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'All' | PlatformUserRole)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Roles</option>
              <option value="Business Owner">Business Owner</option>
              <option value="Sales Person">Sales Person</option>
              <option value="Cashier">Cashier</option>
            </select>

            <select
              aria-label="Filter users by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | PlatformUserStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Invited">Invited</option>
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name, email, branch..."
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
                <th className="py-2.5 px-4">User</th>
                <th className="py-2.5 px-3">Company &amp; Branch</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3 text-center">MFA</th>
                <th className="py-2.5 px-3">Last Login</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((u) => (
                  <tr key={u.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink">{u.name}</div>
                      <div className="text-xs text-ink-muted">{u.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        to={`/platform/businesses/${u.businessId}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {u.businessName}
                      </Link>
                      <div className="text-[11px] text-ink-muted">{u.branchScope}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${rolePill(u.role)}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          u.mfaEnabled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {u.mfaEnabled ? 'On' : 'Off'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                      {u.lastLoginAt}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(u.status)}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          togglePlatformUserStatus(u.id)
                          setNotice(
                            `${u.status === 'Suspended' ? 'Reactivated' : 'Suspended'} ${u.name} (${u.businessName}).`,
                          )
                        }}
                        className={`text-xs font-semibold hover:underline cursor-pointer ${
                          u.status === 'Suspended' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {u.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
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
            itemLabel="users"
          />
        )}
      </section>
    </div>
  )
}

export default PlatformUsersPage
