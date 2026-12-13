import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { listBranches, type LiveBranch } from '../../branches/api/businessApi'
import {
  getStaffMember,
  STAFF_ROLE_LABELS,
  type LiveStaffMember,
} from '../api/staffApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, UsersIcon } from '../../../shared/ui/icons'

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never'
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

export function LiveStaffDetailView() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [member, setMember] = useState<LiveStaffMember | null>(null)
  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const [memberRes, branchRes] = await Promise.all([
          getStaffMember(token, businessId, id, controller.signal),
          listBranches(token, businessId, { status: 'all', limit: 100, signal: controller.signal }).catch(
            () => ({ branches: [], nextCursor: null, hasMore: false }),
          ),
        ])
        if (!active) return
        setMember(memberRes)
        setBranches(branchRes.branches)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load staff member details.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [id, token, businessId])

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of branches) {
      map.set(b.id, `${b.name} (${b.code})`)
    }
    return map
  }, [branches])

  if (isLoading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-xs text-ink-muted">
        Loading staff member...
      </div>
    )
  }

  if (error || !member) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Staff member not found.'}</Alert>
        <Link
          to="/staff"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Staff</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/staff"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Staff"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <UsersIcon className="h-5 w-5 text-primary shrink-0" />
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {member.fullName}
              </h1>
              <span className="rounded-full bg-selected/60 border border-primary/25 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                {STAFF_ROLE_LABELS[member.role] || member.role}
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                  member.status === 'active'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                }`}
              >
                {member.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">{member.email}</p>
          </div>
        </div>

        {member.status === 'active' && !isRestricted && (
          <Link
            to={`/staff/${member.membershipId}/edit`}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition shrink-0"
          >
            Edit Role &amp; Branches
          </Link>
        )}
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {member.status === 'revoked' && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          Access revoked on {formatDateTime(member.revokedAt)}
          {member.revokedReason ? ` — Reason: ${member.revokedReason}` : ''}. Restore this member
          from the Staff list to grant access again.
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-xl border border-divider bg-surface p-5 space-y-3">
          <h2 className="font-heading text-sm font-bold text-black border-b border-divider/70 pb-2.5">
            Membership &amp; Access
          </h2>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Membership ID</dt>
              <dd className="font-mono text-ink">{member.membershipId}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Account Status</dt>
              <dd className="font-semibold text-ink capitalize">{member.accountStatus}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">MFA</dt>
              <dd className="font-semibold text-emerald-700">Always On (Email OTP)</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Joined</dt>
              <dd className="text-ink tabular-nums">{formatDateTime(member.joinedAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Last Sign-In</dt>
              <dd className="text-ink tabular-nums">{formatDateTime(member.lastLoginAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Version</dt>
              <dd className="font-mono text-ink">{member.version}</dd>
            </div>
          </dl>

          <div className="pt-2 border-t border-divider/60 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Assigned Branches
            </p>
            {member.allBranches ? (
              <p className="text-xs font-medium text-ink">All active branches (Business Owner)</p>
            ) : member.branchIds.length === 0 ? (
              <p className="text-xs text-ink-muted">No branches assigned.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {member.branchIds.map((bid) => (
                  <Link
                    key={bid}
                    to={`/branches/${bid}`}
                    className="rounded-md bg-app border border-divider px-2 py-0.5 text-xs font-medium text-primary hover:underline"
                  >
                    {branchNameById.get(bid) || bid}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-divider/70 pb-2.5">
            <h2 className="font-heading text-sm font-bold text-black">Recent Activity</h2>
            <span className="text-[11px] text-ink-muted">Last 10 audited actions</span>
          </div>

          {!member.recentActivity || member.recentActivity.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No audited actions recorded for this member in this business yet.
            </p>
          ) : (
            <div className="divide-y divide-divider/60">
              {member.recentActivity.map((act, idx) => (
                <div
                  key={`${act.action}-${act.createdAt}-${idx}`}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-mono font-semibold text-ink">{act.action}</span>
                  <span className="text-ink-muted tabular-nums shrink-0">
                    {formatDateTime(act.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
