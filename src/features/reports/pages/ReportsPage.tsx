import { useAuth } from '../../auth/context/useAuth'
import { LiveReportsView } from '../components/LiveReportsView'

export function ReportsPage() {
  const { session } = useAuth()
  return <LiveReportsView key={session?.activeBusiness.businessId} />
}

export default ReportsPage
