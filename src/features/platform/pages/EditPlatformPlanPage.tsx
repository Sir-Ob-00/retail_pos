import { useContext, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveEditPlanView } from '../components/LiveEditPlanView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function EditPlatformPlanPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LiveEditPlanView />
  }
  return <LegacyEditPlatformPlanPage />
}

function LegacyEditPlatformPlanPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    plans,
    platformBusinesses,
    createSubscriptionPlan,
    updateSubscriptionPlanConfig,
  } = useWorkspaceData()

  const isCreate = !id
  const plan = id ? plans.find((p) => p.id === id) : undefined

  const [name, setName] = useState(plan?.name || '')
  const [monthlyPrice, setMonthlyPrice] = useState(String(plan?.monthlyPrice ?? 1500))
  const [maxShops, setMaxShops] = useState(String(plan?.maxShops ?? 5))
  const [maxTills, setMaxTills] = useState(String(plan?.maxTills ?? 15))
  const [maxStaff, setMaxStaff] = useState(String(plan?.maxStaff ?? 30))
  const [featuresText, setFeaturesText] = useState(
    (
      plan?.features || [
        'Offline POS & sync',
        'Multi-branch stock transfers',
        'Advanced sales & profit reports',
        'Priority support & audit logs',
      ]
    ).join('\n'),
  )
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!isCreate && !plan) {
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

  const parsedPrice = Math.max(0, Number(monthlyPrice) || 0)
  const parsedShops = Math.max(1, Number(maxShops) || 1)
  const parsedTills = Math.max(1, Number(maxTills) || 1)
  const parsedStaff = Math.max(1, Number(maxStaff) || 1)
  const previewFeatures = featuresText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  // Revenue impact preview when editing an existing plan
  const affectedActive = plan
    ? platformBusinesses.filter((b) => b.planId === plan.id && b.status === 'Active')
    : []
  const currentRevenue = affectedActive.reduce((s, b) => s + b.mrr, 0)
  const projectedRevenue = affectedActive.length * parsedPrice
  const revenueDelta = projectedRevenue - currentRevenue

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !reason.trim()) {
      setError('Enter a plan name and audit reason.')
      return
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Enter a valid monthly price.')
      return
    }

    if (isCreate) {
      const created = createSubscriptionPlan(
        {
          name: name.trim(),
          monthlyPrice: parsedPrice,
          maxShops: parsedShops,
          maxTills: parsedTills,
          maxStaff: parsedStaff,
          features: previewFeatures,
        },
        reason.trim(),
      )
      navigate('/platform/plans', {
        state: { notice: `Created new "${created.name}" plan (GHS ${formatMoney(created.monthlyPrice)}/mo).` },
      })
      return
    }

    if (plan) {
      updateSubscriptionPlanConfig(
        plan.id as SubscriptionPlanId,
        {
          name: name.trim(),
          monthlyPrice: parsedPrice,
          maxShops: parsedShops,
          maxTills: parsedTills,
          maxStaff: parsedStaff,
          features: previewFeatures.length > 0 ? previewFeatures : plan.features,
        },
        reason.trim(),
      )
      navigate('/platform/plans', {
        state: { notice: `Updated "${name.trim()}" plan pricing & limits.` },
      })
    }
  }

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/plans"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Plans"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isCreate ? 'Create Subscription Plan' : `Edit ${plan?.name} Plan`}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isCreate
              ? 'Add a new subscription tier available for onboarding and company upgrades'
              : 'Changes sync immediately to onboarding, active companies, and Business Owner upgrade screens'}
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
          {/* 1. Pricing & Identity */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Plan Name &amp; Pricing
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="plan-name" className="text-xs font-semibold text-ink">
                  Plan Name *
                </label>
                <input
                  id="plan-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Professional"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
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
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Limits & Features */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Plan Limits &amp; Features
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="plan-shops" className="text-xs font-semibold text-ink">
                  Max Shops *
                </label>
                <input
                  id="plan-shops"
                  type="number"
                  min="1"
                  required
                  value={maxShops}
                  onChange={(e) => setMaxShops(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plan-tills" className="text-xs font-semibold text-ink">
                  Max POS Tills *
                </label>
                <input
                  id="plan-tills"
                  type="number"
                  min="1"
                  required
                  value={maxTills}
                  onChange={(e) => setMaxTills(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plan-staff" className="text-xs font-semibold text-ink">
                  Max Staff Accounts *
                </label>
                <input
                  id="plan-staff"
                  type="number"
                  min="1"
                  required
                  value={maxStaff}
                  onChange={(e) => setMaxStaff(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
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
                className="w-full rounded-lg border border-divider bg-surface p-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="plan-reason" className="text-xs font-semibold text-ink">
                Audit Reason *
              </label>
              <input
                id="plan-reason"
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isCreate
                    ? 'e.g. Launched mid-market Pro tier for multi-branch retailers'
                    : 'e.g. Q1 pricing & quota update approved by management'
                }
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </section>
        </div>

        {/* Right: Sticky Live Plan Card Preview + Revenue Impact */}
        <aside className="xl:col-span-4 space-y-4 xl:sticky xl:top-20">
          <div className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-divider/70 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Live Plan Preview
              </span>
              <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                15% Annual Off
              </span>
            </div>

            <div>
              <h2 className="font-heading text-base font-bold text-black">
                {name.trim() || 'Untitled Plan'}
              </h2>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-heading text-2xl font-extrabold text-primary tabular-nums">
                  GHS {formatMoney(parsedPrice)}
                </span>
                <span className="text-xs text-ink-muted">/ month</span>
              </div>
              <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                Annual: GHS {formatMoney(Math.round(parsedPrice * 0.85))}/mo
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-app/70 p-3 text-center">
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Shops</p>
                <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                  {parsedShops}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Tills</p>
                <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                  {parsedTills}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Staff</p>
                <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                  {parsedStaff}
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-ink-muted">
              {previewFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircleIcon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            {!isCreate && affectedActive.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1">
                <p className="font-semibold text-amber-900">
                  Affects {affectedActive.length} active{' '}
                  {affectedActive.length === 1 ? 'company' : 'companies'}
                </p>
                <p className="text-amber-800 tabular-nums">
                  Monthly Revenue impact:{' '}
                  <strong>
                    {revenueDelta >= 0 ? '+' : ''}GHS {formatMoney(revenueDelta)}/mo
                  </strong>
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2 border-t border-divider/70">
              <button
                type="submit"
                className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>{isCreate ? 'Create Plan' : 'Save Plan Changes'}</span>
              </button>
              <Link
                to="/platform/plans"
                className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
              >
                Cancel
              </Link>
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default EditPlatformPlanPage
