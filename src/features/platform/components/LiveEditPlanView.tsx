import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { fromMinorUnits, toMinorUnits } from '../../catalogue/api/catalogueApi'
import {
  getSuperAdminPlan,
  updateSuperAdminPlan,
  type LivePlatformPlan,
} from '../api/platformBillingApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'

export function LiveEditPlanView() {
  const { id } = useParams<{ id: string }>()
  const planId = id ? decodeURIComponent(id) : ''
  const navigate = useNavigate()
  const { session } = useAuth()
  const token = session?.token || ''

  const [plan, setPlan] = useState<LivePlatformPlan | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [monthlyPrice, setMonthlyPrice] = useState('0.00')
  const [maxBranches, setMaxBranches] = useState('1')
  const [maxStaff, setMaxStaff] = useState('2')
  const [maxTills, setMaxTills] = useState('1')
  const [trialDays, setTrialDays] = useState('30')
  const [featuresText, setFeaturesText] = useState('')
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!token || !planId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getSuperAdminPlan(token, planId, controller.signal)
        if (controller.signal.aborted) return
        setPlan(res)
        setName(res.name)
        setDescription(res.description || '')
        setMonthlyPrice(fromMinorUnits(res.monthlyPriceMinor, 2))
        setMaxBranches(String(res.limits.branches))
        setMaxStaff(String(res.limits.staff))
        setMaxTills(String(res.limits.tills))
        setTrialDays(String(res.trialDays ?? 30))
        setFeaturesText((res.features || []).join('\n'))
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load plan.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, planId])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!plan || !reason.trim() || saving) return
    setError(null)
    const priceMinor = toMinorUnits(monthlyPrice, 2)
    if (!plan.isTrial && (priceMinor === null || priceMinor <= 0)) {
      setError('Monthly price must be greater than 0 for paid plans.')
      return
    }
    setSaving(true)
    try {
      const updated = await updateSuperAdminPlan(token, plan.id, plan.version, {
        name,
        description: description || null,
        monthlyPriceMinor: plan.isTrial ? undefined : (priceMinor ?? undefined),
        maxBranches: Number.parseInt(maxBranches, 10) || 1,
        maxStaff: Number.parseInt(maxStaff, 10) || 1,
        maxTills: Number.parseInt(maxTills, 10) || 1,
        trialDays: plan.isTrial ? Number.parseInt(trialDays, 10) || 30 : undefined,
        features: featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
        reason,
      })
      navigate('/platform/plans', {
        state: { notice: `Plan "${updated.name}" updated (v${updated.version}).` },
      })
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update plan.'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading plan...
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <Alert variant="danger">{error || 'Plan not found.'}</Alert>
        <Link to="/platform/plans" className="text-sm font-semibold text-primary hover:underline">
          ← Back to Plans
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div>
        <Link
          to="/platform/plans"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Plans</span>
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink tracking-tight">
          Edit Plan — {plan.name}
        </h1>
        <p className="text-xs text-ink-muted font-mono">
          {plan.code} · {plan.status} · v{plan.version}
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {plan.isTrial ? (
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Trial Days *</label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">GHS / mo *</label>
              <input
                type="number"
                min={0.01}
                step={0.01}
                required
                value={monthlyPrice}
                onChange={(e) => setMonthlyPrice(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Max Branches</label>
            <input
              type="number"
              min={1}
              required
              value={maxBranches}
              onChange={(e) => setMaxBranches(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Max Staff</label>
            <input
              type="number"
              min={1}
              required
              value={maxStaff}
              onChange={(e) => setMaxStaff(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Max Tills</label>
            <input
              type="number"
              min={1}
              required
              value={maxTills}
              onChange={(e) => setMaxTills(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">
            Features (one per line)
          </label>
          <textarea
            rows={4}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            className="w-full rounded-lg border border-divider bg-app p-2.5 text-xs text-ink"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Audit Reason *</label>
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Updated staff limit for Growth plan"
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Link
            to="/platform/plans"
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-app px-4 text-sm text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="h-9.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
