import { useParams } from 'react-router'
import { SubscriptionsPage } from './SubscriptionsPage'

/** /subscriptions/upgrade/:planId — opens the change-plan dialog on that plan. */
export function UpgradePlanPage() {
  const { planId } = useParams<{ planId: string }>()
  return <SubscriptionsPage initialPlanId={planId} />
}

export default UpgradePlanPage
