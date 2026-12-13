import { useAuth } from '../../auth/context/useAuth'
import { LiveNotificationsView } from '../components/LiveNotificationsView'

export function NotificationsPage() {
  const { session } = useAuth()
  if (session?.activeBusiness.role === 'platform_operator') {
    return <LiveNotificationsView scope={{ kind: 'superadmin' }} />
  }
  const businessId = session?.activeBusiness.businessId || ''
  return <LiveNotificationsView scope={{ kind: 'business', businessId }} />
}

export default NotificationsPage
