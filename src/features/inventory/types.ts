import type { UserRole } from '../auth/types'

export interface StockBalanceRow {
  unit?: string
  productId?: string
  id: string
  productName: string
  sku: string | null
  image: string
  branchId: string
  branchName: string
  onHand: number
  reorder: number
  revision: number
  initialized: boolean
}

export interface StockMovementRow {
  ref: string
  productName: string
  sku: string | null
  image: string
  branchId: string
  branchName: string
  type: 'Received' | 'Sale' | 'Return' | 'Transfer' | 'Adjusted' | 'Damaged' | 'Opening Stock' | 'Count Adjustment'
  qtyChange: number
  balanceAfter: number
  actor: string
  time: string
  sourceRef?: string
  reason?: string
}

export type StockDocumentKind = 'opening' | 'count'
export type StockDocumentStatus = 'Draft' | 'In Review' | 'Approved' | 'Posted' | 'Cancelled'

export interface StockDocumentLine {
  unit?: string
  balanceId: string
  productName: string
  sku: string | null
  image: string
  expected: number
  revision: number
  counted: number | null
}

export interface StockDocument {
  id: string
  businessId: string
  kind: StockDocumentKind
  branchId: string
  branchName: string
  reference: string
  note: string
  status: StockDocumentStatus
  lines: StockDocumentLine[]
  createdAt: string
  createdBy: string
  approvedAt?: string
  approvedBy?: string
  postedAt?: string
  postedBy?: string
  history: { action: string; actor: string; at: string }[]
}

export interface InventoryState {
  balances: StockBalanceRow[]
  movements: StockMovementRow[]
  documents: StockDocument[]
}

export interface InventoryActor {
  currency?: string
  timezone?: string
  checkoutPolicy?: { allowCashierDiscounts: boolean; maxCashierDiscountPercent: number; requireManagerVoidApproval: boolean }
  id: string
  name: string
  role: UserRole
  businessId: string
  branchIds: string[]
}

export type StockDocumentAction = 'submit' | 'approve' | 'post' | 'recount' | 'edit' | 'cancel'
