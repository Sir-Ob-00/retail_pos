import { useState } from 'react'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  DownloadIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

type PlanId = 'starter' | 'growth' | 'enterprise'

interface PlanOption {
  id: PlanId
  name: string
  monthlyPrice: number
  maxShops: number
  maxTills: number
  maxStaff: number
  features: string[]
}

const PLANS: PlanOption[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 450,
    maxShops: 1,
    maxTills: 2,
    maxStaff: 5,
    features: ['1 active shop', 'Up to 2 offline tills', 'Daily CSV exports'],
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPrice: 1150,
    maxShops: 3,
    maxTills: 8,
    maxStaff: 15,
    features: ['Up to 3 active shops', 'Inter-branch transfers', 'Consolidated reports'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPrice: 2800,
    maxShops: 10,
    maxTills: 30,
    maxStaff: 60,
    features: ['Up to 10 active shops', 'Priority support', 'Custom audit retention'],
  },
]

const BILLING_HISTORY = [
  { id: 'INV-2026-11', date: '01 Nov 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
  { id: 'INV-2026-10', date: '01 Oct 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
  { id: 'INV-2026-09', date: '01 Sep 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
  { id: 'INV-2026-08', date: '01 Aug 2026', plan: 'Starter (Monthly)', amount: 450, status: 'Paid' },
  { id: 'INV-2026-07', date: '01 Jul 2026', plan: 'Starter (Monthly)', amount: 450, status: 'Paid' },
  { id: 'INV-2026-06', date: '01 Jun 2026', plan: 'Onboarding & Setup', amount: 1500, status: 'Paid' },
]

export function SubscriptionsPage() {
  const { session } = useAuth()
  const currency = session?.activeBusiness.currency || 'GHS'
  const activeShops = session?.activeBusiness.branches.length || 2

  const [currentPlanId, setCurrentPlanId] = useState<PlanId>('growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
  } | null>(null)

  const currentPlan = PLANS.find((p) => p.id === currentPlanId) || PLANS[1]
  const totalPages = Math.max(1, Math.ceil(BILLING_HISTORY.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedInvoices = BILLING_HISTORY.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleSelectPlan = (plan: PlanOption) => {
    if (plan.id === currentPlanId) return
    if (activeShops > plan.maxShops) {
      setFeedback({
        variant: 'warning',
        message: `Cannot downgrade to ${plan.name} (${plan.maxShops} shop max) while ${activeShops} shops are active. Archive extra shops first.`,
      })
      return
    }
    setCurrentPlanId(plan.id)
    setFeedback({
      variant: 'success',
      message: `Subscription updated to ${plan.name} (${plan.maxShops} active shops). Entitlement audit recorded.`,
    })
  }

  const handleDownloadInvoice = (invId: string) => {
    setFeedback({ variant: 'info', message: `Invoice ${invId}.pdf prepared for download.` })
  }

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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active Plan</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <BuildingIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
            {currentPlan.name}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Shop Quota</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <StoreIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {activeShops} / {currentPlan.maxShops}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Next Renewal</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <CalendarIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
            01 Jan 2027
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-teal-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Account State</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700">
              <ShieldCheckIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-heading text-base sm:text-lg xl:text-xl font-bold text-emerald-700">
            <CheckCircleIcon className="h-4.5 w-4.5" />
            Active
          </span>
        </div>
      </div>

      {/* Plan Selection */}
      <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
            Subscription Plans
          </h2>
          <div className="inline-flex rounded-lg bg-app p-1 border border-divider/70 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                billingCycle === 'monthly' ? 'bg-surface text-ink shadow-2xs' : 'text-ink-muted'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                billingCycle === 'annual' ? 'bg-surface text-ink shadow-2xs' : 'text-ink-muted'
              }`}
            >
              Annual (-15%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {PLANS.map((plan) => {
            const isCurrent = plan.id === currentPlanId
            const displayPrice =
              billingCycle === 'annual' ? Math.round(plan.monthlyPrice * 0.85) : plan.monthlyPrice

            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition ${
                  isCurrent
                    ? 'border-primary bg-selected/35 ring-1 ring-primary/25'
                    : 'border-divider bg-surface hover:border-primary/40'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-heading text-base font-bold text-ink">{plan.name}</span>
                    {isCurrent && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                        Current
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 tabular-nums">
                    <span className="text-xs text-ink-muted">{currency}</span>
                    <span className="font-heading text-2xl font-extrabold text-ink">
                      {formatMoney(displayPrice)}
                    </span>
                    <span className="text-xs text-ink-muted">/mo</span>
                  </div>
                  <ul className="space-y-1.5 pt-2 border-t border-divider/60 text-xs text-ink-muted">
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
                  className={`h-9 w-full rounded-lg text-xs font-semibold transition cursor-pointer ${
                    isCurrent
                      ? 'bg-app text-ink-muted cursor-default'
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

      {/* Billing History Table */}
      <div className="rounded-xl border border-primary/20 bg-surface shadow-2xs overflow-hidden">
        <div className="border-b border-primary/15 bg-selected/55 px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">Billing History</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-primary/15 bg-selected/85 text-primary uppercase tracking-wider text-[11px] font-bold">
                <th className="py-3 px-4 font-bold">Invoice</th>
                <th className="py-3 px-3 font-bold">Date</th>
                <th className="py-3 px-3 font-bold">Plan</th>
                <th className="py-3 px-3 font-bold text-right">Amount ({currency})</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginatedInvoices.map((inv) => (
                <tr key={inv.id} className="even:bg-selected/25 hover:bg-selected/55 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-ink whitespace-nowrap">{inv.id}</td>
                  <td className="py-3 px-3 text-ink-muted whitespace-nowrap">{inv.date}</td>
                  <td className="py-3 px-3 font-medium text-ink whitespace-nowrap">{inv.plan}</td>
                  <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                    {formatMoney(inv.amount)}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(inv.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                    >
                      <DownloadIcon className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={BILLING_HISTORY.length}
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
