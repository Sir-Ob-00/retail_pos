import { useContext, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveIssueInvoiceView } from '../components/LiveIssueInvoiceView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function IssuePlatformInvoicePage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LiveIssueInvoiceView />
  }
  return <LegacyIssuePlatformInvoicePage />
}

function LegacyIssuePlatformInvoicePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { platformBusinesses, plans, coupons, issuePlatformInvoice } = useWorkspaceData()

  const initialBizId = params.get('businessId') || platformBusinesses[0]?.id || ''
  const initialBiz = platformBusinesses.find((b) => b.id === initialBizId) || platformBusinesses[0]
  const initialPlan = plans.find((p) => p.id === (initialBiz?.planId || 'growth')) || plans[1]

  const [businessId, setBusinessId] = useState(initialBiz?.id || '')
  const [planId, setPlanId] = useState<SubscriptionPlanId>(initialBiz?.planId || 'growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    initialBiz?.billingCycle || 'monthly',
  )
  const [couponCode, setCouponCode] = useState('')
  const [customAmount, setCustomAmount] = useState(String(initialPlan?.monthlyPrice ?? 1150))
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    return d.toISOString().slice(0, 10)
  })
  const [status, setStatus] = useState<'Pending' | 'Paid' | 'Past Due'>('Pending')
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const activeCoupons = coupons.filter((c) => c.active)
  const selectedBiz = platformBusinesses.find((b) => b.id === businessId)
  const selectedPlan = plans.find((p) => p.id === planId) || plans[1]
  const appliedCoupon = activeCoupons.find((c) => c.code === couponCode)

  const baseSubtotal = Number(customAmount) || 0
  const discountAmount = appliedCoupon
    ? appliedCoupon.discountType === 'Percent'
      ? Math.round((baseSubtotal * appliedCoupon.discountValue) / 100)
      : Math.min(baseSubtotal, appliedCoupon.discountValue)
    : 0
  const finalAmount = Math.max(0, baseSubtotal - discountAmount)

  const recalcAmount = (nextPlanId: SubscriptionPlanId, nextCycle: 'monthly' | 'annual') => {
    const p = plans.find((item) => item.id === nextPlanId)
    if (!p) return
    const nextAmt = nextCycle === 'annual' ? Math.round(p.monthlyPrice * 0.85 * 12) : p.monthlyPrice
    setCustomAmount(String(nextAmt))
  }

  const handleBusinessChange = (nextBizId: string) => {
    setBusinessId(nextBizId)
    const b = platformBusinesses.find((item) => item.id === nextBizId)
    if (b) {
      setPlanId(b.planId)
      const c = b.billingCycle || 'monthly'
      setBillingCycle(c)
      recalcAmount(b.planId, c)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!businessId || !Number.isFinite(finalAmount) || finalAmount <= 0) {
      setError('Select a company and enter a valid invoice amount.')
      return
    }
    const finalNotes = [
      notes.trim(),
      appliedCoupon ? `Promo ${appliedCoupon.code} (-${selectedBiz?.currency || 'GHS'} ${formatMoney(discountAmount)})` : '',
    ]
      .filter(Boolean)
      .join(' · ')

    issuePlatformInvoice({
      businessId,
      planId,
      billingCycle,
      amount: finalAmount,
      dueAt,
      status,
      paymentMethod,
      notes: finalNotes,
    })
    navigate('/platform/subscriptions')
  }

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/subscriptions"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Subscriptions"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Issue Invoice
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Create a subscription or custom billing invoice for a company account
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Company & Plan */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Company &amp; Plan
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="inv-biz" className="text-xs font-semibold text-ink">
                  Company Account *
                </label>
                <select
                  id="inv-biz"
                  value={businessId}
                  onChange={(e) => handleBusinessChange(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  {platformBusinesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.ownerName} · {b.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inv-plan" className="text-xs font-semibold text-ink">
                  Subscription Plan
                </label>
                <select
                  id="inv-plan"
                  value={planId}
                  onChange={(e) => {
                    const next = e.target.value as SubscriptionPlanId
                    setPlanId(next)
                    recalcAmount(next, billingCycle)
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({selectedBiz?.currency || 'GHS'} {formatMoney(p.monthlyPrice)}/mo)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inv-cycle" className="text-xs font-semibold text-ink">
                  Billing Cycle
                </label>
                <select
                  id="inv-cycle"
                  value={billingCycle}
                  onChange={(e) => {
                    const next = e.target.value as 'monthly' | 'annual'
                    setBillingCycle(next)
                    recalcAmount(planId, next)
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual (Save 15%)</option>
                </select>
              </div>
            </div>
          </section>

          {/* 2. Amount, Coupon & Payment Terms */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Amount &amp; Payment Terms
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="inv-amount" className="text-xs font-semibold text-ink">
                  Subtotal ({selectedBiz?.currency || 'GHS'}) *
                </label>
                <input
                  id="inv-amount"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inv-coupon" className="text-xs font-semibold text-ink">
                  Promo Coupon (Optional)
                </label>
                <select
                  id="inv-coupon"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="">No coupon</option>
                  {activeCoupons.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code} (
                      {c.discountType === 'Percent'
                        ? `${c.discountValue}% off`
                        : `${selectedBiz?.currency || 'GHS'} ${c.discountValue} off`}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inv-due" className="text-xs font-semibold text-ink">
                  Due Date *
                </label>
                <input
                  id="inv-due"
                  type="date"
                  required
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inv-status" className="text-xs font-semibold text-ink">
                  Invoice Status
                </label>
                <select
                  id="inv-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'Pending' | 'Paid' | 'Past Due')}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="Pending">Pending (Awaiting payment)</option>
                  <option value="Paid">Paid (Already settled)</option>
                  <option value="Past Due">Past Due</option>
                </select>
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="inv-method" className="text-xs font-semibold text-ink">
                  Payment Method
                </label>
                <select
                  id="inv-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Card">Card</option>
                  <option value="Enterprise Wire">Enterprise Wire</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-notes" className="text-xs font-semibold text-ink">
                Notes / Reference
              </label>
              <input
                id="inv-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Q1 subscription renewal + extra branch add-on"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </section>
        </div>

        {/* Sticky Live Invoice Summary */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="border-b border-divider/70 pb-3.5">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Invoice Summary
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              Billed to {selectedBiz?.name || '—'}
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Owner</span>
              <span className="font-semibold text-ink truncate">
                {selectedBiz?.ownerName || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Plan</span>
              <span className="font-semibold text-ink">
                {selectedPlan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Due Date</span>
              <span className="font-semibold text-ink tabular-nums">{dueAt}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Method</span>
              <span className="font-semibold text-ink">{paymentMethod}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Status</span>
              <span className="font-semibold text-ink">{status}</span>
            </div>
          </div>

          <div className="rounded-lg bg-app/70 p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-muted">Subtotal</span>
              <span className="font-semibold text-ink tabular-nums">
                {selectedBiz?.currency || 'GHS'} {formatMoney(baseSubtotal)}
              </span>
            </div>
            {appliedCoupon && (
              <div className="flex justify-between text-emerald-700">
                <span>Coupon ({appliedCoupon.code})</span>
                <span className="font-semibold tabular-nums">
                  -{selectedBiz?.currency || 'GHS'} {formatMoney(discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-divider text-sm">
              <span className="font-bold text-black">Total Due</span>
              <span className="font-heading text-lg font-extrabold text-primary tabular-nums">
                {selectedBiz?.currency || 'GHS'} {formatMoney(finalAmount)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Create Invoice</span>
            </button>
            <Link
              to="/platform/subscriptions"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default IssuePlatformInvoicePage
