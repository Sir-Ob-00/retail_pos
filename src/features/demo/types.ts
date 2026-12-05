import type { InventoryState } from '../inventory/types'
import type { CashierShift, SaleRecord } from '../sales/types'
import type { PosProduct } from '../sales/context/salesContextDef'
import type { RefundSubmitPayload } from '../sales/components/RefundModal'
import type { DemoSyncState } from './sync/types'

export interface ApprovalBasketLine { productId: string; name: string; quantity: number; unitPrice: number }
export type ApprovalPayload =
  | { kind: 'refund'; saleId: string; refund: RefundSubmitPayload }
  | { kind: 'stock_adjustment'; balanceId: string; delta: number; revision: number; movementType: 'Adjusted' | 'Damaged' }
  | { kind: 'discount' | 'basket_void'; lines: ApprovalBasketLine[]; discountAmount: number }

export interface ApprovalRequest {
  id: string
  businessId: string
  branchId: string
  requestedById: string
  requestedBy: string
  requestedAt: string
  summary: string
  reason: string
  payload: ApprovalPayload
  status: 'Pending' | 'Approved' | 'Rejected' | 'Used'
  reviewedById?: string
  reviewedBy?: string
  reviewedAt?: string
  reviewNote?: string
  usedAt?: string
}

export interface CheckoutBasket {
  cashierId: string
  branchId: string
  items: { product: PosProduct; quantity: number }[]
  discountInput: string
}

export interface DemoProduct extends Omit<PosProduct, 'stock'> {
  costPrice?: number
  branchPrices?: Record<string, number>
  reorderThreshold: number
  trackStock: boolean
  status: 'Active' | 'Retired'
}

export interface StockTransfer {
  returnedQty?: number
  writtenOffQty?: number
  resolutions?: { action: 'additional' | 'return' | 'writeoff'; quantity: number; reason: string; actor: string; at: string }[]
  id: string
  productId: string
  productName: string
  sku: string
  image: string
  fromBranchId: string
  toBranchId: string
  fromBranch: string
  toBranch: string
  dispatchedQty: number
  receivedQty: number | null
  status: 'Draft' | 'Dispatched' | 'Received' | 'Shortfall'
  updatedAt: string
  actor: string
}

export interface DemoState extends InventoryState, DemoSyncState {
  categories?: import('../../app/context/workspaceDataDef').CatalogueOption[]
  units?: import('../../app/context/workspaceDataDef').CatalogueOption[]
  approvals: ApprovalRequest[]
  baskets: Record<string, CheckoutBasket>
  products: DemoProduct[]
  sales: SaleRecord[]
  shifts: CashierShift[]
  transfers: StockTransfer[]
}
