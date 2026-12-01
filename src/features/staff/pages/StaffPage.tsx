import { useMemo, useState } from 'react'
import { STAFF_AVATARS } from '../../../shared/lib/productImages'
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
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

type StaffRole = 'Owner' | 'Branch Manager' | 'Stockkeeper' | 'Cashier'
type StaffStatus = 'Active' | 'Invited' | 'Revoked'

interface StaffMember {
  id: string
  name: string
  email: string
  avatar?: string
  role: StaffRole
  branches: string[]
  mfaEnabled: boolean
  status: StaffStatus
}

const INITIAL_STAFF: StaffMember[] = [
  { id: 'stf_1', name: 'Kwame Mensah', email: 'kwame@apextech.gh', avatar: STAFF_AVATARS.kofi, role: 'Owner', branches: ['All Branches'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_2', name: 'Ama Boateng', email: 'ama@apextech.gh', avatar: STAFF_AVATARS.abena, role: 'Branch Manager', branches: ['Osu Flagship'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_3', name: 'Emmanuel Tetteh', email: 'emmanuel@apextech.gh', avatar: STAFF_AVATARS.emmanuel, role: 'Branch Manager', branches: ['East Legon Branch'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_4', name: 'Kofi Addo', email: 'kofi.addo@apextech.gh', avatar: STAFF_AVATARS.kofi, role: 'Stockkeeper', branches: ['Osu Flagship', 'East Legon Branch'], mfaEnabled: false, status: 'Active' },
  { id: 'stf_5', name: 'Grace Asante', email: 'grace@apextech.gh', avatar: STAFF_AVATARS.grace, role: 'Cashier', branches: ['East Legon Branch'], mfaEnabled: false, status: 'Active' },
  { id: 'stf_6', name: 'Yaw Owusu', email: 'yaw.owusu@apextech.gh', role: 'Cashier', branches: ['Osu Flagship'], mfaEnabled: false, status: 'Invited' },
]

let stfSeq = 6

export function StaffPage() {
  const { session } = useAuth()
  const branchList = session?.activeBusiness.branches || []

  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF)
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info'; message: string } | null>(
    null,
  )

  // Invite Modal
  const [showInvite, setShowInvite] = useState(false)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<StaffRole>('Cashier')
  const [inviteBranch, setInviteBranch] = useState(branchList[0]?.name || 'Osu Flagship')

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
      invited: staff.filter((s) => s.status === 'Invited').length,
    }),
    [staff],
  )

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteName.trim() || !inviteEmail.trim()) return
    stfSeq += 1
    const created: StaffMember = {
      id: `stf_${stfSeq}`,
      name: inviteName.trim(),
      email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
      branches: inviteRole === 'Owner' ? ['All Branches'] : [inviteBranch],
      mfaEnabled: false,
      status: 'Invited',
    }
    setStaff((prev) => [created, ...prev])
    setShowInvite(false)
    setInviteName('')
    setInviteEmail('')
    setFeedback({ variant: 'success', message: `Invitation sent to ${created.email} (${created.role}).` })
  }

  const handleToggleRevoke = (member: StaffMember) => {
    if (member.role === 'Owner') return
    const next: StaffStatus = member.status === 'Revoked' ? 'Active' : 'Revoked'
    setStaff((prev) => prev.map((m) => (m.id === member.id ? { ...m, status: next } : m)))
    setFeedback({
      variant: 'info',
      message: `${member.name} access ${next === 'Revoked' ? 'revoked' : 'restored'}.`,
    })
  }

  const roleBadge = (role: StaffRole) => {
    if (role === 'Owner') return 'bg-selected text-primary border-primary/25'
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
            <option value="Branch Manager">Branch Manager</option>
            <option value="Stockkeeper">Stockkeeper</option>
            <option value="Cashier">Cashier</option>
          </select>
          <svg className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        <button
          type="button"
          onClick={() => setShowInvite(true)}
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Invite Staff</span>
        </button>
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
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="text-ink-muted truncate">{m.branches.join(', ')}</span>
                {m.role !== 'Owner' && (
                  <button
                    type="button"
                    onClick={() => handleToggleRevoke(m)}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer shrink-0"
                  >
                    {m.status === 'Revoked' ? 'Restore' : 'Revoke'}
                  </button>
                )}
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
                  <td className="py-3 px-3 text-sm text-ink">{m.branches.join(', ')}</td>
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
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {m.role === 'Owner' ? (
                      <span className="text-xs text-ink-muted">Primary</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleRevoke(m)}
                        className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:border-rose-300 hover:text-rose-700 transition cursor-pointer"
                      >
                        {m.status === 'Revoked' ? 'Restore' : 'Revoke'}
                      </button>
                    )}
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

      {/* Invite Staff Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setShowInvite(false)} />
          <form
            onSubmit={handleInviteSubmit}
            className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">Invite Team Member</h2>
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Akosua Mensah"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  placeholder="akosua@apextech.gh"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="Branch Manager">Branch Manager</option>
                    <option value="Stockkeeper">Stockkeeper</option>
                    <option value="Cashier">Cashier</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Branch</label>
                  <select
                    value={inviteBranch}
                    onChange={(e) => setInviteBranch(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    {branchList.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInvite(false)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Send Invite
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default StaffPage
