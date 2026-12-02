import { useSettings } from '../../settings'
import { formatMoney } from '../data/mockSales'
import type { SaleRecord } from '../types'

export interface ThermalReceiptViewProps {
  sale: SaleRecord
  currency: string
}

export function ThermalReceiptView({ sale, currency }: ThermalReceiptViewProps) {
  const { settings } = useSettings()
  const { business, receipt } = settings
  const netCollected = Math.max(0, sale.totalAmount - sale.refundedAmount)

  return (
    <div className="mx-auto w-full max-w-[330px] rounded-xl border border-divider bg-white p-5 font-mono text-[11px] leading-relaxed text-neutral-900 shadow-sm">
      {/* Header */}
      <div className="text-center space-y-0.5 pb-3 border-b border-dashed border-neutral-300">
        <div className="text-sm font-extrabold tracking-tight uppercase">
          {receipt.headerTradingName || business.tradingName}
        </div>
        {receipt.headerTagline && (
          <div className="text-[10px] text-neutral-600">{receipt.headerTagline}</div>
        )}
        {receipt.showBranchAddress && (
          <div className="text-[10px] text-neutral-600">
            {sale.branchName} &middot; {business.city}
          </div>
        )}
        <div className="text-[10px] text-neutral-500">
          TIN: {business.taxId} &middot; Tel: {business.contactPhone}
        </div>
        {sale.reprintCount > 0 && (
          <div className="mt-1.5 inline-block border border-neutral-800 px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase">
            REPRINT COPY #{sale.reprintCount}
          </div>
        )}
      </div>

      {sale.syncState !== 'synced' && <p className="py-2 text-center font-bold">{sale.syncState === 'review' ? 'REVIEW REQUIRED' : 'SAVED LOCALLY — AWAITING SYNC'}</p>}
      {/* Metadata */}
      <div className="py-2.5 space-y-0.5 border-b border-dashed border-neutral-300 text-[10px]">
        <div className="flex justify-between">
          <span className="text-neutral-500">Receipt No:</span>
          <span className="font-bold">{sale.id}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-500">Date / Time:</span>
          <span>
            {sale.date} {sale.time}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-500">Till / Shift:</span>
          <span>
            {sale.tillCode} ({sale.shiftId})
          </span>
        </div>
        {receipt.showCashierName && (
          <div className="flex justify-between">
            <span className="text-neutral-500">Cashier:</span>
            <span>{sale.cashierName}</span>
          </div>
        )}
      </div>

      {/* Line Items */}
      <div className="py-2.5 border-b border-dashed border-neutral-300 space-y-2">
        <div className="flex justify-between text-[10px] font-bold uppercase text-neutral-500">
          <span>Item</span>
          <span>Amount</span>
        </div>
        {sale.lines.map((line) => (
          <div key={line.id} className="space-y-0.5">
            <div className="font-semibold text-neutral-900">{line.name}</div>
            <div className="flex justify-between text-[10px] text-neutral-600">
              <span>
                {line.quantity} x {currency} {formatMoney(line.unitPrice)}
                {line.refundedQty > 0 && ` (${line.refundedQty} ret)`}
              </span>
              <span className="font-semibold text-neutral-900">
                {currency} {formatMoney(line.quantity * line.unitPrice)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="py-2.5 space-y-1 border-b border-dashed border-neutral-300 text-[11px]">
        <div className="flex justify-between">
          <span className="text-neutral-600">Subtotal</span>
          <span>
            {currency} {formatMoney(sale.subtotal)}
          </span>
        </div>
        {sale.discountAmount > 0 && (
          <div className="flex justify-between text-neutral-600">
            <span>Discount</span>
            <span>
              -{currency} {formatMoney(sale.discountAmount)}
            </span>
          </div>
        )}
        <div className="flex justify-between text-[10px] text-neutral-600">
          <span>
            {sale.taxIncludedInPrice !== false ? 'Incl. Tax' : 'Tax'} ({[...new Set(sale.lines.map((line) => line.taxRatePercent))].join(', ')}%)
          </span>
          <span>
            {currency} {formatMoney(sale.taxAmount)}
          </span>
        </div>
        <div className="flex justify-between text-xs font-extrabold pt-1 border-t border-neutral-200">
          <span>TOTAL</span>
          <span>
            {currency} {formatMoney(sale.totalAmount)}
          </span>
        </div>
        <div className="flex justify-between text-[10px] pt-1">
          <span className="text-neutral-600">Paid ({sale.tender})</span>
          <span>
            {currency} {formatMoney(sale.amountTendered)}
          </span>
        </div>
        {sale.changeGiven > 0 && (
          <div className="flex justify-between text-[10px]">
            <span className="text-neutral-600">Change Due</span>
            <span>
              {currency} {formatMoney(sale.changeGiven)}
            </span>
          </div>
        )}
        {sale.refundedAmount > 0 && (
          <div className="mt-1.5 pt-1.5 border-t border-dashed border-neutral-300 space-y-0.5 text-[10px]">
            <div className="flex justify-between font-bold text-rose-700">
              <span>LESS REFUNDS</span>
              <span>
                -{currency} {formatMoney(sale.refundedAmount)}
              </span>
            </div>
            <div className="flex justify-between font-bold">
              <span>NET RETAINED</span>
              <span>
                {currency} {formatMoney(netCollected)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Footer & Barcode */}
      <div className="pt-3 text-center space-y-2">
        {receipt.showBarcode && (
          <div className="flex flex-col items-center gap-1">
            <div className="flex h-8 w-44 items-stretch justify-between gap-[1.5px] opacity-85">
              {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2].map(
                (w, idx) => (
                  <span
                    key={idx}
                    className="bg-neutral-900"
                    style={{ width: `${w * 2}px` }}
                  />
                ),
              )}
            </div>
            <span className="text-[9px] tracking-[0.2em] text-neutral-500">{sale.id}</span>
          </div>
        )}

        <p className="text-[10px] text-neutral-600 leading-snug">{receipt.footerMessage}</p>
        <p className="text-[9px] text-neutral-400">
          {receipt.taxRateLabel} &middot; Original Ref Preserved
        </p>
      </div>
    </div>
  )
}

export default ThermalReceiptView
