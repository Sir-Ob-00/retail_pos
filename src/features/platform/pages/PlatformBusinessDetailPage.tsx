import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  PlatformInvoiceStatus,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  PlusIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformBusinessDetailPage() {
  const { id } = useParams<{ id: string }>()
  const {
    platformBusinesses,
    platformInvoices,
    merchantFeatureFlags,
    supportSessions,
    plans,
    updatePlatformBusiness,
    updateMerchantFeatureFlags,
    extendPlatformTrial,
    markPlatformInvoicePaid,
    voidPlatformInvoice,
    startSupportAccess,
    revokeSupportAccess,
  } = useWorkspaceData()

  const biz = platformBusinesses.find((b) => b.id === id)
  const [planId, setPlanId] = useState<SubscriptionPlanId>(biz?.planId || 'growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(biz?.billingCycle || 'monthly')
  const [status, setStatus] = useState<SubscriptionStatus>(biz?.status || 'Active')
  const [changeReason, setChangeReason] = useState('')
  const [supportDuration, setSupportDuration] = useState('30')
  const [supportReason, setSupportReason] = useState('')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'warning' | 'info'; message: string } | null>(
    null,
  )

  if (!biz) {
    return (
      <div className="space-y-4 pb-8">
        <Alert variant="warning">Business account not found.</Alert>
        <Link
          to="/platform/companies"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Companies</span>
        </Link>
      </div>
    )
  }

  const planObj = plans.find((p) => p.id === biz.planId) || plans[1]
  const maxTills = biz.maxTills ?? planObj?.maxTills ?? 10
  const maxStaff = biz.maxStaff ?? planObj?.maxStaff ?? 20
  const activeStaff = biz.activeStaff ?? 1

  const bizInvoices = platformInvoices.filter((inv) => inv.businessId === biz.id)
  const bizSupportSessions = supportSessions.filter((s) => s.businessId === biz.id)
  const flags = merchantFeatureFlags[biz.id] || {
    offlinePos: true,
    multiWarehouse: biz.planId !== 'starter',
    apiAccess: biz.planId === 'enterprise',
    advancedReports: biz.planId !== 'starter',
  }

  const handleSaveEntitlements = (e: FormEvent) => {
    e.preventDefault()
    if (!changeReason.trim()) {
      setFeedback({ variant: 'warning', message: 'Enter an operator audit reason before saving.' })
      return
    }
    try {
      updatePlatformBusiness(biz.id, { planId, billingCycle, status }, changeReason.trim())
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to change plan.',
      })
      return
    }
    setChangeReason('')
    setFeedback({
      variant: 'success',
      message: `Updated ${biz.name} to ${planId.toUpperCase()} (${billingCycle} · ${status}). Audit log recorded.`,
    })
  }

  const handleQuickExtendTrial = () => {
    extendPlatformTrial(biz.id, 14, 'Super Admin 14-day trial extension')
    setStatus('Trial')
    setFeedback({
      variant: 'success',
      message: `Extended trial for ${biz.name} by 14 days and recorded in Audit Log.`,
    })
  }

  const handleQuickToggleSuspend = () => {
    const nextStatus: SubscriptionStatus = biz.status === 'Suspended' ? 'Active' : 'Suspended'
    updatePlatformBusiness(
      biz.id,
      { status: nextStatus, healthStatus: nextStatus === 'Suspended' ? 'Critical' : 'Healthy' },
      nextStatus === 'Suspended' ? 'Manual Super Admin suspension' : 'Manual Super Admin reactivation',
    )
    setStatus(nextStatus)
    setFeedback({
      variant: nextStatus === 'Suspended' ? 'warning' : 'success',
      message: `${biz.name} is now ${nextStatus}.`,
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

  const invoicePill = (st: PlatformInvoiceStatus) => {
    if (st === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const statusPill = (st: SubscriptionStatus) => {
    if (st === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Trial') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due' || st === 'Grace Period') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  return (
    <div className="space-y-5 pb-10 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/platform/companies"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Companies"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink truncate">{biz.name}</h1>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(biz.status)}`}>
                {biz.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted truncate mt-0.5">
              {biz.id} · Owner: {biz.ownerName} ({biz.ownerEmail}) · {biz.country} · Renews {biz.renewalDate || '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleQuickExtendTrial}
            className="inline-flex items-center h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            Extend Trial (+14d)
          </button>
          <button
            type="button"
            onClick={handleQuickToggleSuspend}
            className={`inline-flex items-center h-8.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
              biz.status === 'Suspended'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            {biz.status === 'Suspended' ? 'Reactivate Account' : 'Suspend Account'}
          </button>
          <Link
            to={`/platform/invoices/new?businessId=${biz.id}`}
            className="inline-flex items-center gap-1 h-8.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Issue Invoice</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* Quota Utilization & Health Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-primary/25 bg-selected/25 p-4">
          <p className="text-sm font-bold text-black">Monthly Recurring</p>
          <p className="font-heading text-xl font-extrabold text-primary tabular-nums mt-1.5">
            {biz.currency} {formatMoney(biz.mrr)}
          </p>
          <p className="text-xs text-ink-muted capitalize mt-0.5">
            {biz.planId} · {biz.billingCycle || 'monthly'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Shops Quota</p>
          <p className="font-heading text-xl font-extrabold text-ink tabular-nums mt-1.5">
            {biz.activeShops} / {biz.maxShops}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-app overflow-hidden">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, Math.round((biz.activeShops / Math.max(1, biz.maxShops)) * 100))}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Tills Online</p>
          <p className="font-heading text-xl font-extrabold text-ink tabular-nums mt-1.5">
            {biz.onlineTills} / {biz.activeTills}
          </p>
          <p className="text-xs text-ink-muted tabular-nums mt-0.5">
            Limit: {maxTills} tills · {biz.pendingSyncEvents} queued
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Staff Seats</p>
          <p className="font-heading text-xl font-extrabold text-ink tabular-nums mt-1.5">
            {activeStaff} / {maxStaff}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-app overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600"
              style={{ width: `${Math.min(100, Math.round((activeStaff / Math.max(1, maxStaff)) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Plan Control & Timed Support Access */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSaveEntitlements}
          className="rounded-xl border border-divider bg-surface p-5 space-y-4"
        >
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Plan, Cycle &amp; Subscription Control
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    {p.name} ({biz.currency} {formatMoney(p.monthlyPrice)}/mo)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="plat-cycle" className="text-xs font-semibold text-ink">
                Billing Cycle
              </label>
              <select
                id="plat-cycle"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual (15% off)</option>
              </select>
            </div>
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
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Apply Plan &amp; Status Change</span>
          </button>
        </form>

        <form
          onSubmit={handleGrantSupport}
          className="rounded-xl border border-amber-200/80 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4.5 w-4.5 text-amber-600" />
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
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
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
          >
            <ShieldCheckIcon className="h-4 w-4" />
            <span>Grant Audited Support Access</span>
          </button>
        </form>
      </div>

      {/* Merchant Feature Flags */}
      <section className="rounded-xl border border-divider bg-surface p-5 space-y-3">
        <div>
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Merchant Module &amp; Feature Toggles
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Enable or restrict POS capabilities specifically for {biz.name} (logged in Audit History)
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {(
            [
              { key: 'offlinePos', label: 'Offline POS Mode', desc: 'Queue sales when internet drops' },
              { key: 'multiWarehouse', label: 'Multi-Warehouse', desc: 'Inter-branch stock transfers' },
              { key: 'advancedReports', label: 'Advanced BI Reports', desc: 'Margin, tax & CSV exports' },
              { key: 'apiAccess', label: 'API & Webhooks', desc: 'External ERP / e-commerce sync' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-start justify-between gap-2.5 rounded-lg border border-divider/80 bg-app/40 p-3 cursor-pointer hover:bg-app/70 transition"
            >
              <div>
                <p className="text-xs font-semibold text-ink">{item.label}</p>
                <p className="text-[11px] text-ink-muted mt-0.5">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={flags[item.key]}
                onChange={(e) => {
                  updateMerchantFeatureFlags(biz.id, { [item.key]: e.target.checked })
                  setFeedback({
                    variant: 'info',
                    message: `${item.label} ${e.target.checked ? 'enabled' : 'disabled'} for ${biz.name}.`,
                  })
                }}
                className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Company Invoices Ledger */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Company Billing Invoices ({bizInvoices.length})
          </h2>
          <Link
            to={`/platform/invoices/new?businessId=${biz.id}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            + Issue Manual Invoice
          </Link>
        </div>
        {bizInvoices.length === 0 ? (
          <p className="p-5 text-xs text-ink-muted">No invoices recorded for this company yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-3">Plan / Cycle</th>
                  <th className="py-2.5 px-3">Issued / Due</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {bizInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-ink">{inv.id}</div>
                      {inv.notes && <div className="text-[11px] text-ink-muted">{inv.notes}</div>}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-ink">
                      {inv.planId} · {inv.billingCycle}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                      {inv.issuedAt} &rarr; {inv.dueAt}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoicePill(inv.status)}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {inv.currency} {formatMoney(inv.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                      {(inv.status === 'Pending' || inv.status === 'Past Due') && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              markPlatformInvoicePaid(inv.id)
                              setStatus('Active')
                              setFeedback({
                                variant: 'success',
                                message: `Marked ${inv.id} Paid and activated ${biz.name}.`,
                              })
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              voidPlatformInvoice(inv.id, 'Voided by Super Admin')
                              setFeedback({ variant: 'info', message: `Voided invoice ${inv.id}.` })
                            }}
                            className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                          >
                            Void
                          </button>
                        </>
                      )}
                      {inv.status === 'Paid' && (
                        <span className="text-[11px] text-ink-muted">Paid {inv.paidAt || ''}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Support Sessions History */}
      {bizSupportSessions.length > 0 && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Support Access History ({bizSupportSessions.length})
            </h2>
          </div>
          <div className="divide-y divide-divider/60">
            {bizSupportSessions.map((sess) => (
              <div key={sess.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">
                    {sess.id} · {sess.durationMinutes} min · Granted by {sess.grantedBy}
                  </p>
                  <p className="text-ink-muted mt-0.5">{sess.reason}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      sess.status === 'Active'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                        : 'bg-app text-ink-muted border border-divider'
                    }`}
                  >
                    {sess.status}
                  </span>
                  {sess.status === 'Active' && (
                    <button
                      type="button"
                      onClick={() => {
                        revokeSupportAccess(sess.id)
                        setFeedback({ variant: 'info', message: `Revoked support session ${sess.id}.` })
                      }}
                      className="inline-flex items-center h-7.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default PlatformBusinessDetailPage
