import { createContext } from 'react'

export type TillStatus = 'Online' | 'Offline' | 'Revoked'
export interface TillDevice {
  id: string
  name: string
  code: string
  receiptPrefix: string
  branchId: string
  branchName: string
  status: TillStatus
  lastSync: string
  queuedEvents: number
  ackedToday: number
  authExpiry: string
  appVersion: string
  exceptionNote?: string
}

export type CategoryType = 'Laptops' | 'Desktops' | 'Monitors' | 'Accessories'
export interface CatalogueItem {
  id: string
  name: string
  sku: string
  barcode: string
  category: CategoryType
  price: number
  branchOverridePrice?: number
  stock: number
  reorderThreshold: number
  trackStock: boolean
  status: 'Active' | 'Retired'
  image: string
}

export interface StockBalanceRow {
  id: string
  productName: string
  sku: string
  image: string
  branchId: string
  branchName: string
  onHand: number
  reorder: number
  revision: number
}

export interface StockMovementRow {
  ref: string
  productName: string
  sku: string
  image: string
  branchId: string
  branchName: string
  type: 'Received' | 'Sale' | 'Transfer' | 'Adjusted' | 'Damaged'
  qtyChange: number
  balanceAfter: number
  actor: string
  time: string
}

export type TransferStatus = 'Draft' | 'Dispatched' | 'Received' | 'Shortfall'
export interface StockTransfer {
  id: string
  productName: string
  sku: string
  image: string
  fromBranch: string
  toBranch: string
  dispatchedQty: number
  receivedQty: number | null
  status: TransferStatus
  updatedAt: string
  actor: string
}

export interface BranchRow {
  id: string
  name: string
  code: string
  city: string
  address: string
  manager: string
  tillsCount: number
  staffCount: number
  openShifts: number
  isHeadquarters: boolean
  status: 'Active' | 'Archived'
}

export type StaffRole = 'Owner' | 'Branch Manager' | 'Stockkeeper' | 'Cashier'
export type StaffStatus = 'Active' | 'Invited' | 'Revoked'
export interface StaffMember {
  id: string
  name: string
  email: string
  avatar?: string
  role: StaffRole
  branches: string[]
  mfaEnabled: boolean
  status: StaffStatus
}

export interface WorkspaceDataContextValue {
  // Tills
  tills: TillDevice[]
  enrolTill: (input: { name: string; branchId: string; branchName: string; branchCode: string }) => { till: TillDevice; token: string }
  syncTill: (tillId: string) => void
  toggleRevokeTill: (tillId: string) => TillStatus

  // Catalogue
  catalogue: CatalogueItem[]
  addProduct: (input: Omit<CatalogueItem, 'id' | 'status'>) => CatalogueItem
  updateProduct: (id: string, input: Partial<CatalogueItem>) => void
  toggleProductStatus: (id: string) => 'Active' | 'Retired'
  importSampleCsv: () => void

  // Inventory
  balances: StockBalanceRow[]
  movements: StockMovementRow[]
  postStockMovement: (input: {
    balanceId: string
    mode: 'receive' | 'adjust'
    qty: number
    reason: string
    actor: string
  }) => { ref: string; productName: string; branchName: string; newBalance: number; delta: number } | null

  // Transfers
  transfers: StockTransfer[]
  createTransfer: (input: {
    productName: string
    sku: string
    image: string
    fromBranch: string
    toBranch: string
    qty: number
    actor: string
  }) => StockTransfer
  dispatchTransfer: (id: string) => void
  receiveTransfer: (id: string, acceptedQty: number) => { isShortfall: boolean; shortfall: number }
  resolveShortfall: (id: string) => void

  // Branches
  branches: BranchRow[]
  planMaxShops: number
  addBranch: (input: { name: string; code: string; city: string; address: string; manager: string }) => BranchRow
  updateBranch: (id: string, input: Partial<BranchRow>) => void
  toggleArchiveBranch: (id: string) => { ok: boolean; message: string }

  // Staff
  staff: StaffMember[]
  inviteStaff: (input: { name: string; email: string; role: StaffRole; branches: string[] }) => StaffMember
  toggleRevokeStaff: (id: string) => StaffStatus | null
}

export const WorkspaceDataContext = createContext<WorkspaceDataContextValue | null>(null)
