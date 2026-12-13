import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveStaffDetailView } from '../components/LiveStaffDetailView'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  LockIcon,
  MailIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import {
  STAFF_ROLES,
  staffRoleBadge,
  staffStatusLabel,
  staffStatusPill,
} from '../lib/staffHelpers'

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function formatDate(raw?: string): string {
  if (!raw) return '—'
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return '—'
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function StaffDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveStaffDetailView />
  }
  return <LegacyStaffDetailPage />
}

function LegacyStaffDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { staff = [], branches = [], toggleRevokeStaff } = useWorkspaceData()
  const member = id ? staff.find((s) => s.id === id) : undefined

  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!confirmRevoke) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmRevoke(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmRevoke])

  const assignedShopEntries = useMemo(() => {
    if (!member) return []
    const activeBranches = branches.filter((b) => b.status === 'Active')
    if (member.branches.includes('All Branches')) {
      return activeBranches.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        city: b.city,
        linked: true,
      }))
    }
    return member.branches.map((name) => {
      const match = branches.find((b) => b.name.toLowerCase() === name.toLowerCase())
      return {
        id: match?.id || name,
        name: match?.name || name,
        code: match?.code || '',
        city: match?.city || '',
        linked: Boolean(match),
      }
    })
  }, [member, branches])

  if (!member) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Staff member not found.</Alert>
        <Link
          to="/staff"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Staff</span>
        </Link>
      </div>
    )
  }

  const roleDef = STAFF_ROLES.find((r) => r.value === member.role) || STAFF_ROLES[4]

  const handleToggleRevoke = () => {
    try {
      const next = toggleRevokeStaff(member.id)
      if (next) {
        setFeedback({
          variant: next === 'Revoked' ? 'info' : 'success',
          message:
            next === 'Revoked'
              ? `Revoked access for ${member.name}.`
              : `Restored access for ${member.name}.`,
        })
      }
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to update staff access.',
      })
    }
    setConfirmRevoke(false)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/staff"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to staff"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <ThumbnailImage src={member.avatar} alt={member.name} className="h-11 w-11 shrink-0" isAvatar />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
                {member.name}
              </h1>
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${staffRoleBadge(
                  member.role,
                )}`}
              >
                {member.role}
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${staffStatusPill(
                  member.status,
                )}`}
              >
                {staffStatusLabel(member.status)}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              {member.email} · Added {formatDate(member.acceptedAt || member.invitedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={`/staff/${encodeURIComponent(member.id)}/edit`}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-indigo-200/80 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            <PencilSvg className="h-3.5 w-3.5" />
            <span>Edit Staff</span>
          </Link>

          {member.role !== 'Owner' &&
            (member.status === 'Revoked' ? (
              <button
                type="button"
                onClick={handleToggleRevoke}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              >
                <RefreshCwIcon className="h-3.5 w-3.5" />
                <span>Restore Access</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRevoke(true)}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
              >
                <LockIcon className="h-3.5 w-3.5" />
                <span>Revoke Access</span>
              </button>
            ))}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Role</p>
          <p className="mt-1 font-heading text-sm sm:text-base font-extrabold leading-tight text-primary truncate">
            {member.role}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Permission level</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Account Status</p>
          <p
            className={`mt-1 font-heading text-sm sm:text-base font-extrabold leading-tight ${
              member.status === 'Active'
                ? 'text-emerald-700'
                : member.status === 'Revoked'
                  ? 'text-rose-700'
                  : 'text-amber-700'
            }`}
          >
            {staffStatusLabel(member.status)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {member.status === 'Active' ? 'Can sign in to POS' : 'Login disabled'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Assigned Shops</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {assignedShopEntries.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {member.branches.includes('All Branches') ? 'All active locations' : 'Assigned locations'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Two-Factor (MFA)</p>
          <p
            className={`mt-1 font-heading text-sm sm:text-base font-extrabold leading-tight ${
              member.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
            }`}
          >
            {member.mfaEnabled ? 'Enabled' : 'Off'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Login verification</p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Member Information */}
        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="font-heading text-sm font-bold text-black">Member Information</h2>
          </div>

          <div className="p-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Work Email
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  <a
                    href={`mailto:${member.email}`}
                    className="inline-flex items-center gap-1.5 text-primary hover:underline break-all"
                  >
                    <MailIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{member.email}</span>
                  </a>
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Staff ID
                </dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-ink">{member.id}</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Added On
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {formatDate(member.acceptedAt || member.invitedAt)}
                </dd>
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-divider/60">
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <ShieldCheckIcon
                    className={`h-4 w-4 shrink-0 ${
                      member.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
                    }`}
                  />
                  <span>
                    {member.mfaEnabled
                      ? 'Two-factor authentication is required on sign-in.'
                      : 'Two-factor authentication is currently off for this account.'}
                  </span>
                </div>
              </div>
            </dl>
          </div>
        </section>

        {/* Right: Role Capabilities & Assigned Shops */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Role Permissions · {member.role}
              </h2>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs sm:text-sm text-ink-muted">{roleDef.summary}</p>
              <ul className="space-y-2">
                {roleDef.capabilities.map((cap) => (
                  <li key={cap} className="flex items-start gap-2 text-xs sm:text-sm text-ink">
                    <CheckCircleIcon className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Assigned Shops ({assignedShopEntries.length})
              </h2>
              <Link
                to={`/staff/${encodeURIComponent(member.id)}/edit`}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Update Access
              </Link>
            </div>

            {assignedShopEntries.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs sm:text-sm text-ink-muted">
                No shops assigned to this staff member.
              </p>
            ) : (
              <div className="divide-y divide-divider/60">
                {assignedShopEntries.map((shop) =>
                  shop.linked ? (
                    <Link
                      key={shop.id}
                      to={`/branches/${encodeURIComponent(shop.id)}`}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-app/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <StoreIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">{shop.name}</p>
                          <p className="text-[11px] text-ink-muted">
                            <span className="font-mono">{shop.code}</span>
                            {shop.city ? ` · ${shop.city}` : ''}
                          </p>
                        </div>
                      </div>
                      <ArrowRightIcon className="h-4 w-4 text-ink-muted shrink-0" />
                    </Link>
                  ) : (
                    <div key={shop.id} className="px-5 py-3 flex items-center gap-2.5">
                      <StoreIcon className="h-4 w-4 text-ink-muted shrink-0" />
                      <span className="text-sm font-medium text-ink">{shop.name}</span>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Revoke Confirmation Dialog */}
      {confirmRevoke && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="revoke-staff-detail-title"
          onClick={() => setConfirmRevoke(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2
                  id="revoke-staff-detail-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  Revoke Staff Access
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRevoke(false)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted">
              <p>
                Revoke access for <strong className="text-ink">{member.name}</strong>? They will be
                blocked from signing in until restored, and one staff seat will be freed.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmRevoke(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleToggleRevoke}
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

export default StaffDetailPage
