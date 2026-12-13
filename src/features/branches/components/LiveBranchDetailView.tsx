import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { getBranch, type LiveBranch } from '../api/businessApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, StoreIcon } from '../../../shared/ui/icons'

function formatDateTime(iso?: string | null): string {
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

export function LiveBranchDetailView() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [branch, setBranch] = useState<LiveBranch | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const data = await getBranch(token, businessId, id, controller.signal)
        if (!active) return
        setBranch(data)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load branch details.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [id, token, businessId])

  if (isLoading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-xs text-ink-muted">
        Loading branch details...
      </div>
    )
  }

  if (error || !branch) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Branch not found.'}</Alert>
        <Link
          to="/branches"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Branches</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/branches"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Branches"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StoreIcon className="h-5 w-5 text-primary shrink-0" />
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {branch.name}
              </h1>
              <span className="rounded-md bg-app border border-divider px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                {branch.code}
              </span>
              {branch.isHeadquarters && (
                <span className="rounded-full bg-selected/60 border border-primary/25 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                  Head Office
                </span>
              )}
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                  branch.status === 'active'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-app text-ink-muted border border-divider'
                }`}
              >
                {branch.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {[branch.address, branch.city].filter(Boolean).join(', ') || 'No street address'} ·{' '}
              <span className="font-mono">{branch.timezone}</span>
            </p>
          </div>
        </div>

        {isOwner && branch.status === 'active' && !isRestricted && (
          <Link
            to={`/branches/${branch.id}/edit`}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition shrink-0"
          >
            Edit Branch
          </Link>
        )}
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {branch.status === 'archived' && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          This branch was archived on {formatDateTime(branch.archivedAt)}
          {branch.archivedReason ? ` — Reason: ${branch.archivedReason}` : ''}. Reactivate it from
          the Branches list to edit or resume operations.
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-xl border border-divider bg-surface p-5 space-y-3">
          <h2 className="font-heading text-sm font-bold text-black border-b border-divider/70 pb-2.5">
            Branch Information
          </h2>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Branch ID</dt>
              <dd className="font-mono text-ink">{branch.id}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Manager</dt>
              <dd className="font-semibold text-ink">
                {branch.manager
                  ? `${branch.manager.fullName} (${branch.manager.role.replace(/_/g, ' ')})`
                  : 'Unassigned'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Time Zone</dt>
              <dd className="font-mono text-ink">{branch.timezone}</dd>
            </div>
            {typeof branch.version === 'number' && (
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Version</dt>
                <dd className="font-mono text-ink">{branch.version}</dd>
              </div>
            )}
            {branch.createdAt && (
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Created</dt>
                <dd className="text-ink tabular-nums">{formatDateTime(branch.createdAt)}</dd>
              </div>
            )}
            {branch.updatedAt && (
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Last Updated</dt>
                <dd className="text-ink tabular-nums">{formatDateTime(branch.updatedAt)}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-divider/70 pb-2.5">
            <h2 className="font-heading text-sm font-bold text-black">Assigned Staff</h2>
            {branch.summary && (
              <span className="rounded-full bg-app border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                {branch.summary.staffCount} active
              </span>
            )}
          </div>

          {!branch.summary ? (
            <p className="text-xs text-ink-muted">
              Staff summary is available to owners and branch managers.
            </p>
          ) : branch.summary.assignedStaff.length === 0 ? (
            <p className="text-xs text-ink-muted">No non-owner staff currently assigned here.</p>
          ) : (
            <div className="divide-y divide-divider/60">
              {branch.summary.assignedStaff.map((member) => (
                <div
                  key={member.membershipId}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-ink">{member.fullName}</span>
                  <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted capitalize">
                    {member.role.replace(/_/g, ' ')}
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
