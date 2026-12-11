import { escapeHtml as escape } from '../../../shared/lib/exportUtils'
import type { SystemSettings } from '../../settings/types'
import type { SaleRecord } from '../types'
import { formatMoney } from '../data/mockSales'

export function buildReceiptHtml(sale: SaleRecord, currency: string, settings: Pick<SystemSettings, 'business' | 'receipt'>) {
  const { business, receipt } = settings
  const money = (value: number) => escape(`${sale.currency || currency} ${formatMoney(value)}`)
  const row = (label: string, value: string) => `<div class="receipt-row"><span>${label}</span><span>${value}</span></div>`
  return `<style>
    .retail-receipt{box-sizing:border-box;width:100%;max-width:330px;margin:0 auto;background:white;color:#171717;padding:20px;font:11px/1.5 ui-monospace,monospace}
    .retail-receipt *{box-sizing:border-box}.retail-receipt .receipt-section{padding:10px 0;border-bottom:1px dashed #a3a3a3}
    .retail-receipt .receipt-row{display:flex;justify-content:space-between;gap:12px}.retail-receipt .receipt-center{text-align:center}
    .retail-receipt .receipt-muted{font-size:10px;color:#525252}.retail-receipt .receipt-total{font-size:13px;font-weight:bold;border-top:1px solid #ddd;padding-top:4px;margin-top:4px}
    .retail-receipt .receipt-copy{display:inline-block;border:1px solid #171717;padding:2px 8px;margin-top:6px;font-weight:bold}
    .retail-receipt p{margin:4px 0}.retail-receipt .receipt-item{margin:6px 0}.retail-receipt .receipt-bars{display:flex;justify-content:center;gap:2px;height:30px;margin:6px auto}
    @media print{.retail-receipt{box-shadow:none}}
  </style><div class="retail-receipt">
    <div class="receipt-section receipt-center"><strong style="font-size:14px;text-transform:uppercase">${escape(receipt.headerTradingName || business.tradingName)}</strong>
      ${receipt.headerTagline ? `<p class="receipt-muted">${escape(receipt.headerTagline)}</p>` : ''}
      ${receipt.showBranchAddress ? `<p class="receipt-muted">${escape(sale.branchName)} &middot; ${escape(business.city)}</p>` : ''}
      <p class="receipt-muted">TIN: ${escape(business.taxId)} &middot; Tel: ${escape(business.contactPhone)}</p>
      ${sale.reprintCount > 0 ? `<div class="receipt-copy">REPRINT COPY #${sale.reprintCount}</div>` : ''}
    </div>
    ${sale.syncState !== 'synced' ? `<p class="receipt-center"><strong>${sale.syncState === 'review' ? 'REVIEW REQUIRED' : 'SAVED LOCALLY &mdash; AWAITING SYNC'}</strong></p>` : ''}
    <div class="receipt-section receipt-muted">${row('Receipt No:', `<strong>${escape(sale.id)}</strong>`)}${row('Date / Time:', escape(`${sale.date} ${sale.time}`))}${row('Till / Shift:', escape(`${sale.tillCode} (${sale.shiftId})`))}${receipt.showCashierName ? row('Cashier:', escape(sale.cashierName)) : ''}${sale.customerName ? row('Customer:', `<strong>${escape(sale.customerName)}</strong>`) : ''}${sale.customerPhone ? row('Phone:', escape(sale.customerPhone)) : ''}</div>
    <div class="receipt-section">${row('<strong>Item</strong>', '<strong>Amount</strong>')}${sale.lines.map((line) => `<div class="receipt-item"><strong>${escape(line.name)}</strong>${row(`<span class="receipt-muted">${line.quantity} ${escape(line.unit || 'Each')} x ${money(line.unitPrice)}${line.refundedQty > 0 ? ` (${line.refundedQty} ret)` : ''}</span>`, money(line.quantity * line.unitPrice))}</div>`).join('')}</div>
    <div class="receipt-section">${row('Subtotal', money(sale.subtotal))}${sale.discountAmount > 0 ? row('Discount', `-${money(sale.discountAmount)}`) : ''}
      ${row(`${sale.taxIncludedInPrice !== false ? 'Incl. Tax' : 'Tax'} (${escape([...new Set(sale.lines.map((l) => l.taxRatePercent))].join(', '))}%)`, money(sale.taxAmount))}
      <div class="receipt-total">${row('TOTAL', money(sale.totalAmount))}</div>
      ${row(`Paid (${escape(sale.tender)})`, money(sale.amountTendered))}${sale.changeGiven > 0 ? row('Change Due', money(sale.changeGiven)) : ''}
      ${sale.refundedAmount > 0 ? `${row('LESS REFUNDS', `-${money(sale.refundedAmount)}`)}${row('NET RETAINED', money(Math.max(0, sale.totalAmount - sale.refundedAmount)))}` : ''}
    </div>
    <div class="receipt-center" style="padding-top:12px">${receipt.showBarcode ? `<div class="receipt-bars" aria-hidden="true">${[2,1,3,1,2,1,1,3,2,1,2,3,1,1,2,1,3,2,1,2,1,3,1,2].map((width) => `<span style="width:${width * 2}px;background:#171717"></span>`).join('')}</div><p class="receipt-muted">${escape(sale.id)}</p>` : ''}<p class="receipt-muted">${escape(receipt.footerMessage)}</p><p class="receipt-muted">${escape(receipt.taxRateLabel)} &middot; Original Ref Preserved</p></div>
  </div>`
}
