import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { toMinorUnits } from '../../catalogue/api/catalogueApi'
import {
  generateBillingIdempotencyKey,
  issueSuperAdminInvoice,
  listSuperAdminPlans,
  listSuperAdminSubscriptions,
  type BillingCycle,
  type LivePlatformPlan,
  type LivePlatformSubscription,
} from '../api/platformBillingApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'

export function LiveIssueInvoiceView() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const token = session?.token || ''

  const [subs, setSubs] = useState<LivePlatformSubscription[]>([])
  const [plans, setPlans] = useState<LivePlatformPlan[]>([])
  const [businessId, setBusinessId] = useState('')
  const [planId, setPlanId] = useState('')
  const [billingCycle, setBillingCycle] = useState<'' | BillingCycle>('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('100.00')
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400_000)
    return d.toISOString().slice(0, 16)
  })
  const [notes, setNotes] = useState('')
  const [idemKey, setIdemKey] = useState(() => generateBillingIdempotencyKey('inv'))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const [subRes, planRes] = await Promise.all([
          listSuperAdminSubscriptions(token, { limit: 100, signal: controller.signal }),
          listSuperAdminPlans(token, { limit: 100, signal: controller.signal }),
        ])
        if (controller.signal.aborted) return
        setSubs(subRes.subscriptions)
        setPlans(planRes.plans)
        if (subRes.subscriptions[0]?.business?.id) {
          setBusinessId(subRes.subscriptions[0].business.id)
        }
      } catch {
        // Non-blocking
      }
    })()
    return () => controller.abort()
  }, [token])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || !businessId.trim() || !description.trim()) return
    setError(null)
    const amountMinor = toMinorUnits(amount, 2)
    if (amountMinor === null || amountMinor <= 0) {
      setError('Invoice amount must be greater than 0.')
      return
    }
    const parsedDue = new Date(dueAt)
    if (!Number.isFinite(parsedDue.getTime())) {
      setError('Enter a valid due date.')
      return
    }

    setSubmitting(true)
    try {
      const created = await issueSuperAdminInvoice(
        token,
        {
          businessId: businessId.trim(),
          planId: planId || null,
          billingCycle: billingCycle || null,
          description: description.trim(),
          amountMinor,
          dueAt: parsedDue.toISOString(),
          notes: notes.trim() || null,
        },
        idemKey,
      )
      navigate('/platform/transactions', {
        state: { notice: `Invoice ${created.number} issued for ${created.business.name}.` },
      })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setIdemKey(generateBillingIdempotencyKey('inv'))
      }
      setError(extractErrorMessage(err, 'Unable to issue invoice.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div>
        <Link
          to="/platform/transactions"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Invoices</span>
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink tracking-tight">
          Issue Manual Invoice
        </h1>
        <p className="text-sm text-ink-muted">
          Create a pending GHS invoice for setup fees, contracted plans, or custom charges.
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Business *</label>
          {subs.length > 0 ? (
            <select
              required
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">Select business...</option>
              {subs
                .filter((s) => s.business?.id)
                .map((s) => (
                  <option key={s.id} value={s.business!.id}>
                    {s.business!.name} ({s.plan.name})
                  </option>
                ))}
            </select>
          ) : (
            <input
              type="text"
              required
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              placeholder="Business ID"
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm font-mono text-ink"
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              Plan (optional)
            </label>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">None / Custom</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              Billing Cycle (optional)
            </label>
            <select
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value as '' | BillingCycle)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">None</option>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Description *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Setup and onboarding training"
            className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              Amount (GHS) *
            </label>
            <input
              type="number"
              min={0.01}
              step={0.01}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Due Date *</label>
            <input
              type="datetime-local"
              required
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional payment instructions"
            className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Link
            to="/platform/transactions"
            className="inline-flex items-center h-10 rounded-lg border border-divider bg-app px-4 text-sm text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Issuing...' : 'Issue Invoice'}
          </button>
        </div>
      </form>
    </div>
  )
}
