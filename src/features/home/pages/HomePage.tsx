import { Navigate } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { LiveHomeDashboardView } from '../components/LiveHomeDashboardView'
import { LiveRoleWorkspaceView } from '../components/LiveRoleWorkspaceView'

export default function HomePage() {
  const { session } = useAuth()
  if (session?.activeBusiness.role === 'cashier') return <Navigate to="/pos" replace />
  if (session && !can(session.activeBusiness.role, 'reports')) {
    return <LiveRoleWorkspaceView key={session.activeBusiness.businessId} />
  }
  return <LiveHomeDashboardView key={session?.activeBusiness.businessId} />
}
