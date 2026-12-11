import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import {
  computeNextBillingDate,
  getAnnualSavings,
  getBilledTotal,
  getDisplayPlanFeatures,
  getEffectiveMonthlyPrice,
} from '../lib/subscriptionHelpers'

type PaymentMethodOption = 'Mobile Money' | 'Card' | 'Bank Transfer'

const PAYMENT_METHODS: {
  id: PaymentMethodOption
  subtitle: string
  refPlaceholder: string
}[] = [
  {
    id: 'Mobile Money',
    subtitle: 'MTN MoMo, Telecel Cash, AT Money',
    refPlaceholder: 'e.g. MOMO-884120 or payer phone number',
  },
  {
    id: 'Card',
    subtitle: 'Visa or Mastercard business card',
    refPlaceholder: 'e.g. Last 4 digits or authorization ref',
  },
  {
    id: 'Bank Transfer',
    subtitle: 'Instant settlement or wire reference',
    refPlaceholder: 'e.g. Bank transfer reference number',
  },
]

export function UpgradePlanPage() {
  const { planId } = useParams<{ planId: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const {
    plans,
    subscription,
    currentPlan,
    branches,
    staff,
    upgradeSubscriptionWithInvoice,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const safePlans = useMemo(() => plans ?? [], [plans])
  const safeBranches = useMemo(() => branches ?? [], [branches])
  const safeStaff = useMemo(() => staff ?? [], [staff])
  const targetPlan = safePlans.find((p) => p.id === planId)

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(subscription.billingCycle)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('Mobile Money')
  const [paymentReference, setPaymentReference] = useState('')
  const [error, setError] = useState<string | null>(null)

  const activeShops = useMemo(
    () => safeBranches.filter((b) => b.status === 'Active').length,
    [safeBranches],
  )
  const activeStaff = useMemo(
    () => safeStaff.filter((s) => s.status === 'Active' || s.status === 'Invited').length,
    [safeStaff],
  )

  if (!targetPlan) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Selected plan was not found.</Alert>
        <Link
          to="/subscriptions"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Subscriptions</span>
        </Link>
      </div>
    )
  }

  const isSamePlan = targetPlan.id === currentPlan.id
  const isUpgrade = targetPlan.monthlyPrice > currentPlan.monthlyPrice
  const overShops = activeShops > targetPlan.maxShops
  const overStaff = activeStaff > targetPlan.maxStaff
  const hasCapacityConflict = overShops || overStaff

  const monthlyRate = getEffectiveMonthlyPrice(targetPlan.monthlyPrice, billingCycle)
  const totalDue = getBilledTotal(targetPlan.monthlyPrice, billingCycle)
  const annualSavings = getAnnualSavings(targetPlan.monthlyPrice)
  const nextRenewalDate = computeNextBillingDate(billingCycle)
  const targetFeatures = getDisplayPlanFeatures(targetPlan)
  const activeMethodMeta =
    PAYMENT_METHODS.find((m) => m.id === paymentMethod) || PAYMENT_METHODS[0]

  const pageHeading = isSamePlan
    ? `Manage Billing · ${targetPlan.name} Plan`
    : isUpgrade
      ? `Upgrade to ${targetPlan.name} Plan`
      : `Switch to ${targetPlan.name} Plan`

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (hasCapacityConflict) return
    const result = upgradeSubscriptionWithInvoice({
      planId: targetPlan.id as SubscriptionPlanId,
      billingCycle,
      paymentMethod,
      paymentReference: paymentReference.trim() || undefined,
    })
    if (!result.ok) {
      setError(result.message)
      return
    }
    navigate('/subscriptions', { state: { notice: result.message } })
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to="/subscriptions"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to subscriptions"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
            {pageHeading}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Review plan entitlements, choose your billing cycle and payment method, and generate a
            paid tax invoice
          </p>
        </div>
      </div>

      {hasCapacityConflict && (
        <Alert variant="warning" className="text-sm">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangleIcon className="h-4 w-4 shrink-0" />
              <span>Current usage exceeds {targetPlan.name} plan limits</span>
            </div>
            <ul className="list-disc pl-5 text-xs space-y-1">
              {overShops && (
                <li>
                  You have <strong>{activeShops}</strong> active shops, but {targetPlan.name}{' '}
                  supports up to <strong>{targetPlan.maxShops}</strong>.{' '}
                  <Link to="/branches" className="font-semibold underline">
                    Archive shops &rarr;
                  </Link>
                </li>
              )}
              {overStaff && (
                <li>
                  You have <strong>{activeStaff}</strong> active staff accounts, but{' '}
                  {targetPlan.name} supports up to <strong>{targetPlan.maxStaff}</strong>.{' '}
                  <Link to="/staff" className="font-semibold underline">
                    Manage staff &rarr;
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </Alert>
      )}

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleConfirm} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Plan Comparison */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Plan Comparison</h2>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-divider bg-app/35 p-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Current Plan
                </p>
                <p className="font-heading text-lg font-bold text-ink">{currentPlan.name}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {currentPlan.maxShops} {currentPlan.maxShops === 1 ? 'shop' : 'shops'} ·{' '}
                  {currentPlan.maxStaff} staff seats
                </p>
                <p className="text-xs font-semibold text-ink tabular-nums">
                  {currency}{' '}
                  {formatMoney(
                    getEffectiveMonthlyPrice(currentPlan.monthlyPrice, subscription.billingCycle),
                  )}{' '}
                  / mo ({subscription.billingCycle === 'annual' ? 'Annual' : 'Monthly'})
                </p>
              </div>

              <div className="rounded-xl border border-primary/40 bg-selected/35 p-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {isSamePlan ? 'Selected Renewal' : 'New Plan'}
                </p>
                <p className="font-heading text-lg font-bold text-black">{targetPlan.name}</p>
                <p className="text-xs text-ink tabular-nums">
                  {targetPlan.maxShops} {targetPlan.maxShops === 1 ? 'shop' : 'shops'} ·{' '}
                  {targetPlan.maxStaff} staff seats
                </p>
                <p className="text-xs font-semibold text-primary tabular-nums">
                  {currency} {formatMoney(monthlyRate)} / mo (
                  {billingCycle === 'annual' ? 'Annual -15%' : 'Monthly'})
                </p>
              </div>
            </div>
          </section>

          {/* Card 2: Billing Cycle & Payment Method */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Billing Cycle &amp; Payment Method
              </h2>
            </div>

            <div className="p-5 space-y-5">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-ink">Billing Cycle</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['monthly', 'annual'] as const).map((cycle) => {
                    const selected = billingCycle === cycle
                    const cycleRate = getEffectiveMonthlyPrice(targetPlan.monthlyPrice, cycle)
                    return (
                      <button
                        key={cycle}
                        type="button"
                        onClick={() => setBillingCycle(cycle)}
                        className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-primary bg-selected/45 ring-1 ring-primary/20'
                            : 'border-divider bg-surface hover:bg-app/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-ink capitalize">{cycle}</span>
                          {cycle === 'annual' && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Save 15%
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted mt-1 tabular-nums">
                          {cycle === 'monthly'
                            ? `${currency} ${formatMoney(cycleRate)} / month`
                            : `${currency} ${formatMoney(cycleRate)} / mo · Save ${currency} ${formatMoney(annualSavings)}/yr`}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-ink">Payment Method</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PAYMENT_METHODS.map((method) => {
                    const selected = paymentMethod === method.id
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setPaymentMethod(method.id)}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          selected
                            ? 'border-primary bg-selected/45 ring-1 ring-primary/20'
                            : 'border-divider bg-surface hover:bg-app/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs sm:text-sm font-bold text-ink">{method.id}</span>
                          {selected && <CheckCircleIcon className="h-4 w-4 text-primary shrink-0" />}
                        </div>
                        <p className="text-[11px] text-ink-muted mt-1 leading-snug">
                          {method.subtitle}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="payment-reference" className="text-xs font-semibold text-ink">
                  Payment Reference <span className="font-normal text-ink-muted">(Optional)</span>
                </label>
                <input
                  id="payment-reference"
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={activeMethodMeta.refPlaceholder}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Link
              to="/subscriptions"
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={hasCapacityConflict}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Confirm &amp; Pay {currency} {formatMoney(totalDue)}</span>
            </button>
          </div>
        </div>

        {/* Sticky Order Summary Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Order Summary</h2>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Plan</span>
                  <span className="font-bold text-ink">{targetPlan.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Billing Cycle</span>
                  <span className="font-semibold text-ink capitalize">
                    {billingCycle === 'annual' ? 'Annual (-15%)' : 'Monthly'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Payment Method</span>
                  <span className="font-semibold text-ink">{paymentMethod}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Next Renewal</span>
                  <span className="font-semibold text-ink tabular-nums">{nextRenewalDate}</span>
                </div>
                {billingCycle === 'annual' && (
                  <div className="flex items-center justify-between gap-2 text-emerald-700">
                    <span>Annual Savings</span>
                    <span className="font-bold tabular-nums">
                      -{currency} {formatMoney(annualSavings)}
                    </span>
                  </div>
                )}
              </div>

              <div className="border-t border-divider pt-3 flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-ink">Total Due Today</span>
                <span className="font-heading text-xl font-extrabold text-primary tabular-nums">
                  {currency} {formatMoney(totalDue)}
                </span>
              </div>

              <div className="border-t border-divider/60 pt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Included Entitlements
                </p>
                <ul className="space-y-1.5 text-xs text-ink-muted">
                  {targetFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-1.5">
                      <CheckIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-app/50 px-3 py-2.5 text-[11px] text-ink-muted">
                <ShieldCheckIcon className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  A paid tax invoice is generated immediately and saved to your Billing Invoices
                  history.
                </span>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default UpgradePlanPage
