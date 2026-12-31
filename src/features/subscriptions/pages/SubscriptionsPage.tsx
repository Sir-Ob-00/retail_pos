import { useAuth } from '../../auth/context/useAuth'
import { Alert } from '../../../shared/ui/Alert'
import { LiveBusinessBillingTab } from '../../settings/components/LiveBusinessBillingTab'

/**
 * Subscription & Billing — plan, capacity usage, plan changes, cancellation and
 * invoices, all from the business subscription endpoints.
 */
export function SubscriptionsPage({ initialPlanId }: { initialPlanId?: string } = {}) {
  const { session } = useAuth()
  const businessId = session?.activeBusiness.businessId

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Subscription &amp; Billing
        </h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Manage plan entitlements, billing cycle, capacity usage, and tax invoices
        </p>
      </div>

      {session?.token && businessId && businessId !== 'unassigned' ? (
        <LiveBusinessBillingTab initialPlanId={initialPlanId} />
      ) : (
        <Alert variant="info" className="text-sm">
          Sign in as a business owner to view subscription limits, switch plans, and download invoices.
        </Alert>
      )}
    </div>
  )
}

export default SubscriptionsPage
