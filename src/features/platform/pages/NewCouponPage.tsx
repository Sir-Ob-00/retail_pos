import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { PlatformCoupon } from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

export function NewCouponPage() {
  const navigate = useNavigate()
  const { createCoupon } = useWorkspaceData()

  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [discountType, setDiscountType] = useState<'Percent' | 'Fixed'>('Percent')
  const [discountValue, setDiscountValue] = useState('15')
  const [appliesTo, setAppliesTo] = useState<PlatformCoupon['appliesTo']>('All Plans')
  const [maxUses, setMaxUses] = useState('50')
  const [expiresAt, setExpiresAt] = useState('2027-06-30')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const val = Number(discountValue)
    if (!code.trim() || !Number.isFinite(val) || val <= 0) {
      setError('Enter a coupon code and a valid discount amount.')
      return
    }
    createCoupon({
      code,
      description: description || `Promo code ${code.toUpperCase()}`,
      discountType,
      discountValue: val,
      appliesTo,
      maxUses: Math.max(1, Number(maxUses) || 50),
      expiresAt,
      active: true,
    })
    navigate('/platform/system')
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/system"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to System Settings"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Create SaaS Promo Coupon</h1>
          <p className="text-xs text-ink-muted">
            Configure a percentage or fixed GHS discount code for merchant subscriptions
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="cpn-code" className="text-xs font-semibold text-ink">
              Coupon Code *
            </label>
            <input
              id="cpn-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              placeholder="e.g. ACCRA2027"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm font-bold text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cpn-plan" className="text-xs font-semibold text-ink">
              Applies To
            </label>
            <select
              id="cpn-plan"
              value={appliesTo}
              onChange={(e) => setAppliesTo(e.target.value as PlatformCoupon['appliesTo'])}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="All Plans">All Plans</option>
              <option value="Starter">Starter</option>
              <option value="Growth">Growth</option>
              <option value="Enterprise">Enterprise</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cpn-type" className="text-xs font-semibold text-ink">
              Discount Type
            </label>
            <select
              id="cpn-type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'Percent' | 'Fixed')}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="Percent">Percentage (%)</option>
              <option value="Fixed">Fixed Amount (GHS)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cpn-val" className="text-xs font-semibold text-ink">
              Discount Value *
            </label>
            <input
              id="cpn-val"
              type="number"
              min="1"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cpn-max" className="text-xs font-semibold text-ink">
              Max Redemptions
            </label>
            <input
              id="cpn-max"
              type="number"
              min="1"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cpn-exp" className="text-xs font-semibold text-ink">
              Expiry Date *
            </label>
            <input
              id="cpn-exp"
              type="date"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cpn-desc" className="text-xs font-semibold text-ink">
            Description
          </label>
          <input
            id="cpn-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. 15% off first 6 months for annual retail signups"
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/platform/system"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Create Coupon</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default NewCouponPage
