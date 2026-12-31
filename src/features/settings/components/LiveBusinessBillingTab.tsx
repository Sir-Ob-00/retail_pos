import { useCallback, useContext, useEffect, useState } from 'react'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  BuildingIcon,
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
  TagIcon,
  UsersIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { AuthContext } from '../../auth/context/authContextDef'
import {
  listPublicSubscriptionPlans,
  type BillingCycle,
  type InvoiceStatus,
  type LivePlatformInvoice,
  type LivePlatformPlan,
  type SubscriptionStatus,
} from '../../platform/api/platformBillingApi'
import {
  cancelBusinessSubscription,
  changeBusinessSubscriptionPlan,
  downloadBusinessInvoice,
  formatMinorMoney,
  getBusinessEntitlements,
  getBusinessInvoice,
  getBusinessSubscription,
  listBusinessInvoices,
  quoteBusinessPlanChange,
  resumeBusinessSubscription,
  type BusinessChangePaymentMethod,
  type LiveBusinessEntitlements,
  type LiveBusinessSubscription,
  type LivePlanChangeQuote,
} from '../api/businessBillingApi'

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function subscriptionBadgeClass(status: SubscriptionStatus): string {
  switch (status) {
    case 'active':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'trialing':
      return 'bg-sky-50 text-sky-700 border-sky-200'
    case 'grace_period':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'past_due':
    case 'suspended':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'cancelled':
      return 'bg-gray-100 text-gray-700 border-gray-200'
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200'
  }
}

function invoiceBadgeClass(status: InvoiceStatus): string {
  switch (status) {
    case 'paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'pending':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'past_due':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'void':
      return 'bg-gray-100 text-gray-600 border-gray-200'
    default:
      return 'bg-gray-100 text-gray-600 border-gray-200'
  }
}

function labelStatus(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function LiveBusinessBillingTab({ initialPlanId }: { initialPlanId?: string } = {}) {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token || ''
  const businessId = auth?.session?.activeBusiness.businessId || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'danger'
    message: string
  } | null>(null)

  const [subscription, setSubscription] = useState<LiveBusinessSubscription | null>(null)
  const [entitlements, setEntitlements] = useState<LiveBusinessEntitlements | null>(null)
  const [plans, setPlans] = useState<LivePlatformPlan[]>([])

  // Invoices state
  const [invoices, setInvoices] = useState<LivePlatformInvoice[]>([])
  const [invoicesLoading, setInvoicesLoading] = useState(false)
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<InvoiceStatus | ''>('')
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [invoiceNextCursor, setInvoiceNextCursor] = useState<string | null>(null)
  const [invoiceHasMore, setInvoiceHasMore] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  // Invoice detail modal
  const [selectedInvoice, setSelectedInvoice] = useState<LivePlatformInvoice | null>(null)
  const [invoiceDetailLoading, setInvoiceDetailLoading] = useState(false)

  // Change plan modal
  const [changeModalOpen, setChangeModalOpen] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('monthly')
  const [paymentMethod, setPaymentMethod] = useState<BusinessChangePaymentMethod>('mobile_money')
  const [paymentReference, setPaymentReference] = useState('')
  const [quote, setQuote] = useState<LivePlanChangeQuote | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [submittingChange, setSubmittingChange] = useState(false)

  // Cancel modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelPassword, setCancelPassword] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [submittingCancel, setSubmittingCancel] = useState(false)

  // Resume state
  const [resuming, setResuming] = useState(false)

  const loadBillingOverview = useCallback(
    async (signal?: AbortSignal) => {
      if (!token || !businessId || businessId === 'unassigned') return
      setLoading(true)
      setError(null)
      try {
        const [subData, entData, planList] = await Promise.all([
          getBusinessSubscription(token, businessId, signal),
          getBusinessEntitlements(token, businessId, signal),
          listPublicSubscriptionPlans(signal).catch(() => [] as LivePlatformPlan[]),
        ])
        setSubscription(subData)
        setEntitlements(entData)
        setPlans(planList.filter((p) => !p.isTrial && p.status === 'published'))
      } catch (err) {
        if (signal?.aborted) return
        setError(
          extractErrorMessage(
            err,
            'Could not load business subscription details. Only business owners can manage billing.',
          ),
        )
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [token, businessId],
  )

  const loadInvoices = useCallback(
    async (opts?: { append?: boolean; cursor?: string | null; signal?: AbortSignal }) => {
      if (!token || !businessId || businessId === 'unassigned') return
      setInvoicesLoading(true)
      try {
        const page = await listBusinessInvoices(token, businessId, {
          status: invoiceStatusFilter,
          search: invoiceSearch,
          cursor: opts?.cursor ?? null,
          limit: 20,
          signal: opts?.signal,
        })
        setInvoices((prev) => (opts?.append ? [...prev, ...page.invoices] : page.invoices))
        setInvoiceNextCursor(page.nextCursor)
        setInvoiceHasMore(page.hasMore)
      } catch (err) {
        if (opts?.signal?.aborted) return
        setFeedback({
          variant: 'danger',
          message: extractErrorMessage(err, 'Failed to load invoices.'),
        })
      } finally {
        if (!opts?.signal?.aborted) setInvoicesLoading(false)
      }
    },
    [token, businessId, invoiceStatusFilter, invoiceSearch],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadBillingOverview(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadBillingOverview])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadInvoices({ append: false, cursor: null, signal: controller.signal })
    }, 180)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadInvoices])

  // Fetch quote whenever change modal is open & plan/cycle changes
  useEffect(() => {
    if (!changeModalOpen || !selectedPlanId || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setQuoteLoading(true)
      setQuoteError(null)
      try {
        const q = await quoteBusinessPlanChange(
          token,
          businessId,
          { planId: selectedPlanId, billingCycle: selectedCycle },
          controller.signal,
        )
        setQuote(q)
      } catch (err) {
        if (controller.signal.aborted) return
        setQuote(null)
        setQuoteError(extractErrorMessage(err, 'Could not calculate plan change quote.'))
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false)
      }
    })()
    return () => controller.abort()
  }, [changeModalOpen, selectedPlanId, selectedCycle, token, businessId])

  const openChangeModal = () => {
    const defaultPlan =
      plans.find((p) => p.id !== subscription?.plan.id) || plans[0] || null
    setSelectedPlanId(defaultPlan?.id || '')
    setSelectedCycle(subscription?.billingCycle || 'monthly')
    setPaymentMethod('mobile_money')
    setPaymentReference('')
    setQuote(null)
    setQuoteError(null)
    setChangeModalOpen(true)
  }

  // Deep link (/subscriptions/upgrade/:planId): open the change-plan dialog once on that plan.
  // Adjusted during render (guarded by initialPlanHandled) instead of in an effect.
  const [initialPlanHandled, setInitialPlanHandled] = useState(false)
  if (initialPlanId && !initialPlanHandled && !loading && subscription && plans.length > 0) {
    setInitialPlanHandled(true)
    const target = plans.find((p) => p.id === initialPlanId || p.code === initialPlanId)
    if (!target) {
      setFeedback({ variant: 'info', message: 'That plan is not available. Choose another plan below.' })
    } else {
      setSelectedPlanId(target.id)
      setSelectedCycle(subscription.billingCycle || 'monthly')
      setPaymentMethod('mobile_money')
      setPaymentReference('')
      setQuote(null)
      setQuoteError(null)
      setChangeModalOpen(true)
    }
  }

  const handleConfirmPlanChange = async () => {
    if (!selectedPlanId || !token || !businessId) return
    setSubmittingChange(true)
    setQuoteError(null)
    try {
      const updated = await changeBusinessSubscriptionPlan(token, businessId, {
        planId: selectedPlanId,
        billingCycle: selectedCycle,
        paymentMethod,
        paymentReference: paymentReference.trim() || null,
      })
      setSubscription(updated)
      setChangeModalOpen(false)
      setFeedback({
        variant: 'success',
        message: `Subscription switched to ${updated.plan.name} (${selectedCycle}). A pending invoice has been issued.`,
      })
      await Promise.all([loadBillingOverview(), loadInvoices({ append: false, cursor: null })])
    } catch (err) {
      setQuoteError(extractErrorMessage(err, 'Unable to change subscription plan.'))
    } finally {
      setSubmittingChange(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelReason.trim() || !cancelPassword) {
      setCancelError('Please provide both a cancellation reason and your current password.')
      return
    }
    setSubmittingCancel(true)
    setCancelError(null)
    try {
      const updated = await cancelBusinessSubscription(token, businessId, {
        reason: cancelReason,
        currentPassword: cancelPassword,
      })
      setSubscription(updated)
      setCancelModalOpen(false)
      setCancelReason('')
      setCancelPassword('')
      setFeedback({
        variant: 'info',
        message:
          'Subscription cancelled. The workspace is now read-only until you resume or choose a plan.',
      })
      await loadBillingOverview()
    } catch (err) {
      setCancelError(extractErrorMessage(err, 'Could not cancel subscription.'))
    } finally {
      setSubmittingCancel(false)
    }
  }

  const handleResumeSubscription = async () => {
    if (!token || !businessId) return
    setResuming(true)
    setFeedback(null)
    try {
      const updated = await resumeBusinessSubscription(token, businessId)
      setSubscription(updated)
      setFeedback({
        variant: 'success',
        message: 'Subscription resumed. Full workspace access has been restored.',
      })
      await loadBillingOverview()
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Could not resume subscription.'),
      })
    } finally {
      setResuming(false)
    }
  }

  const handleInspectInvoice = async (invoiceId: string) => {
    if (!token || !businessId) return
    setInvoiceDetailLoading(true)
    try {
      const detail = await getBusinessInvoice(token, businessId, invoiceId)
      setSelectedInvoice(detail)
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Could not load invoice details.'),
      })
    } finally {
      setInvoiceDetailLoading(false)
    }
  }

  const handleDownloadInvoice = async (
    invoice: LivePlatformInvoice,
    format: 'pdf' | 'html',
  ) => {
    if (!token || !businessId) return
    setDownloadingId(`${invoice.id}:${format}`)
    try {
      await downloadBusinessInvoice(token, businessId, invoice.id, format, invoice.number)
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, `Failed to download ${format.toUpperCase()} invoice.`),
      })
    } finally {
      setDownloadingId(null)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-8 text-center text-sm text-ink-muted">
        Loading business subscription, entitlements, and invoices…
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="danger" className="text-sm">
        {error}
      </Alert>
    )
  }

  if (!subscription) {
    return (
      <Alert variant="info" className="text-sm">
        No active subscription record found for this business.
      </Alert>
    )
  }

  const usageRows = entitlements
    ? [
        {
          label: 'Branches',
          used: entitlements.usage.branches,
          limit: entitlements.limits.branches,
          pct: entitlements.capacityPercent.branches,
          Icon: StoreIcon,
        },
        {
          label: 'Staff (Non-owners)',
          used: entitlements.usage.staff,
          limit: entitlements.limits.staff,
          pct: entitlements.capacityPercent.staff,
          Icon: UsersIcon,
        },
        {
          label: 'Active Tills',
          used: entitlements.usage.tills,
          limit: entitlements.limits.tills,
          pct: entitlements.capacityPercent.tills,
          Icon: ReceiptIcon,
        },
      ]
    : []

  return (
    <div className="space-y-5">
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {/* Alerts for overdue or read-only */}
      {(subscription.access.readOnly || subscription.overdueInvoices > 0) && (
        <Alert variant="warning" className="text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {subscription.access.readOnly
                ? 'This workspace is currently in read-only mode. Choose or resume a plan to restore selling and edits.'
                : `You have ${subscription.overdueInvoices} overdue invoice${subscription.overdueInvoices === 1 ? '' : 's'} totaling ${formatMinorMoney(subscription.outstandingMinor, subscription.plan.currency)}.`}
            </span>
          </div>
        </Alert>
      )}

      {/* Top Grid: Subscription Overview + Entitlements */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Subscription Summary Card */}
        <div className="lg:col-span-2 rounded-xl border border-divider bg-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <TagIcon className="h-4.5 w-4.5 text-primary" />
                <h2 className="font-heading text-base font-bold text-ink">
                  {subscription.plan.name} Plan
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${subscriptionBadgeClass(subscription.status)}`}
                >
                  {labelStatus(subscription.status)}
                </span>
                {subscription.billingCycle && (
                  <span className="inline-flex items-center rounded-full border border-divider bg-app px-2.5 py-0.5 text-xs font-medium text-ink-muted capitalize">
                    {subscription.billingCycle}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted mt-1">
                {subscription.plan.description || `Plan code: ${subscription.plan.code}`}
              </p>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div className="text-lg font-bold text-ink">
                {formatMinorMoney(subscription.plan.monthlyPriceMinor, subscription.plan.currency)}
                <span className="text-xs font-normal text-ink-muted"> / mo</span>
              </div>
              {subscription.outstandingMinor > 0 && (
                <div className="text-xs font-semibold text-rose-700 mt-0.5">
                  Outstanding:{' '}
                  {formatMinorMoney(subscription.outstandingMinor, subscription.plan.currency)}
                </div>
              )}
            </div>
          </div>

          {/* Dates & Access Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-divider/70">
            <div>
              <div className="text-[11px] font-medium text-ink-muted">Started</div>
              <div className="text-xs font-semibold text-ink mt-0.5">
                {formatDate(subscription.startedAt)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-ink-muted">
                {subscription.status === 'trialing' ? 'Trial Ends' : 'Period Ends'}
              </div>
              <div className="text-xs font-semibold text-ink mt-0.5">
                {formatDate(
                  subscription.status === 'trialing'
                    ? subscription.trialEndsAt
                    : subscription.currentPeriodEndsAt,
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-ink-muted">Next Billing</div>
              <div className="text-xs font-semibold text-ink mt-0.5">
                {formatDate(subscription.nextBillingAt)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-ink-muted">
                {subscription.graceEndsAt ? 'Grace Ends' : 'Cancelled'}
              </div>
              <div className="text-xs font-semibold text-ink mt-0.5">
                {subscription.graceEndsAt
                  ? formatDate(subscription.graceEndsAt)
                  : formatDate(subscription.cancelledAt)}
              </div>
            </div>
          </div>

          {/* Access Capabilities */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                subscription.access.canSell
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <CheckCircleIcon className="h-3.5 w-3.5" />
              POS Selling: {subscription.access.canSell ? 'Enabled' : 'Blocked'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                subscription.access.canGrow
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <ShieldCheckIcon className="h-3.5 w-3.5" />
              Add Branches/Staff: {subscription.access.canGrow ? 'Allowed' : 'Restricted'}
            </span>
            {subscription.heldByPlatform && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 font-semibold text-rose-700">
                <AlertTriangleIcon className="h-3.5 w-3.5" />
                Held by Platform
              </span>
            )}
          </div>

          {subscription.cancelReason && (
            <p className="text-xs text-ink-muted rounded-lg bg-app/70 px-3 py-2 border border-divider/60">
              <strong className="text-ink">Cancellation reason:</strong> {subscription.cancelReason}
            </p>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-divider/70">
            <button
              type="button"
              onClick={openChangeModal}
              disabled={subscription.heldByPlatform || plans.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
            >
              <TagIcon className="h-3.5 w-3.5" />
              <span>Change Plan</span>
            </button>

            {subscription.status === 'cancelled' && !subscription.heldByPlatform && (
              <button
                type="button"
                onClick={handleResumeSubscription}
                disabled={resuming}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition cursor-pointer"
              >
                <RefreshCwIcon className="h-3.5 w-3.5" />
                <span>{resuming ? 'Resuming…' : 'Resume Subscription'}</span>
              </button>
            )}

            {subscription.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => {
                  setCancelError(null)
                  setCancelReason('')
                  setCancelPassword('')
                  setCancelModalOpen(true)
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
              >
                <AlertTriangleIcon className="h-3.5 w-3.5" />
                <span>Cancel Subscription</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void loadBillingOverview()
                void loadInvoices({ append: false, cursor: null })
              }}
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink hover:bg-app transition cursor-pointer"
            >
              <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Plan Limits & Entitlements Card */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-sm font-bold text-ink">Limits & Usage</h3>
            <span className="text-[11px] font-medium text-ink-muted">
              {entitlements?.plan.name || subscription.plan.name}
            </span>
          </div>

          <div className="space-y-3.5">
            {usageRows.map(({ label, used, limit, pct, Icon }) => {
              const clamped = Math.min(100, Math.max(0, pct))
              const barColor =
                pct >= 100
                  ? 'bg-rose-600'
                  : pct >= 80
                    ? 'bg-amber-500'
                    : 'bg-primary'
              return (
                <div key={label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <Icon className="h-3.5 w-3.5 text-ink-muted" />
                      {label}
                    </span>
                    <span className="font-semibold text-ink">
                      {used} / {limit}{' '}
                      <span className="text-ink-muted font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${clamped}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {subscription.plan.features.length > 0 && (
            <div className="pt-3 border-t border-divider/70">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-1.5">
                Included Features
              </div>
              <ul className="space-y-1 text-xs text-ink-muted">
                {subscription.plan.features.slice(0, 6).map((feat) => (
                  <li key={feat} className="flex items-center gap-1.5">
                    <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Invoices Table */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-divider">
          <div>
            <h3 className="font-heading text-sm font-bold text-ink">Subscription Invoices</h3>
            <p className="text-xs text-ink-muted">
              View billing history, inspect line items, and download PDF or printable invoices
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Search invoice #…"
                className="h-9 w-44 rounded-lg border border-divider bg-app/50 pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={invoiceStatusFilter}
              onChange={(e) => setInvoiceStatusFilter(e.target.value as InvoiceStatus | '')}
              aria-label="Filter invoices by status"
              className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="past_due">Past Due</option>
              <option value="paid">Paid</option>
              <option value="void">Void</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-divider bg-app/50 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/70">
              {invoices.length === 0 && !invoicesLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-app/40 transition">
                    <td className="px-4 py-3 font-semibold text-ink whitespace-nowrap">
                      {inv.number}
                      <div className="text-[11px] font-normal text-ink-muted">
                        {formatDate(inv.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink">
                      <div className="font-medium">{inv.description}</div>
                      {inv.plan && (
                        <div className="text-[11px] text-ink-muted">
                          {inv.plan.name}
                          {inv.billingCycle ? ` · ${inv.billingCycle}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${invoiceBadgeClass(inv.status)}`}
                      >
                        {labelStatus(inv.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-ink">
                        {formatMinorMoney(inv.amountMinor, inv.currency)}
                      </div>
                      {inv.outstandingMinor > 0 && inv.status !== 'void' && (
                        <div className="text-[11px] text-rose-700">
                          Due: {formatMinorMoney(inv.outstandingMinor, inv.currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-muted whitespace-nowrap">
                      {formatDate(inv.dueAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleInspectInvoice(inv.id)}
                          disabled={invoiceDetailLoading}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-divider bg-surface px-2 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer"
                        >
                          <EyeIcon className="h-3 w-3" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadInvoice(inv, 'pdf')}
                          disabled={downloadingId === `${inv.id}:pdf`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-divider bg-surface px-2 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer"
                        >
                          <DownloadIcon className="h-3 w-3" />
                          {downloadingId === `${inv.id}:pdf` ? '…' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadInvoice(inv, 'html')}
                          disabled={downloadingId === `${inv.id}:html`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-divider bg-surface px-2 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer"
                        >
                          <PrinterIcon className="h-3 w-3" />
                          HTML
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(invoicesLoading || invoiceHasMore) && (
          <div className="flex items-center justify-center border-t border-divider px-4 py-3">
            {invoicesLoading ? (
              <span className="text-xs text-ink-muted">Loading invoices…</span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void loadInvoices({ append: true, cursor: invoiceNextCursor })
                }
                className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Load More Invoices
              </button>
            )}
          </div>
        )}
      </div>

      {/* Change Plan Modal */}
      {changeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-plan-title"
          onClick={() => setChangeModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-divider bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-3.5">
              <div className="flex items-center gap-2">
                <TagIcon className="h-4.5 w-4.5 text-primary" />
                <h2 id="change-plan-title" className="font-heading text-sm font-bold text-ink">
                  Change Subscription Plan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setChangeModalOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
                aria-label="Close change plan modal"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Billing Cycle Toggle */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-ink">Billing Cycle</span>
                <div className="inline-flex rounded-lg border border-divider bg-app p-0.5 text-xs">
                  {(['monthly', 'annual'] as BillingCycle[]).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => setSelectedCycle(cycle)}
                      className={`rounded-md px-3 py-1.5 font-semibold capitalize transition cursor-pointer ${
                        selectedCycle === cycle
                          ? 'bg-primary text-white shadow-2xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {cycle === 'annual' ? 'Annual (Save 15%)' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Plan Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {plans.map((plan) => {
                  const active = selectedPlanId === plan.id
                  const isCurrent = subscription.plan.id === plan.id
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                        active
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-divider bg-surface hover:bg-app/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-heading text-sm font-bold text-ink">
                          {plan.name}
                        </span>
                        {isCurrent && (
                          <span className="rounded-full bg-app px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-primary mt-1">
                        {formatMinorMoney(plan.monthlyPriceMinor, plan.currency)}
                        <span className="text-xs font-normal text-ink-muted"> / mo</span>
                      </div>
                      <div className="text-[11px] text-ink-muted mt-1.5">
                        {plan.limits.branches} branches · {plan.limits.staff} staff ·{' '}
                        {plan.limits.tills} tills
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Live Quote Preview */}
              {quoteError && (
                <Alert variant="danger" className="text-xs">
                  {quoteError}
                </Alert>
              )}

              {quoteLoading && (
                <div className="rounded-lg border border-divider bg-app/40 p-3 text-xs text-ink-muted">
                  Calculating quote…
                </div>
              )}

              {quote && !quoteLoading && (
                <div className="rounded-xl border border-divider bg-app/40 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">
                      Quote: {quote.plan.name} ({quote.billingCycle})
                    </span>
                    <span className="font-bold text-ink text-sm">
                      {formatMinorMoney(quote.billedMinor, quote.currency)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-ink-muted">
                    <span>
                      Monthly equivalent:{' '}
                      <strong className="text-ink">
                        {formatMinorMoney(quote.monthlyEquivalentMinor, quote.currency)}
                      </strong>
                    </span>
                    <span>
                      Renews: <strong className="text-ink">{formatDate(quote.nextRenewalAt)}</strong>
                    </span>
                  </div>
                  {quote.annualSavingsMinor > 0 && (
                    <div className="text-emerald-700 font-semibold">
                      Annual savings:{' '}
                      {formatMinorMoney(quote.annualSavingsMinor, quote.currency)}
                    </div>
                  )}
                  {quote.unchanged && (
                    <Alert variant="info" className="text-xs">
                      You are already on this plan and billing cycle.
                    </Alert>
                  )}
                  {quote.blockers.length > 0 && (
                    <Alert variant="danger" className="text-xs">
                      <div className="font-semibold mb-1">
                        Downgrade blocked by current usage:
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {quote.blockers.map((b) => (
                          <li key={b.limit}>
                            {labelStatus(b.limit)}: using {b.used}, plan allows max {b.max}
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  )}
                </div>
              )}

              {/* Payment Method & Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as BusinessChangePaymentMethod)
                    }
                    className="h-9 w-full rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="mobile_money">Mobile Money</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Payment Reference (optional)
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. MP261214.0912"
                    maxLength={120}
                    className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setChangeModalOpen(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPlanChange()}
                disabled={
                  submittingChange ||
                  quoteLoading ||
                  !quote ||
                  !quote.canChange ||
                  quote.unchanged
                }
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
              >
                {submittingChange ? 'Switching Plan…' : 'Confirm Plan Change'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Subscription Modal */}
      {cancelModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-sub-title"
          onClick={() => setCancelModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-3.5 bg-rose-50/70">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2 id="cancel-sub-title" className="font-heading text-sm font-bold text-rose-900">
                  Cancel Subscription
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
                aria-label="Close cancel modal"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <p className="text-ink-muted">
                Cancelling puts the workspace into <strong className="text-ink">read-only</strong>{' '}
                mode immediately. History, reports, exports, and invoices remain readable, and you
                can resume anytime while your current period is active.
              </p>

              {cancelError && <Alert variant="danger">{cancelError}</Alert>}

              <div>
                <label className="block font-semibold text-ink mb-1">Reason for cancelling *</label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Tell us why you are cancelling…"
                  className="w-full rounded-lg border border-divider bg-surface p-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">
                  Confirm your password *
                </label>
                <input
                  type="password"
                  value={cancelPassword}
                  onChange={(e) => setCancelPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Keep Subscription
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCancel()}
                disabled={submittingCancel}
                className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
              >
                {submittingCancel ? 'Cancelling…' : 'Cancel Subscription'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-detail-title"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-divider bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-3.5">
              <div className="flex items-center gap-2">
                <BuildingIcon className="h-4 w-4 text-primary" />
                <h2 id="invoice-detail-title" className="font-heading text-sm font-bold text-ink">
                  Invoice {selectedInvoice.number}
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${invoiceBadgeClass(selectedInvoice.status)}`}
                >
                  {labelStatus(selectedInvoice.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="text-ink-muted hover:text-ink cursor-pointer"
                aria-label="Close invoice detail"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-ink-muted">Issued</div>
                  <div className="font-semibold text-ink">{formatDate(selectedInvoice.createdAt)}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Due Date</div>
                  <div className="font-semibold text-ink">{formatDate(selectedInvoice.dueAt)}</div>
                </div>
                {selectedInvoice.periodStart && (
                  <div>
                    <div className="text-ink-muted">Billing Period</div>
                    <div className="font-semibold text-ink">
                      {formatDate(selectedInvoice.periodStart)} – {formatDate(selectedInvoice.periodEnd)}
                    </div>
                  </div>
                )}
                {selectedInvoice.paymentReference && (
                  <div>
                    <div className="text-ink-muted">Payment Reference</div>
                    <div className="font-semibold text-ink">{selectedInvoice.paymentReference}</div>
                  </div>
                )}
              </div>

              {/* Lines */}
              <div className="rounded-lg border border-divider overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-divider bg-app/50 text-[11px] font-semibold text-ink-muted">
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {selectedInvoice.lines.map((line, idx) => (
                      <tr key={`${line.description}-${idx}`}>
                        <td className="px-3 py-2 text-ink">{line.description}</td>
                        <td className="px-3 py-2 text-right text-ink-muted">{line.quantity}</td>
                        <td className="px-3 py-2 text-right font-semibold text-ink">
                          {formatMinorMoney(line.amountMinor, selectedInvoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex flex-col items-end gap-1 text-xs">
                <div>
                  Total:{' '}
                  <strong className="text-ink">
                    {formatMinorMoney(selectedInvoice.amountMinor, selectedInvoice.currency)}
                  </strong>
                </div>
                <div>
                  Paid:{' '}
                  <strong className="text-emerald-700">
                    {formatMinorMoney(selectedInvoice.paidMinor, selectedInvoice.currency)}
                  </strong>
                </div>
                <div>
                  Outstanding:{' '}
                  <strong className="text-rose-700">
                    {formatMinorMoney(selectedInvoice.outstandingMinor, selectedInvoice.currency)}
                  </strong>
                </div>
              </div>

              {/* Recorded Payments */}
              {(selectedInvoice.payments ?? []).length > 0 && (
                <div className="pt-2 border-t border-divider/70 space-y-1.5">
                  <div className="font-semibold text-ink">Recorded Payments</div>
                  {(selectedInvoice.payments ?? []).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-divider/70 bg-app/40 px-3 py-2"
                    >
                      <span>
                        {labelStatus(p.method)} · {p.externalReference}
                      </span>
                      <span className="font-semibold text-emerald-700">
                        {formatMinorMoney(p.amountMinor, p.currency)} ({formatDate(p.receivedAt)})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => void handleDownloadInvoice(selectedInvoice, 'html')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                <PrinterIcon className="h-3.5 w-3.5" />
                Printable HTML
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadInvoice(selectedInvoice, 'pdf')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
