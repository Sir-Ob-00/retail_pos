import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { BillingInvoice } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile, downloadHtmlFile, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  EyeIcon,
  LockIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import {
  SUBSCRIPTION_LIFECYCLE_STATES,
  buildBillingInvoiceHtml,
  formatShortDate,
  getAnnualSavings,
  getBilledTotal,
  getDisplayPlanFeatures,
  getEffectiveMonthlyPrice,
  getLifecycleMeta,
  invoiceStatusPill,
} from '../lib/subscriptionHelpers'

type InvoiceStatusFilter = 'all' | BillingInvoice['status']

export function SubscriptionsPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()
  const {
    plans,
    subscription,
    currentPlan,
    branches,
    staff,
    isCheckoutBlocked,
    isCreationBlocked,
    setSubscriptionBillingCycle,
    setSubscriptionStatus,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const businessName = session?.activeBusiness.businessName || 'Apex Computers & IT Retail'

  const safePlans = useMemo(() => plans ?? [], [plans])
  const safeBranches = useMemo(() => branches ?? [], [branches])
  const safeStaff = useMemo(() => staff ?? [], [staff])
  const allInvoices = useMemo(() => subscription?.invoices ?? [], [subscription])

  const activeShops = useMemo(
    () => safeBranches.filter((b) => b.status === 'Active').length,
    [safeBranches],
  )
  const activeStaff = useMemo(
    () => safeStaff.filter((s) => s.status === 'Active' || s.status === 'Invited').length,
    [safeStaff],
  )

  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<InvoiceStatusFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [previewInvoice, setPreviewInvoice] = useState<BillingInvoice | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [showSimulator, setShowSimulator] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!previewInvoice && !confirmCancel) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewInvoice(null)
        setConfirmCancel(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [previewInvoice, confirmCancel])

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase()
    return allInvoices.filter((inv) => {
      if (invoiceStatusFilter !== 'all' && inv.status !== invoiceStatusFilter) return false
      if (!q) return true
      return [inv.id, inv.plan, inv.date, inv.status].join(' ').toLowerCase().includes(q)
    })
  }, [allInvoices, invoiceSearch, invoiceStatusFilter])

  const hasInvoiceFilters = invoiceSearch.trim() !== '' || invoiceStatusFilter !== 'all'
  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedInvoices = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize)

  const currentLifecycle = getLifecycleMeta(subscription.status)
  const currentMonthlyRate = getEffectiveMonthlyPrice(
    currentPlan.monthlyPrice,
    subscription.billingCycle,
  )
  const nextChargeAmount = getBilledTotal(currentPlan.monthlyPrice, subscription.billingCycle)
  const cycleLabel = subscription.billingCycle === 'annual' ? 'Annual (-15%)' : 'Monthly'

  const shopPct = Math.min(100, Math.round((activeShops / Math.max(1, currentPlan.maxShops)) * 100))
  const staffPct = Math.min(100, Math.round((activeStaff / Math.max(1, currentPlan.maxStaff)) * 100))
  const shopsRemaining = Math.max(0, currentPlan.maxShops - activeShops)
  const staffRemaining = Math.max(0, currentPlan.maxStaff - activeStaff)

  const nextUpgradePlan = useMemo(
    () =>
      [...safePlans]
        .sort((a, b) => a.monthlyPrice - b.monthlyPrice)
        .find((p) => p.monthlyPrice > currentPlan.monthlyPrice) || null,
    [safePlans, currentPlan],
  )

  const handleExportCsv = () => {
    if (filteredInvoices.length === 0) return
    downloadCsvFile(`billing_invoices_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Invoice ID', 'Date', 'Plan', 'Status', `Amount (${currency})`],
      ...filteredInvoices.map((inv) => [
        inv.id,
        inv.date,
        inv.plan,
        inv.status,
        inv.amount.toFixed(2),
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filteredInvoices.length} invoice${filteredInvoices.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const handleDownloadInvoice = (inv: BillingInvoice) => {
    downloadHtmlFile(`${inv.id}.html`, buildBillingInvoiceHtml(inv, businessName, currency))
    setFeedback({ variant: 'success', message: `Downloaded invoice ${inv.id}.html.` })
  }

  const handlePrintInvoice = (inv: BillingInvoice) => {
    printHtmlDocument(`Invoice ${inv.id}`, buildBillingInvoiceHtml(inv, businessName, currency))
  }

  const handleConfirmCancelSubscription = () => {
    setSubscriptionStatus(
      'Cancelled',
      'Cancelled by business owner · history and exports remain available',
    )
    setConfirmCancel(false)
    setFeedback({
      variant: 'warning',
      message: 'Subscription cancelled. POS checkout and expansion are now paused.',
    })
  }

  const handleReactivateSubscription = () => {
    setSubscriptionStatus('Active', 'Billing restored by business owner')
    setFeedback({
      variant: 'success',
      message: 'Subscription restored to Active. POS checkout and expansion are enabled.',
    })
  }

  const barTone = (pct: number) =>
    pct >= 100 ? 'bg-rose-600' : pct >= 80 ? 'bg-amber-500' : 'bg-primary'

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Subscription &amp; Billing
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage plan entitlements, billing cycle, capacity usage, and tax invoices
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filteredInvoices.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>

          {isCreationBlocked ? (
            <Link
              to={`/subscriptions/upgrade/${currentPlan.id}`}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Pay &amp; Restore</span>
            </Link>
          ) : nextUpgradePlan ? (
            <Link
              to={`/subscriptions/upgrade/${nextUpgradePlan.id}`}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <span>Upgrade to {nextUpgradePlan.name}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              to={`/subscriptions/upgrade/${currentPlan.id}`}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <span>Manage Billing</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {isCheckoutBlocked && (
        <Alert variant="danger" className="text-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <strong>Account {subscription.status}:</strong> POS checkout, new shops, and adding
              staff are currently locked. Restore billing to resume store operations.
            </div>
            <button
              type="button"
              onClick={handleReactivateSubscription}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 transition cursor-pointer self-start sm:self-auto"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Restore Active</span>
            </button>
          </div>
        </Alert>
      )}

      {!isCheckoutBlocked && isCreationBlocked && (
        <Alert variant="warning" className="text-sm">
          <strong>Account {subscription.status}:</strong> POS checkout remains available, but adding
          new shops or staff is paused until billing is settled. Grace window ends{' '}
          <strong>{formatShortDate(subscription.graceEndsAt)}</strong>.
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-black">Current Plan</p>
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${currentLifecycle.badge}`}
            >
              {subscription.status}
            </span>
          </div>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary truncate">
            {currentPlan.name}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {currency} {formatMoney(currentMonthlyRate)} / mo · {cycleLabel}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Shops Used</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              shopsRemaining === 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {activeShops} / {currentPlan.maxShops}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {shopsRemaining === 0
              ? 'Shop limit reached'
              : `${shopsRemaining} shop slot${shopsRemaining === 1 ? '' : 's'} remaining`}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Staff Seats</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              staffRemaining === 0 ? 'text-amber-700' : 'text-indigo-700'
            }`}
          >
            {activeStaff} / {currentPlan.maxStaff}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {staffRemaining === 0
              ? 'Seat limit reached'
              : `${staffRemaining} seat${staffRemaining === 1 ? '' : 's'} available`}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Next Billing</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {subscription.status === 'Cancelled' ? 'Ended' : subscription.nextBillingDate}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {subscription.status === 'Cancelled'
              ? 'Auto-renewal disabled'
              : `${currency} ${formatMoney(nextChargeAmount)} scheduled`}
          </p>
        </div>
      </div>

      {/* Plan Usage & Account Billing Status */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Plan Usage &amp; Account Status
          </h2>
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${currentLifecycle.badge}`}
          >
            {subscription.status}
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Capacity Meters */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <StoreIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>Active Shops</span>
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-ink tabular-nums">
                    {activeShops} / {currentPlan.maxShops}
                  </span>
                  <Link to="/branches" className="font-semibold text-primary hover:underline">
                    Manage Shops &rarr;
                  </Link>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(shopPct)}`}
                  style={{ width: `${shopPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <UsersIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>Active Staff Accounts</span>
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-ink tabular-nums">
                    {activeStaff} / {currentPlan.maxStaff}
                  </span>
                  <Link to="/staff" className="font-semibold text-primary hover:underline">
                    Manage Staff &rarr;
                  </Link>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(staffPct)}`}
                  style={{ width: `${staffPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Account Billing Summary & Controls */}
          <div className="lg:col-span-5 rounded-xl border border-divider bg-app/35 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheckIcon className={`h-4.5 w-4.5 shrink-0 mt-0.5 ${currentLifecycle.valueTone}`} />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-ink">{currentLifecycle.summary}</p>
                {subscription.status === 'Trial' && (
                  <p className="text-ink-muted">
                    Trial window ends{' '}
                    <strong className="text-ink">{formatShortDate(subscription.trialEndsAt)}</strong>.
                  </p>
                )}
                {(subscription.status === 'Past Due' || subscription.status === 'Grace Period') && (
                  <p className="text-ink-muted">
                    Grace window ends{' '}
                    <strong className="text-ink">{formatShortDate(subscription.graceEndsAt)}</strong>.
                  </p>
                )}
                {subscription.status === 'Active' && (
                  <p className="text-ink-muted">
                    Billed <strong className="text-ink">{cycleLabel}</strong> · Next charge on{' '}
                    <strong className="text-ink">{subscription.nextBillingDate}</strong>.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-divider/70">
              {subscription.status === 'Active' || subscription.status === 'Trial' ? (
                <>
                  <Link
                    to={`/subscriptions/upgrade/${currentPlan.id}`}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
                  >
                    <span>Switch Cycle / Pay</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                  >
                    <LockIcon className="h-3.5 w-3.5" />
                    <span>Cancel Plan</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to={`/subscriptions/upgrade/${currentPlan.id}`}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                  >
                    <span>Pay &amp; Renew</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleReactivateSubscription}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    <RefreshCwIcon className="h-3.5 w-3.5" />
                    <span>Reactivate</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Demo Lifecycle Simulator */}
        <div className="border-t border-divider bg-app/25 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setShowSimulator((prev) => !prev)}
            aria-expanded={showSimulator}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-ink-muted hover:text-ink transition cursor-pointer"
          >
            <span>Demo: Simulate Billing Status ({subscription.status})</span>
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform ${showSimulator ? 'rotate-180' : ''}`}
            />
          </button>

          {showSimulator && (
            <div className="mt-3 pb-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>
                  Preview how each subscription status affects POS checkout, shops, and staff
                  additions.
                </span>
                <div className="flex items-center gap-3">
                  <Link to="/pos" className="font-semibold text-primary hover:underline">
                    Open POS &rarr;
                  </Link>
                  <Link to="/branches/new" className="font-semibold text-primary hover:underline">
                    Add Shop &rarr;
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {SUBSCRIPTION_LIFECYCLE_STATES.map((item) => {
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
                          ? 'border-primary bg-selected/55 ring-1 ring-primary/20'
                          : 'border-divider bg-surface hover:bg-app/60'
                      }`}
                    >
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${item.badge}`}
                      >
                        {item.status}
                      </span>
                      <p className="mt-1.5 text-[11px] text-ink-muted leading-snug">{item.summary}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Available Plans */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">Available Plans</h2>
          <div
            className="inline-flex rounded-lg border border-divider bg-surface p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Billing cycle"
          >
            {(['monthly', 'annual'] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                aria-pressed={subscription.billingCycle === cycle}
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

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {safePlans.map((plan) => {
            const isCurrent = plan.id === subscription.planId
            const isUpgrade = plan.monthlyPrice > currentPlan.monthlyPrice
            const displayPrice = getEffectiveMonthlyPrice(
              plan.monthlyPrice,
              subscription.billingCycle,
            )
            const annualTotal = getBilledTotal(plan.monthlyPrice, 'annual')
            const annualSavings = getAnnualSavings(plan.monthlyPrice)
            const overCap = activeShops > plan.maxShops || activeStaff > plan.maxStaff
            const features = getDisplayPlanFeatures(plan)

            return (
              <div
                key={plan.id}
                className={`relative rounded-xl border p-4 flex flex-col justify-between gap-4 transition ${
                  isCurrent
                    ? 'border-primary bg-selected/30 ring-1 ring-primary/15'
                    : 'border-divider bg-surface hover:border-primary/40'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-base font-bold text-ink">{plan.name}</h3>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-on-primary">
                        <CheckCircleIcon className="h-3 w-3" />
                        <span>Current</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="font-heading text-2xl font-extrabold text-ink tabular-nums">
                      {currency} {formatMoney(displayPrice)}
                      <span className="text-xs font-normal text-ink-muted"> / mo</span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {subscription.billingCycle === 'annual' ? (
                        <>
                          Billed {currency} {formatMoney(annualTotal)}/yr ·{' '}
                          <span className="font-semibold text-emerald-700">
                            Save {currency} {formatMoney(annualSavings)}
                          </span>
                        </>
                      ) : (
                        <>Billed monthly · Save 15% on annual</>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-md bg-app px-2 py-0.5 text-ink">
                      {plan.maxShops} {plan.maxShops === 1 ? 'shop' : 'shops'}
                    </span>
                    <span className="rounded-md bg-app px-2 py-0.5 text-ink">
                      {plan.maxStaff} staff seats
                    </span>
                  </div>

                  <ul className="space-y-1.5 text-xs text-ink-muted pt-1 border-t border-divider/60">
                    {features.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  {!isCurrent && overCap && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                      Current usage ({activeShops} shops, {activeStaff} staff) exceeds this
                      plan&apos;s quota.
                    </p>
                  )}
                </div>

                {isCurrent ? (
                  <Link
                    to={`/subscriptions/upgrade/${plan.id}`}
                    className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                  >
                    Active Plan · Manage Billing
                  </Link>
                ) : (
                  <Link
                    to={`/subscriptions/upgrade/${plan.id}`}
                    className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                      isUpgrade
                        ? 'bg-primary text-on-primary hover:bg-primary-hover'
                        : 'border border-divider bg-surface text-ink hover:bg-app'
                    }`}
                  >
                    <span>{isUpgrade ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Billing Invoices */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">Billing Invoices</h2>
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {filteredInvoices.length} invoice{filteredInvoices.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Single Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-divider px-4 py-3">
          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search invoice ID, plan, date..."
              value={invoiceSearch}
              onChange={(e) => {
                setInvoiceSearch(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
            />
            {invoiceSearch && (
              <button
                type="button"
                onClick={() => {
                  setInvoiceSearch('')
                  setCurrentPage(1)
                }}
                aria-label="Clear invoice search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter invoices by status"
            value={invoiceStatusFilter}
            onChange={(e) => {
              setInvoiceStatusFilter(e.target.value as InvoiceStatusFilter)
              setCurrentPage(1)
            }}
            className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Past Due">Past Due</option>
            <option value="Void">Void</option>
          </select>

          {hasInvoiceFilters && (
            <button
              type="button"
              onClick={() => {
                setInvoiceSearch('')
                setInvoiceStatusFilter('all')
                setCurrentPage(1)
              }}
              className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
            >
              <XIcon className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-app text-ink-muted">
              <ReceiptIcon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              {allInvoices.length === 0 ? 'No billing invoices yet' : 'No matching invoices'}
            </p>
            <p className="text-xs text-ink-muted">
              {allInvoices.length === 0
                ? 'Invoices generated from plan renewals and upgrades will appear here.'
                : 'Try adjusting your search or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Plan &amp; Billing</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setPreviewInvoice(inv)}
                    className="hover:bg-app/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-xs font-bold text-ink">{inv.id}</td>
                    <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">{inv.date}</td>
                    <td className="py-3 px-3 text-xs sm:text-sm font-medium text-ink">{inv.plan}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoiceStatusPill(
                          inv.status,
                        )}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(inv.amount)}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(inv)}
                          title={`View ${inv.id}`}
                          aria-label={`View ${inv.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadInvoice(inv)}
                          title={`Download ${inv.id}`}
                          aria-label={`Download ${inv.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                        >
                          <DownloadIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintInvoice(inv)}
                          title={`Print ${inv.id}`}
                          aria-label={`Print ${inv.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-violet-200/80 bg-violet-50 text-violet-700 hover:bg-violet-100 transition cursor-pointer"
                        >
                          <PrinterIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredInvoices.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filteredInvoices.length}
            pageSize={pageSize}
            pageSizeOptions={[8, 16, 24]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="invoices"
          />
        )}
      </section>

      {/* Invoice Preview Dialog */}
      {previewInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-preview-title"
          onClick={() => setPreviewInvoice(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <ReceiptIcon className="h-4.5 w-4.5 text-primary" />
                <h2 id="invoice-preview-title" className="font-heading text-sm font-bold text-black">
                  Tax Invoice · {previewInvoice.id}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                aria-label="Close invoice preview"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Billed To
                  </p>
                  <p className="font-semibold text-ink mt-0.5">{businessName}</p>
                </div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoiceStatusPill(
                    previewInvoice.status,
                  )}`}
                >
                  {previewInvoice.status}
                </span>
              </div>

              <div className="rounded-xl border border-divider bg-app/35 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted">Invoice Date</span>
                  <span className="font-semibold text-ink">{previewInvoice.date}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted">Subscription Plan</span>
                  <span className="font-semibold text-ink text-right">{previewInvoice.plan}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/70">
                  <span className="text-xs font-bold text-ink">
                    {previewInvoice.status === 'Paid' ? 'Total Paid' : 'Amount Due'}
                  </span>
                  <span className="font-heading text-base font-extrabold text-primary tabular-nums">
                    {currency} {formatMoney(previewInvoice.amount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => handleDownloadInvoice(previewInvoice)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Download HTML</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintInvoice(previewInvoice)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                <PrinterIcon className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Subscription Confirmation Dialog */}
      {confirmCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cancel-subscription-title"
          onClick={() => setConfirmCancel(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2
                  id="cancel-subscription-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  Cancel Subscription
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                aria-label="Close cancel dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted space-y-2">
              <p>
                Cancel your <strong className="text-ink">{currentPlan.name}</strong> subscription?
                POS checkout, adding new shops, and adding staff will be locked immediately.
              </p>
              <p>Historical reports, invoices, and CSV exports will remain accessible.</p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Keep Plan
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelSubscription}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <LockIcon className="h-3.5 w-3.5" />
                <span>Cancel Subscription</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SubscriptionsPage
