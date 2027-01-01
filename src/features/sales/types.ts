export type PaymentTender = 'Cash' | 'Mobile Money' | 'Card'

export type SaleStatus =
  | 'Confirmed'
  | 'Partially Refunded'
  | 'Refunded'
  | 'Pending Sync'
  | 'Review Required'

export type SyncState = 'synced' | 'queued' | 'review'

export type StockDisposition = 'sellable' | 'damaged'

export type SalesDateFilter = 'all' | 'today' | 'yesterday' | '7days' | 'mtd' | '30days' | 'custom'

export interface SaleLineItem {
  unit?: string
  category?: string
  id: string
  productId: string
  name: string
  sku: string | null
  image: string
  quantity: number
  refundedQty: number
  unitPrice: number
  taxRatePercent: number
}

export interface RefundLineSnapshot {
  lineId: string
  name: string
  sku: string | null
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
  currency?: string
  timezone?: string
  cashierId?: string
  taxIncludedInPrice?: boolean
  postedAt?: string
  businessId?: string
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
  customerName?: string
  customerPhone?: string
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

export interface CashierShift {
  timezone?: string
  syncState?: SyncState
  syncNote?: string
  id: string
  businessId: string
  branchId: string
  branchName: string
  tillCode: string
  cashierId: string
  cashierName: string
  currency: string
  openedAt: string
  openingFloat: number
  cashSales: number
  cashRefunds: number
  nonCashSales: number
  saleCount: number
  closedAt?: string
  countedCash?: number
  closingNote?: string
}
