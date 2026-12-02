import { printHtmlDocument } from '../../../shared/lib/exportUtils'
import { formatMoney } from '../data/mockSales'
import type { SaleRecord } from '../types'

export function printSaleReceipt(sale: SaleRecord, currency: string) {
  const money = (amount: number) => `${currency} ${formatMoney(amount)}`
  const linesHtml = sale.lines
    .map(
      (line) => `
      <tr>
        <td>
          <div class="bold">${line.name}</div>
          <div class="muted">${line.quantity} × ${money(line.unitPrice)}</div>
        </td>
        <td class="right bold">${money(line.quantity * line.unitPrice)}</td>
      </tr>`,
    )
    .join('')

  const refundHtml =
    sale.refundedAmount > 0
      ? `<div class="divider"></div>
         <div style="display:flex;justify-content:space-between;color:#be123c;font-weight:700;">
           <span>Refunded</span>
           <span>-${money(sale.refundedAmount)}</span>
         </div>`
      : ''

  const body = `
    <div class="receipt">
      <div style="text-align:center;margin-bottom:10px;">
        <h2 style="font-size:16px;">${sale.branchName}</h2>
        <div class="muted">${sale.tillName} (${sale.tillCode})</div>
        <div class="muted">${sale.dateLabel} · ${sale.time}</div>
      </div>
      <div class="divider"></div>
      <div style="display:flex;justify-content:space-between;">
        <span>Receipt:</span><span class="bold">${sale.id}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span>Cashier:</span><span>${sale.cashierName}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span>Payment:</span><span>${sale.tender}</span>
      </div>
      ${sale.reprintCount > 0 ? `<div style="text-align:center;margin-top:6px;font-weight:700;">*** REPRINT COPY #${sale.reprintCount} ***</div>` : ''}
      <div class="divider"></div>
      <table>
        <thead>
          <tr><th>Item</th><th class="right">Amount</th></tr>
        </thead>
        <tbody>${linesHtml}</tbody>
      </table>
      <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
      ${sale.discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Discount</span><span>-${money(sale.discountAmount)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;"><span>Tax</span><span>${money(sale.taxAmount)}</span></div>
      <div class="divider"></div>
      <div style="display:flex;justify-content:space-between;font-size:14px;" class="bold">
        <span>TOTAL</span>
        <span>${money(sale.totalAmount)}</span>
      </div>
      ${refundHtml}
      <div class="divider"></div>
      <div style="text-align:center;" class="muted">Thank you for shopping with us!</div>
    </div>
  `
  printHtmlDocument(`Receipt ${sale.id}`, body)
}
