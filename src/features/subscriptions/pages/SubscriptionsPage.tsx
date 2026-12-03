import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  BillingInvoice,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadHtmlFile, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  DownloadIcon,
  PrinterIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

const LIFECYCLE_STATES: {
  status: SubscriptionStatus
  badge: string
  effect: string
}[] = [
  { status: 'Trial', badge: 'bg-sky-100 text-sky-900', effect: '14-day evaluation · full checkout & creation enabled' },
  { status: 'Active', badge: 'bg-emerald-100 text-emerald-800', effect: 'Normal billing · all entitlements active' },
  { status: 'Past Due', badge: 'bg-amber-100 text-amber-900', effect: 'Payment overdue · checkout allowed; expansion paused' },
  { status: 'Grace Period', badge: 'bg-orange-100 text-orange-900', effect: '7-day checkout window · expansion paused' },
  { status: 'Suspended', badge: 'bg-rose-100 text-rose-800', effect: 'POS checkout & new shop/staff/till creation BLOCKED' },
  { status: 'Cancelled', badge: 'bg-slate-200 text-slate-800', effect: 'Checkout and expansion blocked · history and exports available' },
]

export function SubscriptionsPage() {
  const { session } = useAuth()
  const {
    plans,
    subscription,
    currentPlan,
    branches,
    tills,
    staff,
    isCheckoutBlocked,
    setSubscriptionPlan,
    setSubscriptionBillingCycle,
    setSubscriptionStatus,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const businessName = session?.activeBusiness.businessName || 'Apex Computers & IT Retail'

  const activeShops = branches.filter((b) => b.status === 'Active').length
  const activeTills = tills.filter((t) => t.status !== 'Revoked').length
  const activeStaff = staff.filter((s) => s.status === 'Active' || s.status === 'Invited').length

  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
  } | null>(null)

  const totalPages = Math.max(1, Math.ceil(subscription.invoices.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedInvoices = subscription.invoices.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleSelectPlan = (plan: SubscriptionPlan) => {
    if (plan.id === subscription.planId) return
    const result = setSubscriptionPlan(plan.id)
    setFeedback({
      variant: result.ok ? 'success' : 'warning',
      message: result.message,
    })
  }

  const buildInvoiceHtml = (inv: BillingInvoice) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Invoice ${inv.id}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:32px auto;color:#0f172a;line-height:1.5}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left}th{font-size:12px;text-transform:uppercase;color:#475569}.right{text-align:right}.badge{display:inline-block;padding:2px 10px;border-radius:999px;background:#ecfdf5;color:#065f46;font-weight:700;font-size:12px}</style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;">
    <div><h1 style="margin:0;">TAX INVOICE</h1><p style="margin:4px 0;color:#64748b;">Retail POS Platform Billing</p></div>
    <div style="text-align:right;"><strong style="font-size:18px;">${inv.id}</strong><br/><span class="badge">${inv.status}</span></div>
  </div>
  <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
  <div style="display:flex;justify-content:space-between;font-size:14px;">
    <div><strong>Billed To:</strong><br/>${businessName}</div>
    <div style="text-align:right;"><strong>Invoice Date:</strong> ${inv.date}<br/><strong>Currency:</strong> ${currency}</div>
  </div>
  <table>
    <thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
    <tbody><tr><td>${inv.plan}</td><td class="right"><strong>${currency} ${formatMoney(inv.amount)}</strong></td></tr></tbody>
    <tfoot><tr><td><strong>Total Paid</strong></td><td class="right"><strong>${currency} ${formatMoney(inv.amount)}</strong></td></tr></tfoot>
  </table>
  <p style="font-size:12px;color:#64748b;">Thank you for subscribing to Retail POS.</p>
</body>
</html>`

  const handleDownloadInvoice = (inv: BillingInvoice) => {
    downloadHtmlFile(`${inv.id}.html`, buildInvoiceHtml(inv))
    setFeedback({ variant: 'success', message: `Downloaded invoice ${inv.id}.html.` })
  }

  const handlePrintInvoice = (inv: BillingInvoice) => {
    printHtmlDocument(`Invoice ${inv.id}`, buildInvoiceHtml(inv))
  }

  const currentLifecycle =
    LIFECYCLE_STATES.find((s) => s.status === subscription.status) || LIFECYCLE_STATES[1]

  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {isCheckoutBlocked && (
        <Alert variant="danger" className="text-sm">
          <strong>Account {subscription.status}:</strong> POS checkout, new shop creation, till
          enrolment, and staff invitations are currently locked. Switch status back to{' '}
          <strong>Active</strong> or <strong>Trial</strong> below to resume operations.
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs">Current Plan</span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <ShieldCheckIcon className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-heading text-base sm:text-lg font-bold text-ink">{currentPlan.name}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${currentLifecycle.badge}`}>
              {subscription.status}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs">Shops Used</span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <StoreIcon className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg font-bold text-ink tabular-nums">
            {activeShops} / {currentPlan.maxShops}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs">Tills / Staff</span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <BuildingIcon className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg font-bold text-ink tabular-nums">
            {activeTills}/{currentPlan.maxTills} tills · {activeStaff}/{currentPlan.maxStaff} staff
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs">Next Billing</span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <CalendarIcon className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg font-bold text-ink">
            {subscription.nextBillingDate}
          </span>
        </div>
      </div>

      {/* Subscription Lifecycle Control Panel */}
      <div className="rounded-xl border border-primary/20 bg-surface p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
              Subscription Lifecycle States
            </h2>
            <p className="text-xs text-ink-muted">
              Test how each billing state affects POS checkout, shop creation, till enrolment, and staff invites
            </p>
            <p className="text-xs text-ink-muted mt-1">
              Trial ends: {new Date(subscription.trialEndsAt).toLocaleString()} · Grace ends: {new Date(subscription.graceEndsAt).toLocaleString()}. Expired trials enter Past Due; expired grace periods suspend checkout automatically. Selecting a different Trial or overdue state starts a fresh demo window.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Link to="/pos" className="font-semibold text-primary hover:underline">
              Test at POS →
            </Link>
            <Link to="/branches/new" className="font-semibold text-primary hover:underline">
              Test Add Shop →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {LIFECYCLE_STATES.map((item) => {
            const selected = subscription.status === item.status
            return (
              <button
                key={item.status}
                type="button"
                onClick={() => {
                  setSubscriptionStatus(item.status, item.effect)
                  setFeedback({
                    variant:
                      item.status === 'Suspended' || item.status === 'Cancelled'
                        ? 'warning'
                        : 'info',
                    message: `Subscription state changed to ${item.status}: ${item.effect}.`,
                  })
                }}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  selected
                    ? 'border-primary bg-selected/65 ring-2 ring-primary/15'
                    : 'border-divider/80 bg-app/35 hover:bg-app'
                }`}
              >
                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${item.badge}`}>
                  {item.status}
                </span>
                <p className="mt-1.5 text-[11px] text-ink-muted leading-snug">{item.effect}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Plan Comparison */}
      <div className="rounded-xl border border-divider/90 bg-surface p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">Available Plans</h2>
          <div className="inline-flex rounded-lg border border-divider bg-app p-0.5 text-xs font-semibold">
            {(['monthly', 'annual'] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setSubscriptionBillingCycle(cycle)}
                className={`rounded-md px-3 py-1 transition cursor-pointer ${
                  subscription.billingCycle === cycle
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {cycle === 'monthly' ? 'Monthly' : 'Annual (-15%)'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {plans.map((plan) => {
            const isCurrent = plan.id === subscription.planId
            const displayPrice =
              subscription.billingCycle === 'annual'
                ? Math.round(plan.monthlyPrice * 0.85)
                : plan.monthlyPrice
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition ${
                  isCurrent
                    ? 'border-primary bg-selected/45 ring-2 ring-primary/15'
                    : 'border-divider/80 bg-surface'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-base font-bold text-ink">{plan.name}</h3>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                        <CheckCircleIcon className="h-3 w-3" /> Current
                      </span>
                    )}
                  </div>
                  <div className="font-heading text-2xl font-extrabold text-ink tabular-nums">
                    {currency} {formatMoney(displayPrice)}
                    <span className="text-xs font-normal text-ink-muted"> / mo</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-ink-muted">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-1.5">
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handleSelectPlan(plan)}
                  className={`h-9 w-full rounded-lg text-xs font-semibold transition cursor-pointer disabled:cursor-default ${
                    isCurrent
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-primary text-on-primary hover:bg-primary-hover'
                  }`}
                >
                  {isCurrent ? 'Active Plan' : `Switch to ${plan.name}`}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Billing Invoices Table */}
      <div className="rounded-xl border border-primary/15 bg-surface shadow-2xs overflow-hidden">
        <div className="border-b border-primary/15 bg-selected/50 px-4 py-3 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">Billing Invoices</h2>
          <span className="text-xs text-ink-muted">{subscription.invoices.length} invoices</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead>
              <tr className="border-b border-primary/15 bg-selected/30 text-[11px] font-bold uppercase tracking-wider text-primary">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-4 text-right">Download / Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginatedInvoices.map((inv) => (
                <tr key={inv.id} className="even:bg-selected/20 hover:bg-selected/45 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs font-bold text-ink">{inv.id}</td>
                  <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">{inv.date}</td>
                  <td className="py-3 px-3 text-sm font-medium text-ink">{inv.plan}</td>
                  <td className="py-3 px-3 text-right font-bold text-ink tabular-nums">
                    {currency} {formatMoney(inv.amount)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoice(inv)}
                        className="inline-flex items-center gap-1 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                      >
                        <DownloadIcon className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintInvoice(inv)}
                        className="inline-flex items-center gap-1 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-ink transition cursor-pointer"
                      >
                        <PrinterIcon className="h-3.5 w-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={subscription.invoices.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="invoices"
        />
      </div>
    </div>
  )
}

export default SubscriptionsPage
