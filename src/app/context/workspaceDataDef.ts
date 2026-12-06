import { createContext } from 'react'
import type {
  MerchantFeatureFlags,
  PaymentGatewayConfig,
  PlatformAdminMember,
  PlatformAdminRole,
  PlatformTerminalRecord,
  PlatformTransaction,
  PlatformUserAccount,
} from '../../features/platform/data/platformOperations'
import type {
  AppNotification,
  NotificationCategory,
  NotificationScope,
  NotificationSettings,
} from '../../features/notifications/data/initialNotifications'
import type {
  AnnouncementAudience,
  AnnouncementStatus,
  GlobalPosConfig,
  PlatformAnnouncement,
  PlatformApiKey,
  PlatformBackupSnapshot,
  PlatformCoupon,
  PlatformIntegrationRecord,
  SecurityAlertRecord,
  SecurityAlertStatus,
  WebhookLogRecord,
} from '../../features/platform/data/platformAdvanced'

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

export type CategoryType = string
export interface CatalogueOption {
  id: string
  name: string
  status: 'Active' | 'Archived'
  description?: string
  color?: string
}
export type CatalogueOptionKind = 'categories' | 'units'
export interface CatalogueItem {
  id: string
  name: string
  sku: string
  barcode: string
  category: CategoryType
  unit?: string
  price: number
  costPrice?: number
  branchOverridePrice?: number
  branchPrices?: Record<string, number>
  stock: number
  reorderThreshold: number
  trackStock: boolean
  status: 'Active' | 'Retired'
  image: string
}

export interface StockBalanceRow {
  unit?: string
  id: string
  productId?: string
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
  type: 'Received' | 'Sale' | 'Refund' | 'Transfer' | 'Adjusted' | 'Damaged' | 'Opening Stock' | 'Stock Count'
  qtyChange: number
  balanceAfter: number
  actor: string
  time: string
  note?: string
}

export interface DeliveryLine {
  unit?: string
  productId: string
  productName: string
  sku: string
  image: string
  quantity: number
  unitCost: number
  lineTotal: number
}

export interface StockDelivery {
  currency?: string
  id: string
  supplier: string
  deliveryReference: string
  branchId: string
  branchName: string
  receivedBy: string
  receivedAt: string
  notes: string
  lines: DeliveryLine[]
  totalUnits: number
  totalCost: number
  status: 'Posted'
}

export type TransferStatus = 'Draft' | 'Dispatched' | 'Received' | 'Shortfall'
export interface StockTransfer {
  productId?: string
  returnedQty?: number
  writtenOffQty?: number
  resolutions?: { action: 'additional' | 'return' | 'writeoff'; quantity: number; reason: string; actor: string; at: string }[]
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

export interface BranchArchiveBlocker {
  kind: 'open_shift' | 'unresolved_transfer' | 'pending_till_sync'
  label: string
  detail: string
  resolveHref: string
}

export type StaffRole = 'Owner' | 'Sales Person' | 'Cashier' | 'Branch Manager' | 'Stockkeeper'
export type StaffStatus = 'Active' | 'Invited' | 'Expired' | 'Revoked'
export interface StaffMember {
  business?: import('../../features/auth/types').BusinessMembership
  id: string
  name: string
  email: string
  avatar?: string
  role: StaffRole
  branches: string[]
  mfaEnabled: boolean
  status: StaffStatus
  invitedAt?: string
  expiresAt?: string
  acceptedAt?: string
}

export interface CustomerRecord {
  id: string
  name: string
  phone?: string
  email?: string
  company?: string
  notes?: string
  createdAt: string
}

export type ExpenseCategory =
  | 'Rent'
  | 'Utilities & Internet'
  | 'Staff Salaries'
  | 'Delivery & Logistics'
  | 'Marketing'
  | 'Shop Maintenance'
  | 'Other'

export type ExpenseStatus = 'Paid' | 'Unpaid' | 'Recurring'

export interface ExpenseRecord {
  id: string
  title: string
  category: ExpenseCategory
  branchId: string
  branchName: string
  vendor: string
  amount: number
  date: string
  paymentMethod: 'Cash' | 'Mobile Money' | 'Card' | 'Bank Transfer'
  status: ExpenseStatus
  reference?: string
  notes?: string
  createdBy: string
}

export type SupplierPaymentMethod = 'Bank Transfer' | 'Mobile Money' | 'Cash' | 'Cheque'

export interface SupplierPaymentRecord {
  id: string
  amount: number
  method: SupplierPaymentMethod
  reference?: string
  recordedBy: string
  recordedAt: string
}

export interface SupplierRecord {
  id: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  paymentTerms: string
  outstandingBalance: number
  notes?: string
  createdAt: string
  payments?: SupplierPaymentRecord[]
}

export type SubscriptionPlanId = 'starter' | 'growth' | 'enterprise' | (string & {})
export type SubscriptionStatus =
  | 'Trial'
  | 'Active'
  | 'Past Due'
  | 'Grace Period'
  | 'Suspended'
  | 'Cancelled'

export interface SubscriptionPlan {
  id: SubscriptionPlanId
  name: string
  monthlyPrice: number
  maxShops: number
  maxTills: number
  maxStaff: number
  features: string[]
}

export interface BillingInvoice {
  id: string
  date: string
  plan: string
  amount: number
  status: 'Paid' | 'Past Due' | 'Void'
}

export interface SubscriptionState {
  planId: SubscriptionPlanId
  billingCycle: 'monthly' | 'annual'
  status: SubscriptionStatus
  trialEndsAt: string
  graceEndsAt: string
  nextBillingDate: string
  statusReason?: string
  invoices: BillingInvoice[]
}

export type AuditCategory =
  | 'Catalogue'
  | 'Stock'
  | 'Sales'
  | 'Shifts'
  | 'Staff'
  | 'Branches'
  | 'Subscription'
  | 'Exceptions'
  | 'Platform'

export interface AuditEntry {
  branchId?: string
  id: string
  timestamp: string
  category: AuditCategory
  action: string
  summary: string
  actor: string
  role: string
  branchName: string
  entityRef: string
  details?: string
}

export type ExceptionType =
  | 'Disputed Sale'
  | 'Negative Stock'
  | 'Manual Adjustment'
  | 'Sync Failure'

export type ExceptionStatus = 'Open' | 'Under Review' | 'Resolved' | 'Dismissed'

export interface ExceptionItem {
  branchId?: string
  relatedId?: string
  actionPath?: string
  history?: { status: ExceptionStatus; note: string; actor: string; at: string; outcome?: string }[]
  id: string
  type: ExceptionType
  severity: 'High' | 'Medium' | 'Low'
  status: ExceptionStatus
  branchName: string
  referenceId: string
  summary: string
  details: string
  createdAt: string
  reportedBy: string
  decisionNote?: string
  resolvedBy?: string
  resolvedAt?: string
}

export interface PlatformBusinessAccount {
  id: string
  name: string
  slug: string
  ownerName: string
  ownerEmail: string
  country: string
  currency: string
  planId: SubscriptionPlanId
  billingCycle?: 'monthly' | 'annual'
  status: SubscriptionStatus
  activeShops: number
  maxShops: number
  activeTills: number
  maxTills?: number
  activeStaff?: number
  maxStaff?: number
  onlineTills: number
  pendingSyncEvents: number
  mrr: number
  createdAt: string
  renewalDate?: string
  trialEndsAt?: string
  lastActivityAt: string
  healthStatus: 'Healthy' | 'Degraded' | 'Critical'
}

export type PlatformInvoiceStatus = 'Paid' | 'Pending' | 'Past Due' | 'Void'

export interface PlatformInvoice {
  id: string
  businessId: string
  businessName: string
  planId: SubscriptionPlanId
  billingCycle: 'monthly' | 'annual'
  amount: number
  currency: string
  issuedAt: string
  dueAt: string
  paidAt?: string
  status: PlatformInvoiceStatus
  paymentMethod?: string
  notes?: string
}

export interface PlatformSettings {
  allowSelfServeSignups: boolean
  autoGracePeriodDays: number
  enforceOwnerMfa: boolean
  maintenanceBanner: string
}

export interface SupportAccessSession {
  id: string
  businessId: string
  businessName: string
  grantedBy: string
  reason: string
  startedAt: string
  expiresAt: string
  durationMinutes: number
  status: 'Active' | 'Expired' | 'Revoked'
}

export interface WorkspaceDataContextValue {
  // Tills
  tills: TillDevice[]
  enrolTill: (input: { name: string; branchId: string; branchName: string; branchCode: string }) => { till: TillDevice; token: string }
  syncTill: (tillId: string) => void
  toggleRevokeTill: (tillId: string) => TillStatus

  // Catalogue
  catalogue: CatalogueItem[]
  catalogueCategories: CatalogueOption[]
  productUnits: CatalogueOption[]
  saveCatalogueOption: (
    kind: CatalogueOptionKind,
    name: string,
    id?: string,
    meta?: { description?: string; color?: string },
  ) => void
  toggleCatalogueOption: (kind: CatalogueOptionKind, id: string) => void
  deleteCatalogueOption: (kind: CatalogueOptionKind, id: string) => void
  addProduct: (
    input: Omit<CatalogueItem, 'id' | 'status'> & {
      openingStockByBranch?: Record<string, number>
    },
  ) => CatalogueItem
  updateProduct: (id: string, input: Partial<CatalogueItem>) => void
  toggleProductStatus: (id: string) => 'Active' | 'Retired'
  deleteProduct: (id: string) => void
  importSampleCsv: () => void
  importProductsBatch: (items: Omit<CatalogueItem, 'id' | 'status'>[], mode?: 'create' | 'update') => CatalogueItem[]

  // Inventory & Deliveries
  balances: StockBalanceRow[]
  movements: StockMovementRow[]
  deliveries: StockDelivery[]
  receiveDelivery: (input: {
    supplier: string
    deliveryReference: string
    branchId: string
    branchName: string
    notes: string
    actor: string
    lines: { productId: string; quantity: number; unitCost: number }[]
  }) => StockDelivery
  postStockMovement: (input: {
    balanceId: string
    mode: 'receive' | 'adjust'
    qty: number
    reason: string
    actor: string
  }) => { ref: string; productName: string; branchName: string; newBalance: number; delta: number; pendingApproval?: boolean } | null
  reconcileStockCount: (input: {
    entries: { balanceId: string; counted: number }[]
    note: string
  }) => {
    ref: string
    countedItems: number
    matchedItems: number
    adjustedItems: number
    pendingApproval: boolean
  }

  // Transfers
  transfers: StockTransfer[]
  createTransfer: (input: {
    productId: string
    fromBranchId: string
    toBranchId: string
    quantity: number
  }) => StockTransfer
  dispatchTransfer: (id: string) => void
  receiveTransfer: (id: string, acceptedQty: number) => { isShortfall: boolean; shortfall: number }
  resolveShortfall: (id: string, action?: 'additional' | 'return' | 'writeoff', quantity?: number, reason?: string) => void

  // Branches
  branches: BranchRow[]
  planMaxShops: number
  planMaxTills: number
  planMaxStaff: number
  getBranchArchiveBlockers: (branchId: string) => BranchArchiveBlocker[]
  addBranch: (input: {
    name: string
    code: string
    city: string
    address: string
    manager: string
    isHeadquarters?: boolean
  }) => BranchRow
  updateBranch: (id: string, input: Partial<BranchRow>) => void
  toggleArchiveBranch: (id: string) => { ok: boolean; message: string; blockers?: BranchArchiveBlocker[] }

  // Staff
  staff: StaffMember[]
  addStaff: (input: {
    name: string
    email: string
    role: StaffRole
    branches: string[]
    mfaEnabled?: boolean
  }) => StaffMember
  inviteStaff: (input: { name: string; email: string; role: StaffRole; branches: string[] }) => StaffMember
  updateStaff: (id: string, input: { name: string; role: StaffRole; branches: string[]; mfaEnabled: boolean }) => void
  resendStaffInvite: (id: string) => void
  acceptStaffInvite: (id: string, name?: string) => StaffMember
  toggleRevokeStaff: (id: string) => StaffStatus | null

  // Customers
  customers: CustomerRecord[]
  addCustomer: (input: Omit<CustomerRecord, 'id' | 'createdAt'>) => CustomerRecord
  updateCustomer: (id: string, input: Partial<Omit<CustomerRecord, 'id' | 'createdAt'>>) => void
  upsertCustomerFromSale: (name: string, phone?: string) => CustomerRecord

  // Expenses
  expenses: ExpenseRecord[]
  addExpense: (input: Omit<ExpenseRecord, 'id'>) => ExpenseRecord
  updateExpense: (id: string, input: Partial<Omit<ExpenseRecord, 'id'>>) => void
  markExpensePaid: (id: string) => void
  deleteExpense: (id: string) => { ok: boolean; message: string }

  // Suppliers
  suppliers: SupplierRecord[]
  addSupplier: (input: Omit<SupplierRecord, 'id' | 'createdAt' | 'payments'>) => SupplierRecord
  updateSupplier: (id: string, input: Partial<Omit<SupplierRecord, 'id' | 'createdAt' | 'payments'>>) => void
  deleteSupplier: (id: string) => { ok: boolean; message: string }
  recordSupplierPayment: (
    id: string,
    amount: number,
    reference?: string,
    method?: SupplierPaymentMethod,
  ) => { ok: boolean; message: string; payment?: SupplierPaymentRecord }

  // Subscription Lifecycle
  plans: SubscriptionPlan[]
  subscription: SubscriptionState
  currentPlan: SubscriptionPlan
  isCheckoutBlocked: boolean
  isCreationBlocked: boolean
  setSubscriptionPlan: (planId: SubscriptionPlanId) => { ok: boolean; message: string }
  setSubscriptionBillingCycle: (cycle: 'monthly' | 'annual') => void
  setSubscriptionStatus: (status: SubscriptionStatus, reason?: string) => void
  upgradeSubscriptionWithInvoice: (input: {
    planId: SubscriptionPlanId
    billingCycle: 'monthly' | 'annual'
    paymentMethod: 'Card' | 'Mobile Money' | 'Bank Transfer'
    paymentReference?: string
  }) => { ok: boolean; message: string; invoiceId?: string }

  // Audit & Exceptions
  auditLogs: AuditEntry[]
  logAudit: (entry: Omit<AuditEntry, 'id' | 'timestamp' | 'actor' | 'role'> & { actor?: string; role?: string }) => void
  exceptions: ExceptionItem[]
  addException: (item: Omit<ExceptionItem, 'id' | 'createdAt' | 'status'>) => ExceptionItem
  resolveException: (id: string, decision: ExceptionStatus, note: string, outcome?: string) => void

  // Platform Operator Console
  platformBusinesses: PlatformBusinessAccount[]
  platformInvoices: PlatformInvoice[]
  platformSettings: PlatformSettings
  platformTransactions: PlatformTransaction[]
  platformUsers: PlatformUserAccount[]
  platformAdmins: PlatformAdminMember[]
  platformTerminals: PlatformTerminalRecord[]
  paymentGateways: PaymentGatewayConfig[]
  merchantFeatureFlags: Record<string, MerchantFeatureFlags>
  securityAlerts: SecurityAlertRecord[]
  announcements: PlatformAnnouncement[]
  apiKeys: PlatformApiKey[]
  webhookLogs: WebhookLogRecord[]
  integrations: PlatformIntegrationRecord[]
  coupons: PlatformCoupon[]
  backups: PlatformBackupSnapshot[]
  globalPosConfig: GlobalPosConfig
  supportSessions: SupportAccessSession[]
  flagPlatformTransaction: (txId: string, flag: boolean, reason?: string) => void
  settlePlatformTransaction: (txId: string) => void
  togglePlatformUserStatus: (userId: string) => void
  addPlatformAdmin: (input: {
    name: string
    email: string
    phone?: string
    role: PlatformAdminRole
    department: string
    mfaEnabled: boolean
    status?: 'Active' | 'Invited'
  }) => PlatformAdminMember
  updatePlatformAdmin: (
    id: string,
    patch: Partial<Pick<PlatformAdminMember, 'name' | 'email' | 'phone' | 'role' | 'department' | 'mfaEnabled'>>,
  ) => void
  togglePlatformAdminStatus: (id: string) => void
  resendPlatformAdminInvite: (id: string) => void
  syncPlatformTerminal: (terminalId: string) => void
  togglePlatformTerminalRevoke: (terminalId: string) => void
  togglePaymentGateway: (gatewayId: string) => void
  updateMerchantFeatureFlags: (businessId: string, patch: Partial<MerchantFeatureFlags>) => void
  updateSecurityAlertStatus: (alertId: string, status: SecurityAlertStatus, note?: string) => void
  createAnnouncement: (input: {
    title: string
    message: string
    category: PlatformAnnouncement['category']
    audience: AnnouncementAudience
    channels: PlatformAnnouncement['channels']
    status: AnnouncementStatus
    publishedAt?: string
  }) => PlatformAnnouncement
  publishScheduledAnnouncement: (id: string) => void
  toggleAnnouncementArchive: (id: string) => void
  createApiKey: (input: {
    name: string
    businessId: string
    scopes: string[]
    rateLimitPerMin: number
  }) => { keyRecord: PlatformApiKey; fullSecret: string }
  revokeApiKey: (id: string) => void
  retryWebhookDelivery: (id: string) => void
  toggleIntegration: (id: string) => void
  createCoupon: (input: Omit<PlatformCoupon, 'id' | 'usedCount'>) => PlatformCoupon
  toggleCouponActive: (id: string) => void
  triggerManualBackup: (label?: string) => PlatformBackupSnapshot
  updateGlobalPosConfig: (patch: Partial<GlobalPosConfig>) => void
  onboardPlatformBusiness: (input: {
    name: string
    slug: string
    ownerName: string
    ownerEmail: string
    country: string
    currency: string
    planId: SubscriptionPlanId
    billingCycle?: 'monthly' | 'annual'
    trialDays?: number
    status: 'Trial' | 'Active'
    hqBranchName: string
    hqBranchCode: string
    hqCity: string
  }) => PlatformBusinessAccount
  updatePlatformBusiness: (
    id: string,
    patch: Partial<
      Pick<
        PlatformBusinessAccount,
        'planId' | 'billingCycle' | 'status' | 'healthStatus' | 'maxShops' | 'maxTills' | 'maxStaff' | 'renewalDate'
      >
    >,
    reason: string,
  ) => void
  issuePlatformInvoice: (input: {
    businessId: string
    planId: SubscriptionPlanId
    billingCycle: 'monthly' | 'annual'
    amount: number
    dueAt: string
    status: 'Paid' | 'Pending' | 'Past Due'
    paymentMethod?: string
    notes?: string
  }) => PlatformInvoice
  markPlatformInvoicePaid: (invoiceId: string) => void
  voidPlatformInvoice: (invoiceId: string, reason: string) => void
  sendInvoiceReminder: (invoiceId: string) => void
  extendPlatformTrial: (businessId: string, days: number, reason: string) => void
  createSubscriptionPlan: (
    input: {
      name: string
      monthlyPrice: number
      maxShops: number
      maxTills: number
      maxStaff: number
      features: string[]
    },
    reason: string,
  ) => SubscriptionPlan
  updateSubscriptionPlanConfig: (
    planId: SubscriptionPlanId,
    patch: Partial<Omit<SubscriptionPlan, 'id'>>,
    reason: string,
  ) => void
  updatePlatformSettings: (patch: Partial<PlatformSettings>) => void
  startSupportAccess: (businessId: string, durationMinutes: number, reason: string) => SupportAccessSession
  revokeSupportAccess: (sessionId: string) => void

  // Notifications
  notifications: AppNotification[]
  notificationSettings: NotificationSettings
  markNotificationRead: (id: string, read?: boolean) => void
  markAllNotificationsRead: (scope: NotificationScope, ids?: string[]) => void
  toggleNotificationArchive: (id: string) => void
  archiveReadNotifications: (scope: NotificationScope, ids?: string[]) => number
  toggleNotificationPin: (id: string) => void
  deleteNotification: (id: string) => void
  clearArchivedNotifications: (scope: NotificationScope, ids?: string[]) => void
  updateNotificationPreference: (
    scope: NotificationScope,
    category: NotificationCategory,
    channel: 'inApp' | 'email' | 'sms',
    value: boolean,
  ) => void
  updateNotificationSettings: (
    patch: Partial<Pick<NotificationSettings, 'digestFrequency' | 'quietHoursEnabled' | 'quietHoursRange'>>,
  ) => void
  resetNotificationPreferences: (scope: NotificationScope) => void

  // Demo Persistence
  resetDemoData: () => void
}

export const WorkspaceDataContext = createContext<WorkspaceDataContextValue | null>(null)
