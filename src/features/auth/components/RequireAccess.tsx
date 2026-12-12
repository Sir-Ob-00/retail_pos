import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { evaluateSessionAccess, isMembershipUsable } from '../api/authApi'
import { useAuth } from '../context/useAuth'
import { canVisit, landingPath, ROLE_LABELS } from '../lib/permissions'

export function AccessDenied({ reason }: { reason?: string }) {
  const { session } = useAuth()
  return <section role="alert" className="mx-auto max-w-xl rounded-2xl border border-divider bg-surface p-6 sm:p-8 space-y-4">
    <p className="text-xs uppercase font-bold tracking-wider text-primary">403 · Access denied</p>
    <h1 className="font-heading text-xl font-bold text-ink">This area is outside your access</h1>
    <p className="text-sm text-ink-muted">{reason || 'Your role does not have permission to open this page.'}</p>
    {session && <p className="text-sm text-ink">Signed in as <strong>{ROLE_LABELS[session.activeBusiness.role]}</strong>. Assigned shops: {session.activeBusiness.branches.map((b) => b.name).join(', ') || 'None'}.</p>}
    <div className="flex flex-wrap gap-3"><Link to={landingPath(session?.activeBusiness.role)} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary">Return to my workspace</Link></div>
  </section>
}

export function RequireAccess({ children }: { children: ReactNode }) {
  const { session, isHydrating } = useAuth()
  const location = useLocation()
  if (isHydrating) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-ink-muted">
        Restoring your session...
      </div>
    )
  }
  if (!session) return <Navigate to="/" replace state={{ from: location.pathname }} />
  if (session.user.passwordChangeRequired && location.pathname !== '/profile') {
    return <Navigate to="/profile" replace state={{ passwordChangeRequired: true }} />
  }
  const accessCheck = evaluateSessionAccess(session)
  if (!accessCheck.ok) {
    return <AccessDenied reason={accessCheck.message} />
  }
  if (!isMembershipUsable(session.activeBusiness)) {
    return (
      <AccessDenied
        reason={
          session.activeBusiness.businessStatus === 'closed'
            ? 'This business account has been closed and can no longer be accessed.'
            : 'This business account is suspended. Switch to an active business or contact support.'
        }
      />
    )
  }
  if (!canVisit(session.activeBusiness.role, location.pathname, session.activeBusiness.capabilities)) {
    return <AccessDenied />
  }
  if (session.activeBusiness.role === 'platform_operator') return children
  const branches = session.activeBusiness.branches
  const query = new URLSearchParams(location.search)
  const requestedBranch = query.get('branchId') || query.get('branch')
  if ((requestedBranch && requestedBranch !== 'all' && !branches.some((b) => b.id === requestedBranch)) ||
    (session.activeBranch && !branches.some((b) => b.id === session.activeBranch?.id))) {
    return <AccessDenied reason="You are not assigned to this shop. Choose one of your assigned shops using the shop switcher." />
  }
  if (!branches.length) return <AccessDenied reason="Your account has no assigned shops. Ask the business owner to assign your shop access." />
  return children
}
