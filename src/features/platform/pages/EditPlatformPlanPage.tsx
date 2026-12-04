import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

export function EditPlatformPlanPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { plans, updateSubscriptionPlanConfig } = useWorkspaceData()

  const plan = plans.find((p) => p.id === id)
  const [name, setName] = useState(plan?.name || '')
  const [monthlyPrice, setMonthlyPrice] = useState(String(plan?.monthlyPrice ?? 0))
  const [maxShops, setMaxShops] = useState(String(plan?.maxShops ?? 1))
  const [maxTills, setMaxTills] = useState(String(plan?.maxTills ?? 2))
  const [maxStaff, setMaxStaff] = useState(String(plan?.maxStaff ?? 5))
  const [featuresText, setFeaturesText] = useState((plan?.features || []).join('\n'))
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!plan) {
    return (
      <div className="space-y-4 pb-8">
        <Alert variant="warning">Subscription plan not found.</Alert>
        <Link
          to="/platform/plans"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Plans</span>
        </Link>
      </div>
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !reason.trim()) {
      setError('Enter a plan name and operator audit reason.')
      return
    }
    const price = Number(monthlyPrice)
    const shops = Math.max(1, Number(maxShops) || 1)
    const tills = Math.max(1, Number(maxTills) || 1)
    const staff = Math.max(1, Number(maxStaff) || 1)
    if (!Number.isFinite(price) || price < 0) {
      setError('Enter a valid monthly price.')
      return
    }

    const features = featuresText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    updateSubscriptionPlanConfig(
      plan.id as SubscriptionPlanId,
      {
        name: name.trim(),
        monthlyPrice: price,
        maxShops: shops,
        maxTills: tills,
        maxStaff: staff,
        features: features.length > 0 ? features : plan.features,
      },
      reason.trim(),
    )

    navigate('/platform/plans')
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/plans"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Plans"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Edit {plan.name} Plan</h1>
          <p className="text-xs text-ink-muted">
            Changes sync immediately to onboarding, active companies, and Business Owner upgrade pages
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
            <label htmlFor="plan-name" className="text-xs font-semibold text-ink">
              Plan Display Name *
            </label>
            <input
              id="plan-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="plan-price" className="text-xs font-semibold text-ink">
              Monthly Price (GHS) *
            </label>
            <input
              id="plan-price"
              type="number"
              min="0"
              step="1"
              required
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="plan-shops" className="text-xs font-semibold text-ink">
              Max Shops
            </label>
            <input
              id="plan-shops"
              type="number"
              min="1"
              required
              value={maxShops}
              onChange={(e) => setMaxShops(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="plan-tills" className="text-xs font-semibold text-ink">
              Max Tills
            </label>
            <input
              id="plan-tills"
              type="number"
              min="1"
              required
              value={maxTills}
              onChange={(e) => setMaxTills(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="plan-staff" className="text-xs font-semibold text-ink">
              Max Staff
            </label>
            <input
              id="plan-staff"
              type="number"
              min="1"
              required
              value={maxStaff}
              onChange={(e) => setMaxStaff(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="plan-features" className="text-xs font-semibold text-ink">
            Included Features (one per line)
          </label>
          <textarea
            id="plan-features"
            rows={5}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="plan-reason" className="text-xs font-semibold text-ink">
            Operator Audit Reason *
          </label>
          <input
            id="plan-reason"
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Q1 2027 pricing & quota update approved by finance"
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/platform/plans"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Save Plan Changes</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default EditPlatformPlanPage
