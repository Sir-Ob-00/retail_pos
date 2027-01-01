import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import {
  cancelApprovalRequest,
  generateApprovalIdempotencyKey,
  getApprovalRequest,
  getStockAdjustment,
  listApprovalRequests,
  listStockAdjustments,
  LIVE_ADJUSTMENT_REASON_CODES,
  reviewApprovalRequest,
  type LiveAdjustmentReasonCode,
  type LiveApprovalKind,
  type LiveApprovalRequest,
  type LiveApprovalStatus,
  type LiveStockAdjustment,
} from '../api/approvalsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, EyeIcon, PlusIcon, XIcon } from '../../../shared/ui/icons'

type ApprovalsTab = 'requests' | 'adjustments'

function parseTab(raw: string | null): ApprovalsTab {
  return raw === 'adjustments' ? 'adjustments' : 'requests'
}

function approvalStatusTone(status: LiveApprovalStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'used':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'rejected':
    case 'cancelled':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    case 'expired':
      return 'bg-app text-ink-muted border border-divider'
    default:
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  }
}

function formatKind(kind: LiveApprovalKind): string {
  switch (kind) {
    case 'stock_adjustment':
      return 'Stock Adjustment'
    case 'discount':
      return 'Discount'
    case 'basket_void':
      return 'Basket Void'
    case 'refund':
      return 'Refund'
  }
}

function formatReasonCode(code: string | undefined): string {
  if (!code) return '—'
  return code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function renderTargetSummary(req: LiveApprovalRequest, currency: string, exponent: number): string {
  const t = req.target || {}
  if (req.kind === 'stock_adjustment') {
    const name = typeof t.productName === 'string' ? t.productName : 'Product'
    const qty = typeof t.quantity === 'number' ? (t.quantity > 0 ? `+${t.quantity}` : `${t.quantity}`) : ''
    const unit = typeof t.unitName === 'string' ? ` ${t.unitName}` : ''
    return `${name} (${qty}${unit})`
  }
  if (req.kind === 'discount' || req.kind === 'basket_void') {
    const till = typeof t.tillName === 'string' ? t.tillName : 'Basket'
    const total =
      typeof t.totalMinor === 'number' ? formatMinorMoney(t.totalMinor, currency, exponent) : ''
    return total ? `${till} · ${total}` : till
  }
  if (req.kind === 'refund') {
    const rcpt = typeof t.receiptNumber === 'string' ? t.receiptNumber : 'Sale'
    const amt =
      typeof t.amountMinor === 'number' ? formatMinorMoney(t.amountMinor, currency, exponent) : ''
    return amt ? `${rcpt} · ${amt}` : rcpt
  }
  return '—'
}

export function LiveApprovalsView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const [searchParams, setSearchParams] = useSearchParams()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currentUserId = session?.user.id || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []

  const canReview =
    !restricted &&
    (capabilities.includes('approvals.review') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'platform_operator')

  const canReadAdjustments =
    capabilities.includes('inventory.read') ||
    role === 'business_owner' ||
    role === 'branch_manager' ||
    role === 'sales_person' ||
    role === 'stockkeeper' ||
    role === 'platform_operator'

  const canRequestStockAdjustment =
    !restricted &&
    (role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'stockkeeper' ||
      role === 'platform_operator')

  const activeTab = parseTab(searchParams.get('tab'))
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Shared branch filter
  const [branchId, setBranchId] = useState('')

  // Requests tab state
  const [kindFilter, setKindFilter] = useState<'' | LiveApprovalKind>('')
  const [statusFilter, setStatusFilter] = useState<'' | LiveApprovalStatus>('')
  const [reqDateFrom, setReqDateFrom] = useState('')
  const [reqDateTo, setReqDateTo] = useState('')
  const [requests, setRequests] = useState<LiveApprovalRequest[]>([])
  const [reqCursor, setReqCursor] = useState<string | null>(null)
  const [reqHasMore, setReqHasMore] = useState(false)
  const [reqLoading, setReqLoading] = useState(true)
  const [reqLoadingMore, setReqLoadingMore] = useState(false)
  const [reqError, setReqError] = useState<string | null>(null)

  // Selected request detail & review/cancel modal
  const [activeRequest, setActiveRequest] = useState<LiveApprovalRequest | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [reviewNote, setReviewNote] = useState('')
  const [reviewIdemKey, setReviewIdemKey] = useState(() => generateApprovalIdempotencyKey())
  const [reviewBusy, setReviewBusy] = useState<'approve' | 'reject' | 'cancel' | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [showCancelForm, setShowCancelForm] = useState(false)

  // Adjustments tab state
  const [adjReasonFilter, setAdjReasonFilter] = useState<'' | LiveAdjustmentReasonCode>('')
  const [adjDateFrom, setAdjDateFrom] = useState('')
  const [adjDateTo, setAdjDateTo] = useState('')
  const [adjustments, setAdjustments] = useState<LiveStockAdjustment[]>([])
  const [adjCursor, setAdjCursor] = useState<string | null>(null)
  const [adjHasMore, setAdjHasMore] = useState(false)
  const [adjLoading, setAdjLoading] = useState(false)
  const [adjLoadingMore, setAdjLoadingMore] = useState(false)
  const [adjError, setAdjError] = useState<string | null>(null)
  const [inspectedAdjustment, setInspectedAdjustment] = useState<LiveStockAdjustment | null>(null)

  // Fetch approval requests
  useEffect(() => {
    if (activeTab !== 'requests' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listApprovalRequests(token, businessId, {
          branchId: branchId || undefined,
          kind: kindFilter || undefined,
          status: statusFilter || undefined,
          dateFrom: reqDateFrom || undefined,
          dateTo: reqDateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setRequests(res.requests)
        setReqCursor(res.nextCursor)
        setReqHasMore(res.hasMore)
        setReqError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setReqError(extractErrorMessage(err, 'Unable to load approval requests.'))
        }
      } finally {
        if (!controller.signal.aborted) setReqLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    kindFilter,
    statusFilter,
    reqDateFrom,
    reqDateTo,
    refreshTick,
  ])

  // Fetch stock adjustments
  useEffect(() => {
    if (activeTab !== 'adjustments' || !canReadAdjustments || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listStockAdjustments(token, businessId, {
          branchId: branchId || undefined,
          reasonCode: adjReasonFilter || undefined,
          dateFrom: adjDateFrom || undefined,
          dateTo: adjDateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setAdjustments(res.adjustments)
        setAdjCursor(res.nextCursor)
        setAdjHasMore(res.hasMore)
        setAdjError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setAdjError(extractErrorMessage(err, 'Unable to load stock adjustments.'))
        }
      } finally {
        if (!controller.signal.aborted) setAdjLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    canReadAdjustments,
    token,
    businessId,
    branchId,
    adjReasonFilter,
    adjDateFrom,
    adjDateTo,
    refreshTick,
  ])

  const switchTab = (tab: ApprovalsTab) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
    if (tab === 'requests') setReqLoading(true)
    else setAdjLoading(true)
  }

  const handleRefresh = () => {
    if (activeTab === 'requests') setReqLoading(true)
    else setAdjLoading(true)
    setRefreshTick((n) => n + 1)
  }

  const openRequestDetail = async (requestId: string) => {
    setDetailLoading(true)
    setDetailError(null)
    setReviewNote('')
    setCancelReason('')
    setShowCancelForm(false)
    setReviewIdemKey(generateApprovalIdempotencyKey())
    try {
      const detail = await getApprovalRequest(token, businessId, requestId)
      setActiveRequest(detail)
    } catch (err) {
      setReqError(extractErrorMessage(err, 'Unable to load approval request details.'))
    } finally {
      setDetailLoading(false)
    }
  }

  const openAdjustmentDetail = async (adjustmentId: string) => {
    setAdjError(null)
    try {
      const detail = await getStockAdjustment(token, businessId, adjustmentId)
      setInspectedAdjustment(detail)
    } catch (err) {
      setAdjError(extractErrorMessage(err, 'Unable to load adjustment details.'))
    }
  }

  const handleReview = async (decision: 'approve' | 'reject') => {
    if (!activeRequest || !reviewNote.trim() || reviewBusy) return
    setDetailError(null)
    setReviewBusy(decision)
    try {
      const updated = await reviewApprovalRequest(
        token,
        businessId,
        activeRequest.id,
        decision,
        reviewNote.trim(),
        reviewIdemKey,
      )
      setActiveRequest(updated)
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      setReviewNote('')
      setNotice(
        decision === 'approve'
          ? updated.adjustment
            ? `Approved and posted stock adjustment ${updated.adjustment.number}.`
            : `Approval request granted (${updated.status}).`
          : 'Approval request rejected.',
      )
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setReviewIdemKey(generateApprovalIdempotencyKey())
        setDetailError('Idempotency conflict. Please submit your decision again.')
      } else {
        setDetailError(extractErrorMessage(err, 'Unable to submit review decision.'))
      }
    } finally {
      setReviewBusy(null)
    }
  }

  const handleCancelRequest = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeRequest || !cancelReason.trim() || reviewBusy) return
    setDetailError(null)
    setReviewBusy('cancel')
    try {
      const cancelled = await cancelApprovalRequest(
        token,
        businessId,
        activeRequest.id,
        cancelReason.trim(),
      )
      setActiveRequest(cancelled)
      setRequests((prev) => prev.map((r) => (r.id === cancelled.id ? cancelled : r)))
      setShowCancelForm(false)
      setCancelReason('')
      setNotice('Approval request withdrawn.')
    } catch (err) {
      setDetailError(extractErrorMessage(err, 'Unable to withdraw request.'))
    } finally {
      setReviewBusy(null)
    }
  }

  const handleLoadMoreRequests = async () => {
    if (!reqHasMore || !reqCursor || reqLoadingMore) return
    setReqLoadingMore(true)
    try {
      const res = await listApprovalRequests(token, businessId, {
        branchId: branchId || undefined,
        kind: kindFilter || undefined,
        status: statusFilter || undefined,
        dateFrom: reqDateFrom || undefined,
        dateTo: reqDateTo || undefined,
        cursor: reqCursor,
        limit: 25,
      })
      setRequests((prev) => [...prev, ...res.requests])
      setReqCursor(res.nextCursor)
      setReqHasMore(res.hasMore)
    } catch (err) {
      setReqError(extractErrorMessage(err, 'Unable to load more requests.'))
    } finally {
      setReqLoadingMore(false)
    }
  }

  const handleLoadMoreAdjustments = async () => {
    if (!adjHasMore || !adjCursor || adjLoadingMore) return
    setAdjLoadingMore(true)
    try {
      const res = await listStockAdjustments(token, businessId, {
        branchId: branchId || undefined,
        reasonCode: adjReasonFilter || undefined,
        dateFrom: adjDateFrom || undefined,
        dateTo: adjDateTo || undefined,
        cursor: adjCursor,
        limit: 25,
      })
      setAdjustments((prev) => [...prev, ...res.adjustments])
      setAdjCursor(res.nextCursor)
      setAdjHasMore(res.hasMore)
    } catch (err) {
      setAdjError(extractErrorMessage(err, 'Unable to load more adjustments.'))
    } finally {
      setAdjLoadingMore(false)
    }
  }

  const isOwnRequest = Boolean(
    activeRequest?.requestedBy?.userId && activeRequest.requestedBy.userId === currentUserId,
  )
  const canWithdrawActive =
    !restricted &&
    Boolean(activeRequest) &&
    (activeRequest?.status === 'pending' || activeRequest?.status === 'approved') &&
    (isOwnRequest || canReview)

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">
            Approvals & Stock Adjustments
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Review dual-control requests (stock adjustments, discounts, basket voids, refunds) and inspect posted adjustments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          {canRequestStockAdjustment && (
            <Link
              to="/inventory/adjust"
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Request Stock Adjustment</span>
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Approving, rejecting, or creating requests is disabled.
        </Alert>
      )}

      {/* Tabs + Branch Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchTab('requests')}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'bg-surface text-ink-muted hover:text-ink border border-divider'
            }`}
          >
            Approval Requests
          </button>
          {canReadAdjustments && (
            <button
              type="button"
              onClick={() => switchTab('adjustments')}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer ${
                activeTab === 'adjustments'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'bg-surface text-ink-muted hover:text-ink border border-divider'
              }`}
            >
              Posted Adjustments
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="apprv-branch" className="text-xs font-medium text-ink-muted">
            Branch
          </label>
          <select
            id="apprv-branch"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value)
              if (activeTab === 'requests') setReqLoading(true)
              else setAdjLoading(true)
            }}
            className="h-9 rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          >
            <option value="">All permitted branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── TAB 1: APPROVAL REQUESTS ──────────────────────────────────────── */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
            <select
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value as '' | LiveApprovalKind)
                setReqLoading(true)
              }}
              aria-label="Filter by kind"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All request kinds</option>
              <option value="stock_adjustment">Stock Adjustment</option>
              <option value="discount">Discount</option>
              <option value="basket_void">Basket Void</option>
              <option value="refund">Refund</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as '' | LiveApprovalStatus)
                setReqLoading(true)
              }}
              aria-label="Filter by status"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved (unused)</option>
              <option value="used">Used / Posted</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </select>

            <input
              type="date"
              value={reqDateFrom}
              onChange={(e) => {
                setReqDateFrom(e.target.value)
                setReqLoading(true)
              }}
              aria-label="Date from"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />

            <input
              type="date"
              value={reqDateTo}
              onChange={(e) => {
                setReqDateTo(e.target.value)
                setReqLoading(true)
              }}
              aria-label="Date to"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>

          {reqError && <Alert variant="danger">{reqError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Kind & Target</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Requested By</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {reqLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                        Loading approval requests...
                      </td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                        No approval requests match your filters.
                      </td>
                    </tr>
                  ) : (
                    requests.map((req) => (
                      <tr key={req.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{formatKind(req.kind)}</div>
                          <div className="text-xs text-ink-muted">
                            {renderTargetSummary(req, currency, currencyExponent)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink">{req.branch.name}</td>
                        <td className="px-4 py-3 max-w-xs truncate text-ink-muted">
                          {req.reason}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted">
                          <div className="font-medium text-ink">
                            {req.requestedBy?.name || '—'}
                          </div>
                          <div>{formatDateTime(req.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${approvalStatusTone(req.status)}`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={detailLoading}
                            onClick={() => void openRequestDetail(req.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>{req.status === 'pending' && canReview ? 'Review' : 'Inspect'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {reqHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={reqLoadingMore}
                  onClick={handleLoadMoreRequests}
                  className="inline-flex items-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {reqLoadingMore ? 'Loading more...' : 'Load more requests'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: POSTED STOCK ADJUSTMENTS ───────────────────────────────── */}
      {activeTab === 'adjustments' && canReadAdjustments && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 bg-surface border border-divider rounded-xl p-3.5">
            <select
              value={adjReasonFilter}
              onChange={(e) => {
                setAdjReasonFilter(e.target.value as '' | LiveAdjustmentReasonCode)
                setAdjLoading(true)
              }}
              aria-label="Filter by reason code"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">All reason codes</option>
              {LIVE_ADJUSTMENT_REASON_CODES.map((rc) => (
                <option key={rc.value} value={rc.value}>
                  {rc.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={adjDateFrom}
              onChange={(e) => {
                setAdjDateFrom(e.target.value)
                setAdjLoading(true)
              }}
              aria-label="Posted date from"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />

            <input
              type="date"
              value={adjDateTo}
              onChange={(e) => {
                setAdjDateTo(e.target.value)
                setAdjLoading(true)
              }}
              aria-label="Posted date to"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>

          {adjError && <Alert variant="danger">{adjError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Number</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">After</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Posted</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {adjLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        Loading posted adjustments...
                      </td>
                    </tr>
                  ) : adjustments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        No posted stock adjustments match your filters.
                      </td>
                    </tr>
                  ) : (
                    adjustments.map((adj) => (
                      <tr key={adj.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3 font-semibold text-ink">{adj.number}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{adj.product.name}</div>
                          <div className="text-xs text-ink-muted">{adj.product.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-ink">{adj.branch.name}</td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            adj.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {adj.quantity > 0 ? `+${adj.quantity}` : adj.quantity}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">
                          {adj.balanceAfter}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium text-ink">
                            {formatReasonCode(adj.reasonCode)}
                          </div>
                          <div className="text-ink-muted max-w-xs truncate">{adj.reason}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                          {formatDateTime(adj.postedAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openAdjustmentDetail(adj.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {adjHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={adjLoadingMore}
                  onClick={handleLoadMoreAdjustments}
                  className="inline-flex items-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {adjLoadingMore ? 'Loading more...' : 'Load more adjustments'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── REQUEST DETAIL / REVIEW MODAL ─────────────────────────────────── */}
      {activeRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Approval request details"
        >
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-2 border-b border-divider px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-ink">
                    {formatKind(activeRequest.kind)}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${approvalStatusTone(activeRequest.status)}`}
                  >
                    {activeRequest.status}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  {activeRequest.branch.name} · Requested by{' '}
                  {activeRequest.requestedBy?.name || '—'} on{' '}
                  {formatDateTime(activeRequest.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRequest(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-sm">
              {detailError && <Alert variant="danger">{detailError}</Alert>}

              {activeRequest.stale && activeRequest.status === 'pending' && (
                <Alert variant="warning">
                  This request is <strong>stale</strong> — the underlying stock balance, basket, or sale changed since it was submitted, so it can no longer be approved.
                </Alert>
              )}

              <div className="rounded-lg border border-divider bg-app/50 p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-ink">Request Summary</div>
                <div>
                  <span className="text-ink-muted">Target: </span>
                  <span className="font-medium text-ink">
                    {renderTargetSummary(activeRequest, currency, currencyExponent)}
                  </span>
                </div>
                {typeof activeRequest.currentOnHand === 'number' && (
                  <div>
                    <span className="text-ink-muted">Current On Hand: </span>
                    <span className="font-semibold tabular-nums text-ink">
                      {activeRequest.currentOnHand}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-ink-muted">Reason: </span>
                  <span className="text-ink">{activeRequest.reason}</span>
                </div>
                {activeRequest.reviewedBy && (
                  <div>
                    <span className="text-ink-muted">Reviewed by: </span>
                    <span className="text-ink">
                      {activeRequest.reviewedBy.name} ({formatDateTime(activeRequest.reviewedAt)}) —{' '}
                      {activeRequest.reviewNote || 'No note'}
                    </span>
                  </div>
                )}
                {activeRequest.adjustment && (
                  <div>
                    <span className="text-ink-muted">Posted Adjustment: </span>
                    <span className="font-semibold text-emerald-700">
                      {activeRequest.adjustment.number}
                    </span>
                  </div>
                )}
                {activeRequest.expiresAt && activeRequest.status === 'approved' && (
                  <div>
                    <span className="text-ink-muted">Expires At: </span>
                    <span className="text-ink">{formatDateTime(activeRequest.expiresAt)}</span>
                  </div>
                )}
                {activeRequest.cancelReason && (
                  <div>
                    <span className="text-ink-muted">Cancel Reason: </span>
                    <span className="text-rose-700">{activeRequest.cancelReason}</span>
                  </div>
                )}
              </div>

              {/* Review form for owners/managers (blocked for self-review) */}
              {activeRequest.status === 'pending' && canReview && (
                <div className="rounded-xl border border-divider p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Manager Decision
                  </div>
                  {isOwnRequest ? (
                    <Alert variant="info">
                      You cannot approve or reject your own request (dual-control policy). Another owner or branch manager must review it.
                    </Alert>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="review-note-input"
                          className="block text-xs font-medium text-ink-muted mb-1"
                        >
                          Review Note * (required for approve or reject)
                        </label>
                        <textarea
                          id="review-note-input"
                          rows={2}
                          maxLength={500}
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="e.g. Checked the shelf and confirmed 2 damaged tins"
                          className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={Boolean(reviewBusy) || !reviewNote.trim()}
                          onClick={() => void handleReview('reject')}
                          className="h-9 rounded-lg border border-rose-300 bg-rose-50 px-4 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          {reviewBusy === 'reject' ? 'Rejecting...' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          disabled={
                            Boolean(reviewBusy) ||
                            !reviewNote.trim() ||
                            Boolean(activeRequest.stale)
                          }
                          onClick={() => void handleReview('approve')}
                          className="inline-flex items-center gap-1 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          <span>
                            {reviewBusy === 'approve'
                              ? 'Approving...'
                              : activeRequest.kind === 'stock_adjustment'
                                ? 'Approve & Post'
                                : 'Approve'}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Withdraw / Cancel section */}
              {canWithdrawActive && !showCancelForm && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowCancelForm(true)}
                    className="text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                  >
                    Withdraw / Cancel Request
                  </button>
                </div>
              )}

              {canWithdrawActive && showCancelForm && (
                <form
                  onSubmit={handleCancelRequest}
                  className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 space-y-2.5"
                >
                  <label className="block text-xs font-medium text-rose-900">
                    Reason for withdrawing *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={500}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Entered wrong quantity"
                    className="h-9 w-full rounded-lg border border-rose-200 bg-surface px-3 text-sm text-ink"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelForm(false)}
                      className="h-8 rounded-lg border border-divider bg-surface px-3 text-xs text-ink cursor-pointer"
                    >
                      Keep
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(reviewBusy) || !cancelReason.trim()}
                      className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {reviewBusy === 'cancel' ? 'Withdrawing...' : 'Confirm Withdraw'}
                    </button>
                  </div>
                </form>
              )}

              {/* Activity Timeline */}
              {activeRequest.activity && activeRequest.activity.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Activity
                  </div>
                  <div className="divide-y divide-divider rounded-lg border border-divider px-3">
                    {activeRequest.activity.map((ev) => (
                      <div key={ev.id} className="flex justify-between gap-2 py-2 text-xs">
                        <span>
                          <span className="font-mono font-medium text-ink">{ev.action}</span>
                          {ev.actor && (
                            <span className="ml-1.5 text-ink-muted">by {ev.actor.name}</span>
                          )}
                        </span>
                        <span className="text-ink-muted">{formatDateTime(ev.at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── POSTED ADJUSTMENT INSPECT MODAL ───────────────────────────────── */}
      {inspectedAdjustment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Stock adjustment details"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-ink">{inspectedAdjustment.number}</h3>
                <p className="text-xs text-ink-muted">
                  {inspectedAdjustment.branch.name} · {formatDateTime(inspectedAdjustment.postedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedAdjustment(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-divider bg-app/50 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-muted">Product</span>
                <span className="font-medium text-ink">
                  {inspectedAdjustment.product.name}{inspectedAdjustment.product.sku ? ` (${inspectedAdjustment.product.sku})` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Change</span>
                <span
                  className={`font-bold tabular-nums ${
                    inspectedAdjustment.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {inspectedAdjustment.quantity > 0
                    ? `+${inspectedAdjustment.quantity}`
                    : inspectedAdjustment.quantity}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Balance After</span>
                <span className="font-semibold tabular-nums text-ink">
                  {inspectedAdjustment.balanceAfter}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Reason Code</span>
                <span className="text-ink">{formatReasonCode(inspectedAdjustment.reasonCode)}</span>
              </div>
              <div className="pt-1 border-t border-divider">
                <div className="text-ink-muted">Requester Note ({inspectedAdjustment.requestedBy?.name || '—'})</div>
                <div className="text-ink">{inspectedAdjustment.reason}</div>
              </div>
              <div className="pt-1 border-t border-divider">
                <div className="text-ink-muted">Approver Note ({inspectedAdjustment.approvedBy?.name || '—'})</div>
                <div className="text-ink">{inspectedAdjustment.reviewNote}</div>
              </div>
              <div className="flex justify-between pt-1 border-t border-divider">
                <span className="text-ink-muted">Movement ID</span>
                <span className="font-mono text-ink">{inspectedAdjustment.movementId}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedAdjustment(null)}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
