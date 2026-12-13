import { useContext, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveStockAdjustmentFormView } from '../components/LiveStockAdjustmentFormView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { Alert } from '../../../shared/ui/Alert'

export interface StockEntryPageProps {
  mode: 'receive' | 'adjust'
}

export function StockEntryPage({ mode }: StockEntryPageProps) {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (mode === 'adjust' && token && businessId && businessId !== 'unassigned') {
    return <LiveStockAdjustmentFormView />
  }
  return <LegacyStockEntryPage mode={mode} />
}

function LegacyStockEntryPage({ mode }: StockEntryPageProps) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { balances, postStockMovement } = useWorkspaceData()

  const preselected = searchParams.get('item')
  const [balanceId, setBalanceId] = useState(
    preselected && balances.some((b) => b.id === preselected)
      ? preselected
      : balances[0]?.id || '',
  )
  const [qty, setQty] = useState(mode === 'receive' ? '5' : '-1')
  const [reason, setReason] = useState(
    mode === 'receive' ? 'Supplier Delivery' : 'Count Variance',
  )
  const [explanation, setExplanation] = useState('')
  const [error, setError] = useState('')

  const selected = balances.find((b) => b.id === balanceId)
  const parsedQty = Number(qty)
  const delta = mode === 'receive' ? Math.abs(parsedQty) : parsedQty
  const projectedBalance = (selected?.onHand ?? 0) + delta

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected || !Number.isSafeInteger(parsedQty) || parsedQty === 0) { setError('Enter a non-zero whole quantity.'); return }
    if (mode === 'adjust' && !explanation.trim()) { setError('Explain why this adjustment is needed.'); return }

    try {
    const res = postStockMovement({
      balanceId: selected.id,
      mode,
      qty: parsedQty,
      reason: mode === 'adjust' ? `${reason}: ${explanation.trim()}` : reason,
      actor: user?.fullName || 'Owner',
    })

    if (res) {
      if (res.pendingApproval) {
        navigate('/inventory', {
          state: { notice: 'Stock adjustment request submitted for manager review.' },
        })
        return
      }
      navigate('/inventory', {
        state: {
          notice: `${res.ref} posted: ${res.delta > 0 ? `+${res.delta}` : res.delta} ${res.productName} (${res.branchName}). Balance: ${res.newBalance}.`,
        },
      })
    }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to submit stock entry.') }
  }

  return (
    <div className="space-y-4 pb-8 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/inventory"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to stock balances"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            {mode === 'receive' ? 'Receive Goods' : 'Stock Adjustment'}
          </h1>
          <p className="text-xs text-ink-muted">
            {mode === 'receive'
              ? 'Post incoming supplier stock into branch inventory'
              : 'Record signed count variance, damage, or shrinkage'}
          </p>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {mode === 'adjust' && <Alert variant="info">Submit this adjustment for review. A different manager must approve it before stock changes.</Alert>}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5"
      >
        <div>
          <label className="block text-xs font-semibold text-ink mb-1.5">
            Product &amp; Branch
          </label>
          <select
            value={balanceId}
            onChange={(e) => setBalanceId(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          >
            {balances.map((b) => (
              <option key={b.id} value={b.id}>
                {b.productName} — {b.branchName} ({b.onHand} on hand)
              </option>
            ))}
          </select>
        </div>

        {selected && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-divider/70 bg-app/50 p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <ThumbnailImage src={selected.image} alt={selected.productName} className="h-10 w-10 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-ink text-sm truncate">{selected.productName}</div>
                <div className="text-xs text-ink-muted">{selected.branchName} &middot; {selected.sku}</div>
              </div>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <div className="text-[11px] text-ink-muted">New Balance</div>
              <div className="font-heading text-base font-extrabold text-primary">
                {selected.onHand} &rarr; {projectedBalance}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              {mode === 'receive' ? 'Quantity Received' : 'Signed Adjustment (+/-)'}
            </label>
            <input
              type="number"
              required
              min={mode === 'receive' ? 1 : undefined}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              {mode === 'receive' ? 'Delivery Reference' : 'Reason Code'}
            </label>
            {mode === 'adjust' ? (
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              >
                <option value="Count Variance">Count Variance</option>
                <option value="Damaged Stock">Damaged Stock</option>
                <option value="Loss / Shrinkage">Loss / Shrinkage</option>
                <option value="Correction">Correction</option>
              </select>
            ) : (
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Supplier invoice / GRN"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            )}
          </div>
        </div>

        {mode === 'adjust' && <label className="block text-xs font-semibold text-ink">Adjustment explanation<textarea required value={explanation} onChange={(e) => setExplanation(e.target.value)} className="mt-2 w-full rounded-lg border border-divider bg-surface p-3 text-sm" /></label>}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/inventory"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={parsedQty === 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition disabled:opacity-40 cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{mode === 'adjust' ? 'Submit for Approval' : 'Post Ledger Entry'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default StockEntryPage
