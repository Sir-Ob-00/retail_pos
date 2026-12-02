export type PaymentTender = 'Cash' | 'Mobile Money' | 'Card'

export type SaleStatus =
  | 'Confirmed'
  | 'Partially Refunded'
  | 'Refunded'
  | 'Pending Sync'
  | 'Review Required'

export type SyncState = 'synced' | 'queued' | 'review'

export type StockDisposition = 'sellable' | 'damaged'

export type SalesDateFilter = 'all' | 'today' | 'yesterday' | '7days'

export interface SaleLineItem {
  id: string
  productId: string
  name: string
  sku: string
  image: string
  quantity: number
  refundedQty: number
  unitPrice: number
  taxRatePercent: number
}

export interface RefundLineSnapshot {
  lineId: string
  name: string
  sku: string
  quantity: number
  amount: number
}

export interface SaleRefundRecord {
  id: string
  refundedAt: string
  actorName: string
  reason: string
  disposition: StockDisposition
  items: RefundLineSnapshot[]
  totalRefunded: number
}

export interface SaleRecord {
  id: string
  saleUuid: string
  branchId: string
  branchName: string
  branchCode: string
  tillName: string
  tillCode: string
  shiftId: string
  cashierName: string
  cashierAvatar: string
  date: string
  dateLabel: string
  time: string
  dateGroup: 'today' | 'yesterday' | '7days'
  tender: PaymentTender
  amountTendered: number
  changeGiven: number
  subtotal: number
  discountAmount: number
  taxAmount: number
  totalAmount: number
  refundedAmount: number
  status: SaleStatus
  syncState: SyncState
  syncedAt?: string
  reviewNote?: string
  reprintCount: number
  lines: SaleLineItem[]
  refunds: SaleRefundRecord[]
}
