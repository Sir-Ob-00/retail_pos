import { useEffect, useState } from 'react'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../data/mockSales'
import type { SaleRecord } from '../types'
import { ThermalReceiptView } from './ThermalReceiptView'

export interface SaleDetailDrawerProps {
  sale: SaleRecord | null
  activeView: 'details' | 'receipt'
  onChangeView: (view: 'details' | 'receipt') => void
  currency: string
  canRefund: boolean
  canRequestRefund?: boolean
  onClose: () => void
  onReprint: (sale: SaleRecord) => void
  onOpenRefund: (sale: SaleRecord) => void
  onApproveReview: (sale: SaleRecord) => void
  onReportDispute?: (sale: SaleRecord, reason: string) => void
}

function CopySvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75"
      />
    </svg>
  )
}

function formatRefundTimestamp(value: string, timezone?: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  try {
    return parsed.toLocaleString('en-GB', {
      timeZone: timezone || undefined,
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return parsed.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  }
}

export function SaleDetailDrawer(props: SaleDetailDrawerProps) {
  if (!props.sale) return null
  return <SaleDetailDrawerBody key={props.sale.id} {...props} sale={props.sale} />
}

function SaleDetailDrawerBody({
  sale,
  activeView,
  onChangeView,
  currency,
  canRefund,
  canRequestRefund = false,
  onClose,
  onReprint,
  onOpenRefund,
  onApproveReview,
  onReportDispute,
}: Omit<SaleDetailDrawerProps, 'sale'> & { sale: SaleRecord }) {
  const [showDisputeForm, setShowDisputeForm] = useState(false)
  const [disputeReason, setDisputeReason] = useState('')
  const [copiedId, setCopiedId] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleCopyId = async () => {
    try {
      await navigator.clipboard?.writeText(sale.id)
      setCopiedId(true)
      window.setTimeout(() => setCopiedId(false), 1800)
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  const totalRemainingQty = sale.lines.reduce(
    (sum, line) => sum + Math.max(0, line.quantity - line.refundedQty),
    0,
  )
  const netCollected = Math.max(0, sale.totalAmount - sale.refundedAmount)
  const isRefundEligible =
    (canRefund || canRequestRefund) && sale.syncState === 'synced' && totalRemainingQty > 0

  const statusStyles: Record<SaleRecord['status'], string> = {
    Confirmed: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
    'Partially Refunded': 'bg-amber-50 text-amber-900 border border-amber-200/80',
    Refunded: 'bg-rose-50 text-rose-800 border border-rose-200/80',
    'Pending Sync': 'bg-sky-50 text-sky-800 border border-sky-200/80',
    'Review Required': 'bg-orange-50 text-orange-900 border border-orange-200/80',
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Sale details for ${sale.id}`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <div className="relative z-10 flex h-dvh w-full max-w-xl flex-col bg-surface shadow-2xl border-l border-divider">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 border-b border-divider bg-selected/40 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base sm:text-lg font-extrabold text-ink">
                {sale.id}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                title={copiedId ? 'Copied receipt ID' : 'Copy receipt ID'}
                aria-label={`Copy receipt ID ${sale.id}`}
                className="inline-flex h-6.5 items-center gap-1 rounded-md border border-divider/80 bg-surface px-1.5 text-[11px] font-medium text-ink-muted hover:text-primary hover:border-primary/40 transition cursor-pointer"
              >
                {copiedId ? (
                  <>
                    <CheckIcon className="h-3 w-3 text-emerald-700" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <CopySvg className="h-3.5 w-3.5" />
                )}
              </button>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles[sale.status]}`}
              >
                {sale.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-1 truncate">
              {sale.branchName} &middot; {sale.tillName} &middot; {sale.dateLabel}, {sale.time}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 hover:text-ink cursor-pointer"
            aria-label="Close sale details"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Clean View Switcher */}
        <div className="flex items-center gap-2 border-b border-divider px-5 py-2.5 bg-surface">
          <button
            type="button"
            onClick={() => onChangeView('details')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeView === 'details'
                ? 'bg-primary text-on-primary shadow-2xs'
                : 'text-ink-muted hover:bg-app hover:text-ink'
            }`}
          >
            <ReceiptIcon className="h-3.5 w-3.5" />
            <span>Sale Breakdown</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView('receipt')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeView === 'receipt'
                ? 'bg-primary text-on-primary shadow-2xs'
                : 'text-ink-muted hover:bg-app hover:text-ink'
            }`}
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>80mm Thermal Receipt</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-app/35">
          {activeView === 'details' ? (
            <>
              {/* Review Required Callout */}
              {sale.syncState === 'review' && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangleIcon className="h-4.5 w-4.5 text-orange-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-orange-900 space-y-1">
                      <div className="font-bold">Manager Review Required</div>
                      <p className="leading-relaxed">
                        {sale.reviewNote ||
                          'Flagged during offline till synchronisation for stock or pricing verification.'}
                      </p>
                    </div>
                  </div>
                  {canRefund && (
                    <button
                      type="button"
                      onClick={() => onApproveReview(sale)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-800 transition cursor-pointer"
                    >
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                      <span>Verify &amp; Mark Confirmed</span>
                    </button>
                  )}
                </div>
              )}

              {/* Pending Sync Callout */}
              {sale.syncState === 'queued' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-900">
                  <RefreshCwIcon className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Queued Offline on {sale.tillCode}</div>
                    <p className="mt-0.5 text-sky-800/90">
                      This cash sale was captured offline and is awaiting upload. Refunds unlock
                      automatically once synced to the central ledger.
                    </p>
                  </div>
                </div>
              )}

              {/* Cashier & Metadata Card */}
              <div className="rounded-xl border border-divider/80 bg-surface p-4 grid grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2.5 col-span-2 pb-2.5 border-b border-divider/50">
                  <ThumbnailImage
                    src={sale.cashierAvatar}
                    alt={sale.cashierName}
                    className="h-9 w-9 rounded-full shrink-0"
                    isAvatar
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink text-sm truncate">{sale.cashierName}</div>
                    <div className="text-ink-muted truncate">
                      Shift <span className="font-mono font-medium">{sale.shiftId}</span> &middot;{' '}
                      {sale.tillCode}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-md bg-app border border-divider/60 px-2 py-0.5 font-semibold text-ink">
                      {sale.tender}
                    </span>
                  </div>
                </div>

                {(sale.customerName || sale.customerPhone) && (
                  <div className="col-span-2 flex items-center justify-between gap-2 pb-2 border-b border-divider/50">
                    <span className="text-ink-muted">Customer</span>
                    <span className="font-semibold text-ink text-right">
                      {sale.customerName || 'Walk-in'}
                      {sale.customerPhone ? ` · ${sale.customerPhone}` : ''}
                    </span>
                  </div>
                )}

                <div>
                  <div className="text-ink-muted">Sync Status</div>
                  <div className="font-semibold text-ink mt-0.5">
                    {sale.syncState === 'synced'
                      ? `Synced (${sale.syncedAt || sale.time})`
                      : sale.syncState === 'queued'
                        ? 'Pending Upload'
                        : 'Flagged for Review'}
                  </div>
                </div>

                <div>
                  <div className="text-ink-muted">Receipt Reprints</div>
                  <div className="font-semibold text-ink mt-0.5">
                    {sale.reprintCount === 0
                      ? 'Original only'
                      : `${sale.reprintCount} reprint${sale.reprintCount > 1 ? 's' : ''}`}
                  </div>
                </div>
              </div>

              {/* Line Items Snapshot */}
              <div className="rounded-xl border border-divider/80 bg-surface overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 bg-selected/50 border-b border-divider/60">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Line Items ({sale.lines.reduce((acc, l) => acc + l.quantity, 0)} units)
                  </span>
                  <span className="text-[11px] text-ink-muted">Immutable Price Snapshot</span>
                </div>

                <div className="divide-y divide-divider/50">
                  {sale.lines.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ThumbnailImage
                          src={line.image}
                          alt={line.name}
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-ink text-sm truncate">{line.name}</div>
                          <div className="text-xs text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-1.5">
                            <span className="font-mono">{line.sku}</span>
                            <span>&middot;</span>
                            <span>
                              {line.quantity} &times; {currency} {formatMoney(line.unitPrice)}
                            </span>
                            {line.refundedQty > 0 && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-700">
                                {line.refundedQty} refunded
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="font-bold text-ink tabular-nums shrink-0">
                        {currency} {formatMoney(line.quantity * line.unitPrice)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals Breakdown */}
              <div className="rounded-xl border border-divider/80 bg-surface p-4 space-y-2 text-xs sm:text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>Subtotal</span>
                  <span className="tabular-nums">
                    {currency} {formatMoney(sale.subtotal)}
                  </span>
                </div>
                {sale.discountAmount > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -{currency} {formatMoney(sale.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-ink-muted">
                  <span>Recorded Tax (VAT &amp; Levies)</span>
                  <span className="tabular-nums">
                    {currency} {formatMoney(sale.taxAmount)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-divider/70 font-heading text-base font-extrabold text-ink">
                  <span>Total Charged</span>
                  <span className="tabular-nums">
                    {currency} {formatMoney(sale.totalAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Amount Tendered ({sale.tender})</span>
                  <span className="tabular-nums">
                    {currency} {formatMoney(sale.amountTendered)}
                  </span>
                </div>
                {sale.changeGiven > 0 && (
                  <div className="flex justify-between text-xs text-ink-muted">
                    <span>Change Given</span>
                    <span className="tabular-nums">
                      {currency} {formatMoney(sale.changeGiven)}
                    </span>
                  </div>
                )}
                {sale.refundedAmount > 0 && (
                  <div className="pt-2 mt-2 border-t border-dashed border-divider space-y-1">
                    <div className="flex justify-between text-xs font-bold text-rose-700">
                      <span>Total Refunded</span>
                      <span className="tabular-nums">
                        -{currency} {formatMoney(sale.refundedAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-emerald-700">
                      <span>Net Retained</span>
                      <span className="tabular-nums">
                        {currency} {formatMoney(netCollected)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Linked Refunds Audit Trail */}
              {sale.refunds.length > 0 && (
                <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 overflow-hidden">
                  <div className="px-4 py-2.5 bg-rose-50/90 border-b border-rose-200/60 text-xs font-bold uppercase tracking-wider text-rose-900">
                    Linked Refund History ({sale.refunds.length})
                  </div>
                  <div className="divide-y divide-rose-200/50">
                    {sale.refunds.map((ref) => (
                      <div key={ref.id} className="p-4 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-ink">{ref.id}</span>
                          <span className="font-bold text-rose-700 tabular-nums">
                            -{currency} {formatMoney(ref.totalRefunded)}
                          </span>
                        </div>
                        <div className="text-ink-muted">
                          {ref.actorName} &middot;{' '}
                          {formatRefundTimestamp(ref.refundedAt, sale.timezone)}
                        </div>
                        <div className="text-ink">Reason: {ref.reason}</div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              ref.disposition === 'sellable'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {ref.disposition === 'sellable'
                              ? 'Restocked to Inventory'
                              : 'Damaged Write-Off'}
                          </span>
                          {ref.items.map((it) => (
                            <span
                              key={it.lineId}
                              className="rounded bg-surface border border-divider/70 px-2 py-0.5 text-[11px] text-ink"
                            >
                              {it.quantity}&times; {it.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Immutable Record Reference */}
              <div className="flex items-center gap-1.5 text-[11px] text-ink-muted px-1">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">Sale ID: {sale.saleUuid}</span>
              </div>
            </>
          ) : (
            <div className="py-2">
              <ThermalReceiptView sale={sale} currency={currency} />
            </div>
          )}
        </div>

        {/* Collapsible Dispute Form (only expanded on demand) */}
        {onReportDispute && showDisputeForm && (
          <div className="border-t border-amber-200/80 bg-amber-50/40 px-5 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sale-dispute-reason"
                className="text-xs font-bold text-amber-950"
              >
                Report Customer Dispute
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowDisputeForm(false)
                  setDisputeReason('')
                }}
                className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <textarea
              id="sale-dispute-reason"
              rows={2}
              placeholder="Describe the customer dispute or payment claim..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              className="w-full rounded-lg border border-divider bg-surface p-2.5 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!disputeReason.trim()}
                onClick={() => {
                  onReportDispute(sale, disputeReason.trim())
                  setDisputeReason('')
                  setShowDisputeForm(false)
                }}
                className="h-8 rounded-lg bg-amber-700 px-3 text-xs font-semibold text-white hover:bg-amber-800 transition disabled:opacity-40 cursor-pointer"
              >
                Submit Dispute
              </button>
            </div>
          </div>
        )}

        {/* Sticky Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider bg-surface px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onReprint(sale)}
              className="inline-flex items-center justify-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-semibold text-ink hover:bg-app hover:border-primary/40 transition cursor-pointer"
            >
              <PrinterIcon className="h-4 w-4 text-primary" />
              <span>Print Receipt</span>
            </button>

            {onReportDispute && (
              <button
                type="button"
                onClick={() => setShowDisputeForm((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 h-9.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                  showDisputeForm
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app'
                }`}
              >
                <AlertTriangleIcon className="h-3.5 w-3.5" />
                <span>Dispute</span>
              </button>
            )}
          </div>

          {(canRefund || canRequestRefund) && totalRemainingQty > 0 && (
            <button
              type="button"
              disabled={!isRefundEligible}
              title={
                sale.syncState !== 'synced'
                  ? 'Offline or unverified sales must sync before refunding'
                  : 'Issue a full or partial refund'
              }
              onClick={() => onOpenRefund(sale)}
              className="inline-flex items-center justify-center gap-1.5 h-9.5 rounded-lg bg-rose-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 transition disabled:opacity-45 cursor-pointer"
            >
              <ArrowRightLeftIcon className="h-4 w-4" />
              <span>
                {canRequestRefund && !canRefund ? 'Request Refund' : 'Issue Refund'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default SaleDetailDrawer
