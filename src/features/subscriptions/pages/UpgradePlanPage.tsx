import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, CheckIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

export function UpgradePlanPage() {
  const { planId } = useParams<{ planId: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { plans, subscription, currentPlan, upgradeSubscriptionWithInvoice } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const targetPlan = plans.find((p) => p.id === planId)

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(subscription.billingCycle)
  const [paymentMethod, setPaymentMethod] = useState<'Card' | 'Mobile Money' | 'Bank Transfer'>(
    'Mobile Money',
  )
  const [error, setError] = useState<string | null>(null)

  if (!targetPlan) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Selected plan was not found.</Alert>
        <Link
          to="/subscriptions"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Subscriptions</span>
        </Link>
      </div>
    )
  }

  const monthlyRate =
    billingCycle === 'annual'
      ? Math.round(targetPlan.monthlyPrice * 0.85)
      : targetPlan.monthlyPrice
  const totalDue = billingCycle === 'annual' ? monthlyRate * 12 : monthlyRate

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = upgradeSubscriptionWithInvoice({
      planId: targetPlan.id as SubscriptionPlanId,
      billingCycle,
      paymentMethod,
    })
    if (!result.ok) {
      setError(result.message)
      return
    }
    navigate('/subscriptions', { state: { notice: result.message } })
  }

  return (
    <div className="space-y-5 pb-10 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link
          to="/subscriptions"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to subscriptions"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">
            Switch to {targetPlan.name} Plan
          </h1>
          <p className="text-xs text-ink-muted">
            Review new entitlements, choose payment method, and generate your billing invoice
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleConfirm} className="space-y-4">
        {/* Plan Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-divider bg-surface p-4 space-y-2">
            <p className="text-xs font-medium text-ink-muted">Current Plan</p>
            <p className="font-heading text-lg font-bold text-ink">{currentPlan.name}</p>
            <p className="text-xs text-ink-muted tabular-nums">
              {currentPlan.maxShops} shops · {currentPlan.maxTills} tills · {currentPlan.maxStaff} staff
            </p>
          </div>
          <div className="rounded-xl border border-primary/30 bg-selected/35 p-4 space-y-2">
            <p className="text-xs font-semibold text-primary">New Plan</p>
            <p className="font-heading text-lg font-bold text-black">{targetPlan.name}</p>
            <p className="text-xs text-ink tabular-nums">
              {targetPlan.maxShops} shops · {targetPlan.maxTills} tills · {targetPlan.maxStaff} staff
            </p>
          </div>
        </div>

        {/* Billing Cycle & Payment */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-ink">Billing Cycle</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['monthly', 'annual'] as const).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setBillingCycle(cycle)}
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    billingCycle === cycle
                      ? 'border-primary bg-selected/50 ring-2 ring-primary/15'
                      : 'border-divider bg-surface hover:bg-app/40'
                  }`}
                >
                  <div className="text-sm font-bold text-ink capitalize">{cycle}</div>
                  <div className="text-xs text-ink-muted mt-0.5 tabular-nums">
                    {cycle === 'monthly'
                      ? `${currency} ${formatMoney(targetPlan.monthlyPrice)} / month`
                      : `${currency} ${formatMoney(Math.round(targetPlan.monthlyPrice * 0.85))} / mo (Save 15%)`}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-ink">Payment Method</span>
            <div className="grid grid-cols-3 gap-2">
              {(['Mobile Money', 'Card', 'Bank Transfer'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`h-9.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    paymentMethod === method
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-divider bg-surface text-ink hover:bg-app'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          <ul className="space-y-1.5 pt-2 border-t border-divider/60 text-xs text-ink-muted">
            {targetPlan.features.map((feat) => (
              <li key={feat} className="flex items-center gap-1.5">
                <CheckIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between pt-3 border-t border-divider">
            <div>
              <p className="text-xs text-ink-muted">Total Due Today</p>
              <p className="font-heading text-xl font-extrabold text-primary tabular-nums">
                {currency} {formatMoney(totalDue)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/subscriptions"
                className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Confirm &amp; Pay</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default UpgradePlanPage
