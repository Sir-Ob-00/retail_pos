import { useEffect, useState } from 'react'
import { refundableLineAmount } from '../../demo/lib/operations'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { AlertTriangleIcon, ArrowRightLeftIcon, XIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../data/mockSales'
import type { RefundLineSnapshot, SaleRecord, StockDisposition } from '../types'

const REFUND_REASONS = [
  'Defective or damaged item',
  'Wrong item scanned at till',
  'Customer changed mind (sealed)',
  'Expired or spoiled product',
  'Price discrepancy verified',
]

export interface RefundSubmitPayload {
  items: RefundLineSnapshot[]
  reason: string
  disposition: StockDisposition
  totalRefunded: number
}

export interface RefundModalProps {
  sale: SaleRecord
  currency: string
  onClose: () => void
  onConfirmRefund: (payload: RefundSubmitPayload) => void
}

export function RefundModal({
  sale,
  currency,
  onClose,
  onConfirmRefund,
}: RefundModalProps) {
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {}
    for (const line of sale.lines) {
      initial[line.id] = 0
    }
    return initial
  })
  const [reason, setReason] = useState(REFUND_REASONS[0])
  const [customNote, setCustomNote] = useState('')
  const [disposition, setDisposition] = useState<StockDisposition>('sellable')

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const updateLineQty = (lineId: string, delta: number, maxQty: number) => {
    setSelectedQty((prev) => {
      const next = Math.max(0, Math.min(maxQty, (prev[lineId] || 0) + delta))
      return { ...prev, [lineId]: next }
    })
  }

  const handleSelectAllRemaining = () => {
    const all: Record<string, number> = {}
    for (const line of sale.lines) {
      all[line.id] = Math.max(0, line.quantity - line.refundedQty)
    }
    setSelectedQty(all)
  }

  const refundItems: RefundLineSnapshot[] = sale.lines
    .filter((l) => (selectedQty[l.id] || 0) > 0)
    .map((l) => {
      const qty = selectedQty[l.id] || 0
      return {
        lineId: l.id,
        name: l.name,
        sku: l.sku,
        quantity: qty,
        amount: refundableLineAmount(sale, l.id, qty),
      }
    })

  const totalRefunded = refundItems.reduce((sum, item) => sum + item.amount, 0)
  const canSubmit = refundItems.length > 0 && totalRefunded > 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    const finalReason = customNote.trim() ? `${reason} — ${customNote.trim()}` : reason
    onConfirmRefund({
      items: refundItems,
      reason: finalReason,
      disposition,
      totalRefunded,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="refund-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-divider bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-divider px-5 py-4 bg-amber-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 border border-amber-200/80">
              <ArrowRightLeftIcon className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="refund-modal-title"
                className="font-heading text-base font-bold text-ink truncate"
              >
                Issue Linked Refund
              </h2>
              <p className="text-xs text-ink-muted truncate">
                Original Receipt <span className="font-mono font-semibold text-ink">{sale.id}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 hover:text-ink cursor-pointer"
            aria-label="Close refund dialog"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Select items & quantities */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                1. Select Items to Return
              </span>
              <button
                type="button"
                onClick={handleSelectAllRemaining}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Select all remaining
              </button>
            </div>

            <div className="divide-y divide-divider/60 rounded-xl border border-divider/80 overflow-hidden">
              {sale.lines.map((line) => {
                const maxRefundable = Math.max(0, line.quantity - line.refundedQty)
                const qty = selectedQty[line.id] || 0
                const isDisabled = maxRefundable === 0

                return (
                  <div
                    key={line.id}
                    className={`flex items-center justify-between gap-3 p-3 transition-colors ${
                      qty > 0 ? 'bg-selected/40' : 'bg-surface'
                    } ${isDisabled ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={line.image}
                        alt={line.name}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">{line.name}</div>
                        <div className="text-xs text-ink-muted">
                          {currency} {formatMoney(line.unitPrice)} &middot; {maxRefundable} of{' '}
                          {line.quantity} refundable
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isDisabled || qty <= 0}
                        onClick={() => updateLineQty(line.id, -1, maxRefundable)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-divider bg-surface text-sm font-bold text-ink hover:bg-app disabled:opacity-40 cursor-pointer"
                        aria-label={`Decrease refund quantity for ${line.name}`}
                      >
                        &minus;
                      </button>
                      <span className="w-7 text-center text-sm font-bold tabular-nums text-ink">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={isDisabled || qty >= maxRefundable}
                        onClick={() => updateLineQty(line.id, 1, maxRefundable)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-divider bg-surface text-sm font-bold text-ink hover:bg-app disabled:opacity-40 cursor-pointer"
                        aria-label={`Increase refund quantity for ${line.name}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Step 2: Stock Disposition */}
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              2. Returned Stock Condition
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDisposition('sellable')}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  disposition === 'sellable'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                    : 'border-divider bg-surface hover:bg-app/50'
                }`}
              >
                <div className="text-xs font-bold text-ink">Sellable — Restock</div>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Adds returned units back to {sale.branchName} on-hand stock.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDisposition('damaged')}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  disposition === 'damaged'
                    ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500/30'
                    : 'border-divider bg-surface hover:bg-app/50'
                }`}
              >
                <div className="text-xs font-bold text-ink">Damaged — Write-Off</div>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Records shrinkage loss. Does not increase sellable stock.
                </p>
              </button>
            </div>
          </div>

          {/* Step 3: Reason */}
          <div className="space-y-2">
            <label
              htmlFor="refund-reason-select"
              className="block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              3. Refund Reason
            </label>
            <select
              id="refund-reason-select"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-medium text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            >
              {REFUND_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Optional audit note..."
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>

          {/* Audit Notice */}
          <div className="flex items-start gap-2 rounded-xl bg-app/70 border border-divider/70 p-3 text-[11px] text-ink-muted">
            <AlertTriangleIcon className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Original sale <strong className="text-ink">{sale.id}</strong> remains immutable. This
              posts a linked refund entry and matching stock movement atomically.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-divider bg-app/30 px-5 py-3.5">
          <div>
            <div className="text-[11px] font-medium text-ink-muted">Refund Amount</div>
            <div className="font-heading text-lg font-extrabold text-ink tabular-nums">
              {currency} {formatMoney(totalRefunded)}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9.5 rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="h-9.5 rounded-lg bg-rose-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 transition disabled:opacity-40 cursor-pointer"
            >
              Confirm Refund
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

export default RefundModal
