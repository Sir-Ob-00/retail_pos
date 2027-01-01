import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listInventoryBalances,
  type LiveStockBalance,
} from '../api/inventoryApi'
import {
  createApprovalRequest,
  LIVE_ADJUSTMENT_REASON_CODES,
  type LiveAdjustmentReasonCode,
} from '../api/approvalsApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'

export function LiveStockAdjustmentFormView() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)

  const preselectedBranchId =
    searchParams.get('branchId') || session?.activeBranch?.id || branches[0]?.id || ''
  const preselectedBalanceId = searchParams.get('item') || ''

  const [branchId, setBranchId] = useState(preselectedBranchId)
  const [balances, setBalances] = useState<LiveStockBalance[]>([])
  const [balancesLoading, setBalancesLoading] = useState(true)
  const [selectedBalanceId, setSelectedBalanceId] = useState(preselectedBalanceId)
  const [quantity, setQuantity] = useState('-1')
  const [reasonCode, setReasonCode] = useState<LiveAdjustmentReasonCode>('damage')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token || !businessId || !branchId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryBalances(token, businessId, {
          branchId,
          initialized: true,
          productStatus: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const tracked = res.balances.filter((b) => b.product.trackStock)
        setBalances(tracked)
        setSelectedBalanceId((prev) =>
          prev && tracked.some((b) => b.id === prev) ? prev : tracked[0]?.id || '',
        )
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load branch stock balances.'))
        }
      } finally {
        if (!controller.signal.aborted) setBalancesLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId])

  const selected = useMemo(
    () => balances.find((b) => b.id === selectedBalanceId) || null,
    [balances, selectedBalanceId],
  )

  const parsedQty = Number.parseInt(quantity, 10)
  const projectedOnHand =
    selected && Number.isFinite(parsedQty) ? selected.onHand + parsedQty : null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (restricted || submitting) return
    setError(null)

    if (!branchId || !selected) {
      setError('Select a branch and an initialized product.')
      return
    }
    if (!Number.isSafeInteger(parsedQty) || parsedQty === 0) {
      setError('Quantity must be a non-zero whole number (negative to remove stock, positive to add).')
      return
    }
    if (selected.onHand + parsedQty < 0) {
      setError(
        `Adjustment would drop stock below zero (current on hand: ${selected.onHand}).`,
      )
      return
    }
    if (!reason.trim()) {
      setError('Explain why this adjustment is needed.')
      return
    }

    setSubmitting(true)
    try {
      await createApprovalRequest(token, businessId, {
        branchId,
        kind: 'stock_adjustment',
        reason: reason.trim(),
        expectedVersion: selected.revision,
        target: {
          productId: selected.product.id,
          quantity: parsedQty,
          reasonCode,
        },
      })
      navigate('/approvals', {
        state: {
          notice: `Stock adjustment request submitted for ${selected.product.name} (${parsedQty > 0 ? `+${parsedQty}` : parsedQty}). Another owner or branch manager must approve it.`,
        },
      })
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to submit stock adjustment request.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div>
        <Link
          to="/approvals"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Approvals</span>
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink tracking-tight">
          Request Stock Adjustment
        </h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Stock adjustments require dual-control approval. Another owner or branch manager will review and post this request.
        </p>
      </div>

      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Submitting adjustment requests is disabled.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 space-y-4"
      >
        <div>
          <label htmlFor="adj-branch" className="block text-xs font-medium text-ink-muted mb-1">
            Branch *
          </label>
          <select
            id="adj-branch"
            required
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value)
              setBalancesLoading(true)
            }}
            className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
          >
            <option value="">Select branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="adj-product" className="block text-xs font-medium text-ink-muted mb-1">
            Product (initialized stock only) *
          </label>
          <select
            id="adj-product"
            required
            disabled={balancesLoading}
            value={selectedBalanceId}
            onChange={(e) => setSelectedBalanceId(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink disabled:opacity-50"
          >
            <option value="">
              {balancesLoading ? 'Loading products...' : 'Select product'}
            </option>
            {balances.map((b) => (
              <option key={b.id} value={b.id}>
                {b.product.name}{b.product.sku ? ` (${b.product.sku})` : ''} — On hand: {b.onHand} {b.product.unitName}
              </option>
            ))}
          </select>
        </div>

        {selected && (
          <div className="grid grid-cols-3 gap-3 rounded-lg bg-app p-3 text-xs">
            <div>
              <div className="text-ink-muted">Current On Hand</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-ink">
                {selected.onHand} {selected.product.unitName}
              </div>
            </div>
            <div>
              <div className="text-ink-muted">Balance Revision</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-ink">
                #{selected.revision}
              </div>
            </div>
            <div>
              <div className="text-ink-muted">Projected After</div>
              <div
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  projectedOnHand !== null && projectedOnHand < 0
                    ? 'text-rose-700'
                    : 'text-emerald-700'
                }`}
              >
                {projectedOnHand === null ? '—' : projectedOnHand}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="adj-qty" className="block text-xs font-medium text-ink-muted mb-1">
              Signed Quantity * (e.g. -2 or +5)
            </label>
            <input
              id="adj-qty"
              type="number"
              step={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>

          <div>
            <label htmlFor="adj-reason-code" className="block text-xs font-medium text-ink-muted mb-1">
              Reason Code *
            </label>
            <select
              id="adj-reason-code"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as LiveAdjustmentReasonCode)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              {LIVE_ADJUSTMENT_REASON_CODES.map((rc) => (
                <option key={rc.value} value={rc.value}>
                  {rc.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="adj-reason" className="block text-xs font-medium text-ink-muted mb-1">
            Explanation * (shown to reviewer)
          </label>
          <textarea
            id="adj-reason"
            required
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Two tins burst during restocking"
            className="w-full rounded-lg border border-divider bg-app p-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Link
            to="/approvals"
            className="inline-flex items-center h-10 rounded-lg border border-divider bg-app px-4 text-sm font-medium text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || restricted || !selected}
            className="inline-flex items-center h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </div>
      </form>
    </div>
  )
}
