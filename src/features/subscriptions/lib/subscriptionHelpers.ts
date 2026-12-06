import type {
  BillingInvoice,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { formatMoney } from '../../sales/data/mockSales'

export const ANNUAL_DISCOUNT_MULTIPLIER = 0.85

export interface LifecycleStateMeta {
  status: SubscriptionStatus
  badge: string
  valueTone: string
  summary: string
  effect: string
}

export const SUBSCRIPTION_LIFECYCLE_STATES: LifecycleStateMeta[] = [
  {
    status: 'Trial',
    badge: 'bg-sky-50 text-sky-800 border border-sky-200/80',
    valueTone: 'text-sky-700',
    summary: '14-day evaluation with full POS access',
    effect: '14-day evaluation · full POS checkout and shop/staff creation enabled',
  },
  {
    status: 'Active',
    badge: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
    valueTone: 'text-emerald-700',
    summary: 'Billing current · all features active',
    effect: 'Normal billing · all plan features and entitlements active',
  },
  {
    status: 'Past Due',
    badge: 'bg-amber-50 text-amber-800 border border-amber-200/80',
    valueTone: 'text-amber-700',
    summary: 'Payment overdue · expansion paused',
    effect: 'Payment overdue · POS checkout allowed; adding shops or staff is paused',
  },
  {
    status: 'Grace Period',
    badge: 'bg-orange-50 text-orange-800 border border-orange-200/80',
    valueTone: 'text-orange-700',
    summary: '7-day payment grace window',
    effect: '7-day checkout grace window · adding shops or staff is paused',
  },
  {
    status: 'Suspended',
    badge: 'bg-rose-50 text-rose-800 border border-rose-200/80',
    valueTone: 'text-rose-700',
    summary: 'POS checkout and expansion locked',
    effect: 'POS checkout, new shops, and adding staff are blocked until billing is restored',
  },
  {
    status: 'Cancelled',
    badge: 'bg-slate-100 text-slate-700 border border-slate-200',
    valueTone: 'text-ink-muted',
    summary: 'Subscription ended · read-only history',
    effect: 'Checkout and expansion disabled · reports, invoices, and exports remain available',
  },
]

export function getLifecycleMeta(status: SubscriptionStatus): LifecycleStateMeta {
  return (
    SUBSCRIPTION_LIFECYCLE_STATES.find((item) => item.status === status) ||
    SUBSCRIPTION_LIFECYCLE_STATES[1]
  )
}

export function getEffectiveMonthlyPrice(
  monthlyPrice: number,
  billingCycle: 'monthly' | 'annual',
): number {
  return billingCycle === 'annual'
    ? Math.round(monthlyPrice * ANNUAL_DISCOUNT_MULTIPLIER)
    : monthlyPrice
}

export function getBilledTotal(
  monthlyPrice: number,
  billingCycle: 'monthly' | 'annual',
): number {
  const rate = getEffectiveMonthlyPrice(monthlyPrice, billingCycle)
  return billingCycle === 'annual' ? rate * 12 : rate
}

export function getAnnualSavings(monthlyPrice: number): number {
  return Math.max(0, monthlyPrice * 12 - getBilledTotal(monthlyPrice, 'annual'))
}

export function computeNextBillingDate(
  billingCycle: 'monthly' | 'annual',
  fromDate = new Date(),
): string {
  const next = new Date(fromDate.getTime())
  if (billingCycle === 'annual') {
    next.setFullYear(next.getFullYear() + 1)
  } else {
    next.setMonth(next.getMonth() + 1)
  }
  return next.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function generateNextInvoiceId(
  existingInvoices: BillingInvoice[],
  now = new Date(),
): string {
  const year = now.getFullYear()
  const prefix = `INV-${year}-`
  const used = new Set(existingInvoices.map((inv) => inv.id))
  let seq = existingInvoices.length + 1
  for (const inv of existingInvoices) {
    if (inv.id.startsWith(prefix)) {
      const parsed = Number.parseInt(inv.id.slice(prefix.length), 10)
      if (Number.isFinite(parsed) && parsed >= seq) seq = parsed + 1
    }
  }
  let candidate = `${prefix}${String(seq).padStart(2, '0')}`
  while (used.has(candidate)) {
    seq += 1
    candidate = `${prefix}${String(seq).padStart(2, '0')}`
  }
  return candidate
}

export function formatShortDate(raw?: string): string {
  if (!raw) return '—'
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function invoiceStatusPill(status: BillingInvoice['status']): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'Past Due':
      return 'bg-amber-50 text-amber-800 border border-amber-200/80'
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200'
  }
}

export function getDisplayPlanFeatures(plan: SubscriptionPlan): string[] {
  const cleaned = plan.features.filter((f) => !/\btills?\b/i.test(f))
  const staffLine = `Up to ${plan.maxStaff} staff accounts`
  if (!cleaned.some((f) => /\bstaff\b/i.test(f))) {
    cleaned.splice(1, 0, staffLine)
  }
  return cleaned
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildBillingInvoiceHtml(
  inv: BillingInvoice,
  businessName: string,
  currency: string,
): string {
  const safeId = escapeHtml(inv.id)
  const safeBusiness = escapeHtml(businessName)
  const safePlan = escapeHtml(inv.plan)
  const safeDate = escapeHtml(inv.date)
  const safeCurrency = escapeHtml(currency)
  const safeStatus = escapeHtml(inv.status)
  const badgeStyle =
    inv.status === 'Paid'
      ? 'background:#ecfdf5;color:#065f46;'
      : inv.status === 'Past Due'
        ? 'background:#fffbeb;color:#92400e;'
        : 'background:#f1f5f9;color:#334155;'
  const totalLabel =
    inv.status === 'Paid' ? 'Total Paid' : inv.status === 'Past Due' ? 'Amount Due' : 'Invoice Total'

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Invoice ${safeId}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:32px auto;color:#0f172a;line-height:1.5;padding:0 16px}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left}th{font-size:12px;text-transform:uppercase;color:#475569}.right{text-align:right}.badge{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:12px;${badgeStyle}}</style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;">
    <div><h1 style="margin:0;font-size:22px;">TAX INVOICE</h1><p style="margin:4px 0;color:#64748b;">Retail POS Platform Billing</p></div>
    <div style="text-align:right;"><strong style="font-size:18px;">${safeId}</strong><br/><span class="badge">${safeStatus}</span></div>
  </div>
  <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
  <div style="display:flex;justify-content:space-between;font-size:14px;">
    <div><strong>Billed To:</strong><br/>${safeBusiness}</div>
    <div style="text-align:right;"><strong>Invoice Date:</strong> ${safeDate}<br/><strong>Currency:</strong> ${safeCurrency}</div>
  </div>
  <table>
    <thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
    <tbody><tr><td>${safePlan}</td><td class="right"><strong>${safeCurrency} ${formatMoney(inv.amount)}</strong></td></tr></tbody>
    <tfoot><tr><td><strong>${totalLabel}</strong></td><td class="right"><strong>${safeCurrency} ${formatMoney(inv.amount)}</strong></td></tr></tfoot>
  </table>
  <p style="font-size:12px;color:#64748b;">Thank you for subscribing to Retail POS.</p>
</body>
</html>`
}
