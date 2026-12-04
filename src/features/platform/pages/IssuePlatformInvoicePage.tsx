import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function IssuePlatformInvoicePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { platformBusinesses, plans, issuePlatformInvoice } = useWorkspaceData()

  const initialBizId = params.get('businessId') || platformBusinesses[0]?.id || ''
  const initialBiz = platformBusinesses.find((b) => b.id === initialBizId) || platformBusinesses[0]
  const initialPlan = plans.find((p) => p.id === (initialBiz?.planId || 'growth')) || plans[1]

  const [businessId, setBusinessId] = useState(initialBiz?.id || '')
  const [planId, setPlanId] = useState<SubscriptionPlanId>(initialBiz?.planId || 'growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(initialBiz?.billingCycle || 'monthly')
  const [amount, setAmount] = useState(String(initialPlan?.monthlyPrice ?? 1150))
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    return d.toISOString().slice(0, 10)
  })
  const [status, setStatus] = useState<'Pending' | 'Paid' | 'Past Due'>('Pending')
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const recalcAmount = (nextPlanId: SubscriptionPlanId, nextCycle: 'monthly' | 'annual') => {
    const p = plans.find((item) => item.id === nextPlanId)
    if (!p) return
    const nextAmt = nextCycle === 'annual' ? Math.round(p.monthlyPrice * 0.85 * 12) : p.monthlyPrice
    setAmount(String(nextAmt))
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
    const numericAmount = Number(amount)
    if (!businessId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Select a company and enter a valid invoice amount.')
      return
    }
    issuePlatformInvoice({
      businessId,
      planId,
      billingCycle,
      amount: numericAmount,
      dueAt,
      status,
      paymentMethod,
      notes,
    })
    navigate('/platform/subscriptions')
  }

  const selectedBiz = platformBusinesses.find((b) => b.id === businessId)

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/subscriptions"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Subscriptions"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Issue SaaS Invoice</h1>
          <p className="text-xs text-ink-muted">
            Generate a manual subscription or custom billing invoice for a tenant company
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="inv-plan" className="text-xs font-semibold text-ink">
              Plan Tier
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
              <option value="annual">Annual (15% discount)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="inv-amount" className="text-xs font-semibold text-ink">
              Amount ({selectedBiz?.currency || 'GHS'}) *
            </label>
            <input
              id="inv-amount"
              type="number"
              min="1"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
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
              Initial Invoice Status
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

          <div className="space-y-1.5">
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
            Invoice Notes / Reference
          </label>
          <input
            id="inv-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Custom onboarding fee + 2 extra shop add-ons"
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/platform/subscriptions"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Create Invoice</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default IssuePlatformInvoicePage
