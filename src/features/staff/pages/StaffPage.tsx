import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StaffMember, StaffRole } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  MailIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '../../../shared/ui/icons'

export function StaffPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { staff, planMaxStaff, toggleRevokeStaff, resendStaffInvite, acceptStaffInvite } =
    useWorkspaceData()
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info' | 'warning'; message: string } | null>(
    navNotice ? { variant: 'success', message: navNotice } : null,
  )

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return staff.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      )
    })
  }, [staff, roleFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const kpis = useMemo(
    () => ({
      total: staff.length,
      active: staff.filter((s) => s.status === 'Active').length,
      mfa: staff.filter((s) => s.mfaEnabled).length,
      invited: staff.filter((s) => s.status === 'Invited' || s.status === 'Expired').length,
    }),
    [staff],
  )

  const handleToggleRevoke = (member: StaffMember) => {
    let next
    try { next = toggleRevokeStaff(member.id) }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to restore staff.' }); return }
    if (!next) return
    setFeedback({
      variant: 'info',
      message: `${member.name} access ${next === 'Revoked' ? 'revoked' : 'restored'}.`,
    })
  }

  const handleResendInvite = (member: StaffMember) => {
    try { resendStaffInvite(member.id) }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to resend invitation.' }); return }
    setFeedback({
      variant: 'success',
      message: `Invitation resent to ${member.email}. Link valid for 7 days.`,
    })
  }

  const handleAcceptInvite = (member: StaffMember) => {
    try {
      acceptStaffInvite(member.id)
    } catch (cause) {
      setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to accept invitation.' })
      return
    }
    setFeedback({
      variant: 'success',
      message: `${member.name} accepted invitation and is now Active.`,
    })
  }

  const roleBadge = (role: StaffRole) => {
    if (role === 'Owner') return 'bg-selected text-primary border-primary/25'
    if (role === 'Sales Person') return 'bg-sky-50 text-sky-800 border-sky-200'
    if (role === 'Branch Manager') return 'bg-indigo-50 text-indigo-800 border-indigo-200'
    if (role === 'Stockkeeper') return 'bg-teal-50 text-teal-800 border-teal-200'
    return 'bg-app text-ink border-divider'
  }

  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {/* Simple Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex items-center sm:w-44">
          <select
            aria-label="Filter staff by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'all' | StaffRole)
              setCurrentPage(1)
            }}
            className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs focus:border-primary focus:outline-none cursor-pointer"
          >
            <option value="all">All Roles</option>
            <option value="Owner">Owner</option>
            <option value="Sales Person">Sales Person</option>
            <option value="Cashier">Cashier</option>
          </select>
          <svg className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-divider/80 bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted shadow-2xs">
            Plan Seats:{' '}
            <strong className="text-ink tabular-nums">
              {staff.filter((s) => s.status === 'Active' || s.status === 'Invited').length} /{' '}
              {planMaxStaff}
            </strong>
          </span>
          <Link
            to="/staff/invite"
            className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Invite Staff</span>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Total Staff</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <UsersIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.total}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.active}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">MFA Verified</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <ShieldCheckIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.mfa}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Pending Invites</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <MailIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.invited}
          </span>
        </div>
      </div>

      {/* Staff Table */}
      <div className="rounded-xl border border-indigo-200/80 bg-surface shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-indigo-200/60 bg-indigo-50/75 px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
            Team Members ({filtered.length})
          </h2>
          <div className="relative flex items-center w-full sm:w-60">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search staff..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginated.map((m) => (
            <div key={m.id} className="p-3.5 space-y-2 even:bg-indigo-50/30">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ThumbnailImage src={m.avatar} alt={m.name} className="h-9 w-9 shrink-0" isAvatar />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{m.name}</div>
                    <div className="text-xs text-ink-muted truncate">{m.email}</div>
                  </div>
                </div>
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${roleBadge(m.role)}`}>
                  {m.role}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-divider/40 text-xs">
                <span className="rounded-full bg-app border border-divider px-2 py-0.5 font-semibold">{m.status === 'Invited' ? 'Pending Invite' : m.status}</span>
                <span className="text-ink-muted truncate">{m.branches.join(', ')}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    to={`/staff/${m.id}/edit`}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink"
                  >
                    Edit
                  </Link>
                  {(m.status === 'Invited' || m.status === 'Expired') && (
                    <button
                      type="button"
                      onClick={() => handleResendInvite(m)}
                      className="rounded-lg border border-primary/40 bg-selected/50 px-2.5 py-1 font-semibold text-primary cursor-pointer"
                    >
                      Resend
                    </button>
                  )}
                  {m.status === 'Invited' && (
                    <Link to={`/auth/invite?invite=${encodeURIComponent(m.id)}`} className="text-primary underline">Open invite</Link>
                  )}
                  {m.status === 'Invited' && (
                    <button
                      type="button"
                      onClick={() => handleAcceptInvite(m)}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 cursor-pointer"
                    >
                      Accept
                    </button>
                  )}
                  {m.role !== 'Owner' && (
                    <button
                      type="button"
                      onClick={() => handleToggleRevoke(m)}
                      className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer"
                    >
                      {m.status === 'Revoked' ? 'Restore' : 'Revoke'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-indigo-200/60 bg-indigo-50 text-indigo-900 uppercase tracking-wider text-[11px] font-bold">
                <th className="py-3 px-4 font-bold">Member</th>
                <th className="py-3 px-3 font-bold">Role</th>
                <th className="py-3 px-3 font-bold">Branch Access</th>
                <th className="py-3 px-3 font-bold text-center">MFA</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginated.map((m) => (
                <tr key={m.id} className="even:bg-indigo-50/35 hover:bg-indigo-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <ThumbnailImage src={m.avatar} alt={m.name} className="h-8 w-8 shrink-0" isAvatar />
                      <div>
                        <div className="font-semibold text-ink text-sm">{m.name}</div>
                        <div className="text-xs text-ink-muted">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${roleBadge(m.role)}`}>
                      {m.role}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1">
                      {m.branches.map((br) => (
                        <span
                          key={br}
                          className="inline-flex rounded-md bg-app border border-divider/70 px-2 py-0.5 text-[11px] font-medium text-ink"
                        >
                          {br}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <span className={`text-xs font-semibold ${m.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'}`}>
                      {m.mfaEnabled ? 'Enabled' : 'Off'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        m.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.status === 'Invited'
                            ? 'bg-amber-100 text-amber-900'
                            : m.status === 'Expired'
                              ? 'bg-orange-100 text-orange-900'
                              : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {m.status === 'Invited' ? 'Pending Invite' : m.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/staff/${m.id}/edit`}
                        className="inline-flex h-8 items-center rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                      >
                        Edit
                      </Link>
                      {(m.status === 'Invited' || m.status === 'Expired') && (
                        <button
                          type="button"
                          onClick={() => handleResendInvite(m)}
                          className="h-8 rounded-lg border border-primary/35 bg-selected/45 px-2.5 text-xs font-semibold text-primary hover:bg-selected transition cursor-pointer"
                        >
                          Resend
                        </button>
                      )}
                      {m.status === 'Invited' && (
                        <Link to={`/auth/invite?invite=${encodeURIComponent(m.id)}`} className="text-xs text-primary underline">Open invite</Link>
                      )}
                      {m.status === 'Invited' && (
                        <button
                          type="button"
                          onClick={() => handleAcceptInvite(m)}
                          className="h-8 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                        >
                          Accept
                        </button>
                      )}
                      {m.role !== 'Owner' && (
                        <button
                          type="button"
                          onClick={() => handleToggleRevoke(m)}
                          className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:border-rose-300 hover:text-rose-700 transition cursor-pointer"
                        >
                          {m.status === 'Revoked' ? 'Restore' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="members"
        />
      </div>
    </div>
  )
}

export default StaffPage
