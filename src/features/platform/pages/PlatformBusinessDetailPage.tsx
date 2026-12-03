import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformBusinessDetailPage() {
  const { id } = useParams<{ id: string }>()
  const {
    platformBusinesses,
    supportSessions,
    plans,
    updatePlatformBusiness,
    startSupportAccess,
    revokeSupportAccess,
  } = useWorkspaceData()

  const biz = platformBusinesses.find((b) => b.id === id)
  const [planId, setPlanId] = useState<SubscriptionPlanId>(biz?.planId || 'growth')
  const [status, setStatus] = useState<SubscriptionStatus>(biz?.status || 'Active')
  const [changeReason, setChangeReason] = useState('')
  const [supportDuration, setSupportDuration] = useState('30')
  const [supportReason, setSupportReason] = useState('')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'warning'; message: string } | null>(
    null,
  )

  if (!biz) {
    return (
      <div className="space-y-4 pb-8">
        <Alert variant="warning">Business account not found.</Alert>
        <Link
          to="/platform"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Platform Console</span>
        </Link>
      </div>
    )
  }

  const bizSupportSessions = supportSessions.filter((s) => s.businessId === biz.id)

  const handleSaveEntitlements = (e: FormEvent) => {
    e.preventDefault()
    if (!changeReason.trim()) {
      setFeedback({ variant: 'warning', message: 'Enter an operator audit reason before saving.' })
      return
    }
    try { updatePlatformBusiness(biz.id, { planId, status }, changeReason.trim()) }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to change plan.' }); return }
    setChangeReason('')
    setFeedback({
      variant: 'success',
      message: `Updated ${biz.name} to ${planId.toUpperCase()} (${status}). Audit log recorded.${biz.id === 'biz_apex_01' ? ' Live workspace entitlements synced immediately.' : ''}`,
    })
  }

  const handleGrantSupport = (e: FormEvent) => {
    e.preventDefault()
    if (!supportReason.trim()) {
      setFeedback({ variant: 'warning', message: 'Enter a support ticket or reason to grant timed access.' })
      return
    }
    const mins = Number(supportDuration) || 30
    const created = startSupportAccess(biz.id, mins, supportReason.trim())
    setSupportReason('')
    setFeedback({
      variant: 'success',
      message: `Support session ${created.id} started for ${mins} minutes and logged in Audit History.`,
    })
  }

  return (
    <div className="space-y-4 pb-8 max-w-4xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to Platform Console"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">{biz.name}</h1>
          <p className="text-xs text-ink-muted">
            {biz.id} · Owner: {biz.ownerName} ({biz.ownerEmail}) · {biz.country}
          </p>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* Health Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">MRR</p>
          <p className="font-heading text-lg font-bold text-ink tabular-nums mt-1">
            {biz.currency} {formatMoney(biz.mrr)}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Shops</p>
          <p className="font-heading text-lg font-bold text-ink tabular-nums mt-1">
            {biz.activeShops} / {biz.maxShops}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Tills Online</p>
          <p className="font-heading text-lg font-bold text-ink tabular-nums mt-1">
            {biz.onlineTills} / {biz.activeTills}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Sync Queue</p>
          <p className="font-heading text-lg font-bold text-ink tabular-nums mt-1">
            {biz.pendingSyncEvents} queued
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Plan & Subscription Control */}
        <form
          onSubmit={handleSaveEntitlements}
          className="rounded-xl border border-divider/90 bg-surface p-5 shadow-2xs space-y-4"
        >
          <h2 className="font-heading text-sm font-bold text-ink">Plan &amp; Subscription Status</h2>

          <div className="space-y-1.5">
            <label htmlFor="plat-plan" className="text-xs font-semibold text-ink">
              Assigned Plan
            </label>
            <select
              id="plat-plan"
              value={planId}
              onChange={(e) => setPlanId(e.target.value as SubscriptionPlanId)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.maxShops} shops · {p.maxTills} tills · {biz.currency} {formatMoney(p.monthlyPrice)}/mo)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="plat-status" className="text-xs font-semibold text-ink">
              Subscription Status
            </label>
            <select
              id="plat-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              {(['Trial', 'Active', 'Past Due', 'Grace Period', 'Suspended', 'Cancelled'] as const).map(
                (st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="plat-reason" className="text-xs font-semibold text-ink">
              Operator Audit Reason *
            </label>
            <input
              id="plat-reason"
              type="text"
              required
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              placeholder="e.g. Approved manual grace extension per ticket #4102"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Apply Plan &amp; Status Change</span>
          </button>
        </form>

        {/* Time-Limited Support Access */}
        <form
          onSubmit={handleGrantSupport}
          className="rounded-xl border border-amber-200 bg-surface p-5 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4.5 w-4.5 text-amber-600" />
            <h2 className="font-heading text-sm font-bold text-ink">
              Time-Limited Support Access
            </h2>
          </div>
          <p className="text-xs text-ink-muted">
            Grants audited, time-boxed support access to diagnose sync or billing issues. Automatically
            expires when the timer ends or when revoked.
          </p>

          <div className="space-y-1.5">
            <label htmlFor="sup-duration" className="text-xs font-semibold text-ink">
              Access Duration
            </label>
            <select
              id="sup-duration"
              value={supportDuration}
              onChange={(e) => setSupportDuration(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
              <option value="120">2 hours (max)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-reason" className="text-xs font-semibold text-ink">
              Support Ticket / Reason *
            </label>
            <input
              id="sup-reason"
              type="text"
              required
              value={supportReason}
              onChange={(e) => setSupportReason(e.target.value)}
              placeholder="e.g. Ticket #8821 — Investigate offline till queue"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-amber-700 transition cursor-pointer"
          >
            <ShieldCheckIcon className="h-4 w-4" />
            <span>Start Timed Support Session</span>
          </button>

          {bizSupportSessions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-divider/60">
              {bizSupportSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-app/50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-ink">{sess.id} · {sess.status}</div>
                    <div className="text-[11px] text-ink-muted truncate">{sess.reason}</div>
                  </div>
                  {sess.status === 'Active' && (
                    <button
                      type="button"
                      onClick={() => revokeSupportAccess(sess.id)}
                      className="rounded-md bg-rose-50 border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

export default PlatformBusinessDetailPage
