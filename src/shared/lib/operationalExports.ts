import { saleDate } from '../../features/demo/lib/reporting'
import type { SaleRecord } from '../../features/sales/types'
import type { StockBalanceRow, StockMovementRow } from '../../app/context/workspaceDataDef'

export function paymentExportRows(sales: SaleRecord[], currency: string, timezone = 'Africa/Accra') {
  return [['Receipt', 'Posted at', 'Business date', 'Branch', 'Till', 'Shift', 'Cashier', 'Tender', 'Currency', 'Payment amount', 'Amount tendered', 'Change', 'Status', 'Sync state'],
    ...sales.map((s) => [s.id, s.postedAt || '', saleDate(s, timezone), s.branchName, s.tillCode, s.shiftId, s.cashierName, s.tender, s.currency || currency, s.totalAmount, s.amountTendered, s.changeGiven, s.status, s.syncState])]
}

export function refundExportRows(refunds: { sale: SaleRecord; refund: SaleRecord['refunds'][number]; date: string }[], currency: string) {
  return [['Refund', 'Receipt', 'Refunded at', 'Business date', 'Branch', 'Till', 'Original tender', 'Currency', 'Refund amount', 'Actor', 'Reason', 'Disposition', 'Items', 'Sale sync state'],
    ...refunds.map(({ sale, refund: r, date }) => [r.id, sale.id, r.refundedAt, date, sale.branchName, sale.tillCode, sale.tender, sale.currency || currency, r.totalRefunded, r.actorName, r.reason, r.disposition, r.items.map((i) => `${i.sku}: ${i.quantity}`).join('; '), sale.syncState])]
}

export function balanceExportRows(balances: StockBalanceRow[]) {
  return [['Balance ID', 'Branch', 'SKU', 'Product', 'Selling unit', 'On hand', 'Reorder threshold', 'Status', 'Revision'],
    ...balances.map((b) => [b.id, b.branchName, b.sku, b.productName, b.unit || 'Each', b.onHand, b.reorder, b.onHand < 0 ? 'Negative' : b.onHand <= b.reorder ? 'Low Stock' : 'Healthy', b.revision])]
}

export function movementExportRows(movements: StockMovementRow[]) {
  return [['Reference', 'Recorded time', 'Branch', 'SKU', 'Product', 'Type', 'Quantity change', 'Balance after', 'Actor', 'Reason / note'],
    ...movements.map((m) => [m.ref, m.time, m.branchName, m.sku, m.productName, m.type, m.qtyChange, m.balanceAfter, m.actor, m.note || ''])]
}
