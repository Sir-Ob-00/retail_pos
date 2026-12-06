import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../../features/auth/context/useAuth'
import { ROLE_LABELS } from '../../features/auth/lib/permissions'
import { expireSupportSessions } from '../../features/platform/lib/supportAccess'
import {
  DEFAULT_MERCHANT_FLAGS,
  INITIAL_PAYMENT_GATEWAYS,
  INITIAL_PLATFORM_ADMINS,
  INITIAL_PLATFORM_TERMINALS,
  INITIAL_PLATFORM_TRANSACTIONS,
  INITIAL_PLATFORM_USERS,
  type MerchantFeatureFlags,
  type PaymentGatewayConfig,
  type PlatformAdminMember,
  type PlatformTerminalRecord,
  type PlatformTransaction,
  type PlatformUserAccount,
} from '../../features/platform/data/platformOperations'
import {
  INITIAL_NOTIFICATION_SETTINGS,
  INITIAL_NOTIFICATIONS,
  type AppNotification,
  type NotificationSettings,
} from '../../features/notifications/data/initialNotifications'
import {
  INITIAL_ANNOUNCEMENTS,
  INITIAL_API_KEYS,
  INITIAL_BACKUPS,
  INITIAL_COUPONS,
  INITIAL_GLOBAL_POS_CONFIG,
  INITIAL_INTEGRATIONS,
  INITIAL_SECURITY_ALERTS,
  INITIAL_WEBHOOK_LOGS,
  type GlobalPosConfig,
  type PlatformAnnouncement,
  type PlatformApiKey,
  type PlatformBackupSnapshot,
  type PlatformCoupon,
  type PlatformIntegrationRecord,
  type SecurityAlertRecord,
  type WebhookLogRecord,
} from '../../features/platform/data/platformAdvanced'
import { acceptStaffInvitation, expireStaffInvites, STAFF_CHANGED } from '../../features/staff/lib/staffAccess'
import { advanceSubscription, checkoutBlocked, expansionBlocked, planLimitError, requireExpansion, selectSubscriptionStatus } from '../../features/subscriptions/lib/lifecycle'
import { computeNextBillingDate, generateNextInvoiceId, getBilledTotal } from '../../features/subscriptions/lib/subscriptionHelpers'
import { canReadAudit, decideException, demoAuditEntries, liveExceptions } from '../../features/audit/lib/reviews'
import { requestApproval } from '../../features/demo/lib/approvals'
import { canApproveStock, canEditStock, postManualStockMovement, validStockQuantity } from '../../features/inventory/context/stockLedger'
import { requireCapability } from '../../features/auth/lib/permissions'
import { branchArchiveBlockers, canonicalBranchId } from '../../features/branches/lib/archive'
import { advanceTransfer, createTransfer as createLiveTransfer, saveProduct } from '../../features/demo/lib/operations'
import { catalogueOptions, deleteOption, saveOption, toggleOption, validateProductOptions } from '../../features/catalogue/lib/options'
import { useDemo } from '../../features/demo/context/useDemo'
import { DEMO_STORAGE_KEY } from '../../features/demo/sync/persistence'
import { PRODUCT_IMAGES, STAFF_AVATARS } from '../../shared/lib/productImages'
import {
  WorkspaceDataContext,
  type AuditEntry,
  type BranchArchiveBlocker,
  type BranchRow,
  type CatalogueItem,
  type CustomerRecord,
  type DeliveryLine,
  type ExceptionItem,
  type ExceptionStatus,
  type ExpenseRecord,
  type PlatformBusinessAccount,
  type PlatformInvoice,
  type PlatformSettings,
  type StaffMember,
  type StaffStatus,
  type StockBalanceRow,
  type StockDelivery,
  type StockMovementRow,
  type StockTransfer,
  type SubscriptionPlan,
  type SubscriptionState,
  type SubscriptionStatus,
  type SupplierPaymentMethod,
  type SupplierPaymentRecord,
  type SupplierRecord,
  type SupportAccessSession,
  type TillDevice,
  type TillStatus,
  type WorkspaceDataContextValue,
} from './workspaceDataDef'

const WORKSPACE_STORAGE_KEY = 'retail_pos.workspace.v1'

const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 450,
    maxShops: 1,
    maxTills: 2,
    maxStaff: 5,
    features: ['1 active shop', 'Up to 5 staff accounts', 'POS checkout & offline sync', 'Daily CSV exports'],
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPrice: 1150,
    maxShops: 3,
    maxTills: 8,
    maxStaff: 15,
    features: ['Up to 3 active shops', 'Up to 15 staff accounts', 'Inter-branch stock transfers', 'Consolidated sales & expense reports'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPrice: 2800,
    maxShops: 10,
    maxTills: 30,
    maxStaff: 60,
    features: ['Up to 10 active shops', 'Up to 60 staff accounts', 'Priority support & SLA', 'Extended audit log retention'],
  },
]

const INITIAL_TILLS: TillDevice[] = [
  {
    id: 'till_01',
    name: 'Front Counter 1',
    code: 'OSU-TILL-01',
    receiptPrefix: 'OSU01',
    branchId: 'br_osu_01',
    branchName: 'Osu Flagship Store',
    status: 'Online',
    lastSync: '2 mins ago',
    queuedEvents: 0,
    ackedToday: 42,
    authExpiry: '2027-04-12',
    appVersion: 'v2.4.1',
  },
  {
    id: 'till_02',
    name: 'Front Counter 2',
    code: 'OSU-TILL-02',
    receiptPrefix: 'OSU02',
    branchId: 'br_osu_01',
    branchName: 'Osu Flagship Store',
    status: 'Online',
    lastSync: '5 mins ago',
    queuedEvents: 0,
    ackedToday: 31,
    authExpiry: '2027-04-12',
    appVersion: 'v2.4.1',
  },
  {
    id: 'till_03',
    name: 'Airport Kiosk 1',
    code: 'AIR-TILL-01',
    receiptPrefix: 'AIR01',
    branchId: 'br_airport_02',
    branchName: 'Airport City Mall',
    status: 'Offline',
    lastSync: '48 mins ago',
    queuedEvents: 6,
    ackedToday: 18,
    authExpiry: '2027-02-28',
    appVersion: 'v2.4.0',
    exceptionNote: '6 offline receipts queued — reconnect till to sync.',
  },
  {
    id: 'till_04',
    name: 'Service Desk Till',
    code: 'OSU-TILL-03',
    receiptPrefix: 'OSU03',
    branchId: 'br_osu_01',
    branchName: 'Osu Flagship Store',
    status: 'Revoked',
    lastSync: '14 days ago',
    queuedEvents: 0,
    ackedToday: 0,
    authExpiry: 'Revoked',
    appVersion: 'v2.3.8',
  },
]

const INITIAL_DELIVERIES: StockDelivery[] = [
  {
    id: 'GRN-2026-0040',
    supplier: 'Accra Tech Distributors Ltd',
    deliveryReference: 'DN-ATD-8821',
    branchId: 'br_osu_01',
    branchName: 'Osu Flagship Store',
    receivedBy: 'Yaw Boateng',
    receivedAt: '2026-12-01T10:15:00Z',
    notes: 'Q4 laptop and monitor replenishment — all seals intact.',
    lines: [
      {
        productId: 'p1',
        productName: 'MacBook Pro 14" M3 (16GB / 512GB)',
        sku: 'LPT-MBP14-M3',
        image: PRODUCT_IMAGES.macbook,
        quantity: 6,
        unitCost: 14800,
        lineTotal: 88800,
      },
      {
        productId: 'p9',
        productName: 'Dell UltraSharp 27" 4K USB-C Hub',
        sku: 'MON-DL27-4K',
        image: PRODUCT_IMAGES.monitor4k,
        quantity: 8,
        unitCost: 5400,
        lineTotal: 43200,
      },
    ],
    totalUnits: 14,
    totalCost: 132000,
    status: 'Posted',
  },
  {
    id: 'GRN-2026-0039',
    supplier: 'West Africa IT Supply Co.',
    deliveryReference: 'DN-WAIS-4409',
    branchId: 'br_airport_02',
    branchName: 'Airport City Mall',
    receivedBy: 'Ama Osei',
    receivedAt: '2026-11-30T14:40:00Z',
    notes: 'Accessories restock for Airport City showroom.',
    lines: [
      {
        productId: 'p12',
        productName: 'Logitech MX Master 3S Wireless Mouse',
        sku: 'ACC-MX3S-MS',
        image: PRODUCT_IMAGES.mouse,
        quantity: 20,
        unitCost: 1120,
        lineTotal: 22400,
      },
      {
        productId: 'p13',
        productName: 'Samsung 990 PRO 2TB NVMe M.2 SSD',
        sku: 'ACC-990P-2TB',
        image: PRODUCT_IMAGES.nvmeSsd,
        quantity: 12,
        unitCost: 2250,
        lineTotal: 27000,
      },
    ],
    totalUnits: 32,
    totalCost: 49400,
    status: 'Posted',
  },
]

const INITIAL_TRANSFERS: StockTransfer[] = [
  {
    id: 'TRF-2026-089',
    productName: 'MacBook Pro 14" M3 (16GB / 512GB)',
    sku: 'LPT-MBP14-M3',
    image: PRODUCT_IMAGES.macbook,
    fromBranch: 'Osu Flagship Store',
    toBranch: 'Airport City Mall',
    dispatchedQty: 4,
    receivedQty: null,
    status: 'Dispatched',
    updatedAt: 'Today, 09:40',
    actor: 'Yaw Boateng',
  },
  {
    id: 'TRF-2026-088',
    productName: 'Logitech MX Master 3S Wireless Mouse',
    sku: 'ACC-MX3S-MS',
    image: PRODUCT_IMAGES.mouse,
    fromBranch: 'Osu Flagship Store',
    toBranch: 'Airport City Mall',
    dispatchedQty: 10,
    receivedQty: 8,
    status: 'Shortfall',
    updatedAt: 'Yesterday, 17:15',
    actor: 'Ama Osei',
  },
  {
    id: 'TRF-2026-087',
    productName: 'Dell UltraSharp 27" 4K USB-C Hub',
    sku: 'MON-DL27-4K',
    image: PRODUCT_IMAGES.monitor4k,
    fromBranch: 'Osu Flagship Store',
    toBranch: 'Airport City Mall',
    dispatchedQty: 6,
    receivedQty: 6,
    status: 'Received',
    updatedAt: '29 Nov, 14:10',
    actor: 'Kwame Asante',
  },
]

const INITIAL_BRANCHES: BranchRow[] = [
  {
    id: 'br_osu_01',
    name: 'Osu Flagship Store',
    code: 'OSU-01',
    city: 'Accra',
    address: '14 Oxford Street, Osu',
    manager: 'Ama Osei',
    tillsCount: 2,
    staffCount: 4,
    openShifts: 1,
    isHeadquarters: true,
    status: 'Active',
  },
  {
    id: 'br_airport_02',
    name: 'Airport City Mall',
    code: 'AIR-02',
    city: 'Accra',
    address: 'Unit 12, Marina Mall, Airport City',
    manager: 'Kwame Asante',
    tillsCount: 1,
    staffCount: 3,
    openShifts: 0,
    isHeadquarters: false,
    status: 'Active',
  },
  {
    id: 'br_eastlegon_03',
    name: 'East Legon Pop-Up',
    code: 'ELG-03',
    city: 'Accra',
    address: 'Boundary Road, East Legon',
    manager: 'Unassigned',
    tillsCount: 0,
    staffCount: 0,
    openShifts: 0,
    isHeadquarters: false,
    status: 'Archived',
  },
]

const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'stf_01',
    name: 'Kwame Asante',
    email: 'owner@apexretail.example',
    avatar: STAFF_AVATARS.emmanuel,
    role: 'Owner',
    branches: ['Osu Flagship Store', 'Airport City Mall'],
    mfaEnabled: true,
    status: 'Active',
    acceptedAt: '2026-01-12T09:00:00Z',
  },
  {
    id: 'stf_02',
    name: 'Ama Osei',
    email: 'ama.osei@apexretail.example',
    avatar: STAFF_AVATARS.abena,
    role: 'Branch Manager',
    branches: ['Osu Flagship Store', 'Airport City Mall'],
    mfaEnabled: true,
    status: 'Active',
    acceptedAt: '2026-02-04T11:30:00Z',
  },
  {
    id: 'stf_03',
    name: 'Kofi Mensah',
    email: 'kofi.mensah@apexretail.example',
    avatar: STAFF_AVATARS.kofi,
    role: 'Cashier',
    branches: ['Osu Flagship Store'],
    mfaEnabled: false,
    status: 'Active',
    acceptedAt: '2026-03-18T08:15:00Z',
  },
  {
    id: 'stf_04',
    name: 'Yaw Boateng',
    email: 'yaw.boateng@apexretail.example',
    avatar: STAFF_AVATARS.kofi,
    role: 'Stockkeeper',
    branches: ['Osu Flagship Store', 'Airport City Mall'],
    mfaEnabled: false,
    status: 'Active',
    acceptedAt: '2026-04-02T10:00:00Z',
  },
  {
    id: 'stf_05',
    name: 'Esi Tetteh',
    email: 'esi.tetteh@apexretail.example',
    avatar: STAFF_AVATARS.grace,
    role: 'Sales Person',
    branches: ['Airport City Mall'],
    mfaEnabled: false,
    status: 'Active',
    acceptedAt: '2026-12-01T14:00:00Z',
  },
  {
    id: 'stf_06',
    name: 'Nii Armah',
    email: 'nii.armah@apexretail.example',
    avatar: STAFF_AVATARS.kofi,
    role: 'Stockkeeper',
    branches: ['Airport City Mall'],
    mfaEnabled: false,
    status: 'Active',
    acceptedAt: '2026-11-12T09:00:00Z',
  },
]

const INITIAL_SUBSCRIPTION: SubscriptionState = {
  planId: 'growth',
  billingCycle: 'monthly',
  status: 'Active',
  trialEndsAt: '2026-12-16',
  graceEndsAt: '2026-12-09',
  nextBillingDate: '01 Jan 2027',
  invoices: [
    { id: 'INV-2026-11', date: '01 Nov 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
    { id: 'INV-2026-10', date: '01 Oct 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
    { id: 'INV-2026-09', date: '01 Sep 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
    { id: 'INV-2026-08', date: '01 Aug 2026', plan: 'Starter (Monthly)', amount: 450, status: 'Paid' },
    { id: 'INV-2026-07', date: '01 Jul 2026', plan: 'Starter (Monthly)', amount: 450, status: 'Paid' },
  ],
}

const INITIAL_AUDIT_LOGS: AuditEntry[] = [
  {
    id: 'AUD-1006',
    timestamp: '2026-12-02T09:40:00Z',
    category: 'Stock',
    action: 'Transfer Dispatched',
    summary: 'Dispatched 4 × MacBook Pro 14" M3 from Osu Flagship Store to Airport City Mall',
    actor: 'Yaw Boateng',
    role: 'Stockkeeper',
    branchName: 'Osu Flagship Store',
    entityRef: 'TRF-2026-089',
  },
  {
    id: 'AUD-1005',
    timestamp: '2026-12-01T14:00:00Z',
    category: 'Staff',
    action: 'Staff Invited',
    summary: 'Invited Esi Tetteh (Cashier) to Airport City Mall',
    actor: 'Kwame Asante',
    role: 'Business owner',
    branchName: 'Airport City Mall',
    entityRef: 'stf_05',
  },
  {
    id: 'AUD-1004',
    timestamp: '2026-12-01T10:15:00Z',
    category: 'Stock',
    action: 'Delivery Posted',
    summary: 'Posted GRN-2026-0040 from Accra Tech Distributors Ltd (14 units · GHS 132,000)',
    actor: 'Yaw Boateng',
    role: 'Stockkeeper',
    branchName: 'Osu Flagship Store',
    entityRef: 'GRN-2026-0040',
  },
  {
    id: 'AUD-1003',
    timestamp: '2026-11-30T17:15:00Z',
    category: 'Exceptions',
    action: 'Transfer Shortfall Flagged',
    summary: '2 units missing on TRF-2026-088 (Logitech MX Master 3S Wireless Mouse)',
    actor: 'Ama Osei',
    role: 'Branch manager',
    branchName: 'Airport City Mall',
    entityRef: 'TRF-2026-088',
  },
  {
    id: 'AUD-1002',
    timestamp: '2026-11-30T14:40:00Z',
    category: 'Stock',
    action: 'Delivery Posted',
    summary: 'Posted GRN-2026-0039 from West Africa IT Supply Co. (32 units · GHS 49,400)',
    actor: 'Ama Osei',
    role: 'Branch manager',
    branchName: 'Airport City Mall',
    entityRef: 'GRN-2026-0039',
  },
  {
    id: 'AUD-1001',
    timestamp: '2026-11-01T08:00:00Z',
    category: 'Subscription',
    action: 'Invoice Paid',
    summary: 'Growth (Monthly) subscription renewed — INV-2026-11 (GHS 1,150)',
    actor: 'Billing System',
    role: 'Platform',
    branchName: 'All Branches',
    entityRef: 'INV-2026-11',
  },
]

const INITIAL_EXCEPTIONS: ExceptionItem[] = [
  {
    id: 'EXC-401',
    type: 'Sync Failure',
    severity: 'High',
    status: 'Open',
    branchName: 'Airport City Mall',
    referenceId: 'AIR-TILL-01',
    summary: '6 offline receipts queued for >45 mins on Airport Kiosk 1',
    details: 'Till lost network connectivity during peak lunch checkout. Receipts are safely stored locally and require sync verification.',
    createdAt: '2026-12-02T09:50:00Z',
    reportedBy: 'Sync Monitor',
  },
  {
    id: 'EXC-402',
    type: 'Disputed Sale',
    severity: 'Medium',
    status: 'Under Review',
    branchName: 'Osu Flagship Store',
    referenceId: 'OSU01-00412',
    summary: 'Customer reported double MoMo charge on ThinkPad X1 Carbon purchase',
    details: 'Cashier Kofi Mensah verified single POS receipt issued; awaiting MoMo settlement statement check before refund decision.',
    createdAt: '2026-12-01T16:20:00Z',
    reportedBy: 'Ama Osei',
  },
  {
    id: 'EXC-403',
    type: 'Negative Stock',
    severity: 'High',
    status: 'Open',
    branchName: 'Airport City Mall',
    referenceId: 'ACC-MX3S-MS',
    summary: 'Transfer shortfall pushed MX Master 3S count below safety threshold',
    details: 'TRF-2026-088 arrived with 8 instead of 10 units while 2 units were sold offline prior to receiving.',
    createdAt: '2026-12-01T17:30:00Z',
    reportedBy: 'Inventory Guard',
  },
  {
    id: 'EXC-404',
    type: 'Manual Adjustment',
    severity: 'Low',
    status: 'Resolved',
    branchName: 'Osu Flagship Store',
    referenceId: 'ADJ-2026-118',
    summary: 'Damaged monitor stand write-off (-1 unit)',
    details: 'Display unit sustained transit scratch during showroom rearrangement.',
    createdAt: '2026-11-29T11:10:00Z',
    reportedBy: 'Yaw Boateng',
    decisionNote: 'Verified against incident photo and approved write-off.',
    resolvedBy: 'Kwame Asante',
    resolvedAt: '2026-11-29T13:05:00Z',
  },
]

const INITIAL_PLATFORM_BUSINESSES: PlatformBusinessAccount[] = [
  {
    id: 'biz_apex_01',
    name: 'Apex Computers & IT Retail',
    slug: 'apex-computers',
    ownerName: 'Kwame Asante',
    ownerEmail: 'owner@apexretail.example',
    country: 'Ghana',
    currency: 'GHS',
    planId: 'growth',
    billingCycle: 'monthly',
    status: 'Active',
    activeShops: 2,
    maxShops: 3,
    activeTills: 3,
    maxTills: 10,
    activeStaff: 5,
    maxStaff: 20,
    onlineTills: 2,
    pendingSyncEvents: 6,
    mrr: 1150,
    createdAt: '2026-01-12',
    renewalDate: '2027-01-01',
    lastActivityAt: '2 mins ago',
    healthStatus: 'Degraded',
  },
  {
    id: 'biz_kumasi_02',
    name: 'Ashanti Workstation Hub',
    slug: 'ashanti-workstations',
    ownerName: 'Akosua Mensah',
    ownerEmail: 'akosua@ashantiworkstations.example',
    country: 'Ghana',
    currency: 'GHS',
    planId: 'enterprise',
    billingCycle: 'annual',
    status: 'Active',
    activeShops: 6,
    maxShops: 10,
    activeTills: 14,
    maxTills: 50,
    activeStaff: 28,
    maxStaff: 100,
    onlineTills: 14,
    pendingSyncEvents: 0,
    mrr: 2800,
    createdAt: '2025-09-03',
    renewalDate: '2027-09-03',
    lastActivityAt: '1 min ago',
    healthStatus: 'Healthy',
  },
  {
    id: 'biz_tema_03',
    name: 'Harbour Tech Gadgets',
    slug: 'harbour-tech',
    ownerName: 'Daniel Ofori',
    ownerEmail: 'daniel@harbourtech.example',
    country: 'Ghana',
    currency: 'GHS',
    planId: 'starter',
    billingCycle: 'monthly',
    status: 'Past Due',
    activeShops: 1,
    maxShops: 1,
    activeTills: 2,
    maxTills: 2,
    activeStaff: 4,
    maxStaff: 5,
    onlineTills: 1,
    pendingSyncEvents: 12,
    mrr: 450,
    createdAt: '2026-05-19',
    renewalDate: '2026-12-01',
    lastActivityAt: '3 hours ago',
    healthStatus: 'Degraded',
  },
  {
    id: 'biz_takoradi_04',
    name: 'Western Digital Mart',
    slug: 'western-digital-mart',
    ownerName: 'Grace Appiah',
    ownerEmail: 'grace@wdmart.example',
    country: 'Ghana',
    currency: 'GHS',
    planId: 'growth',
    billingCycle: 'monthly',
    status: 'Trial',
    activeShops: 2,
    maxShops: 3,
    activeTills: 2,
    maxTills: 10,
    activeStaff: 4,
    maxStaff: 20,
    onlineTills: 2,
    pendingSyncEvents: 0,
    mrr: 0,
    createdAt: '2026-11-26',
    renewalDate: '2026-12-10',
    trialEndsAt: '2026-12-10',
    lastActivityAt: '18 mins ago',
    healthStatus: 'Healthy',
  },
  {
    id: 'biz_tamale_05',
    name: 'Northern Compute Solutions',
    slug: 'northern-compute',
    ownerName: 'Ibrahim Fuseini',
    ownerEmail: 'ibrahim@northerncompute.example',
    country: 'Ghana',
    currency: 'GHS',
    planId: 'starter',
    billingCycle: 'monthly',
    status: 'Suspended',
    activeShops: 1,
    maxShops: 1,
    activeTills: 1,
    maxTills: 2,
    activeStaff: 2,
    maxStaff: 5,
    onlineTills: 0,
    pendingSyncEvents: 0,
    mrr: 0,
    createdAt: '2026-03-08',
    renewalDate: '2026-11-15',
    lastActivityAt: '9 days ago',
    healthStatus: 'Critical',
  },
]

const INITIAL_PLATFORM_INVOICES: PlatformInvoice[] = [
  {
    id: 'PINV-2026-108',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    planId: 'growth',
    billingCycle: 'monthly',
    amount: 1150,
    currency: 'GHS',
    issuedAt: '2026-12-01',
    dueAt: '2026-12-08',
    paidAt: '2026-12-01',
    status: 'Paid',
    paymentMethod: 'Mobile Money',
    notes: 'December 2026 Growth Plan renewal',
  },
  {
    id: 'PINV-2026-107',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    planId: 'enterprise',
    billingCycle: 'annual',
    amount: 28560,
    currency: 'GHS',
    issuedAt: '2026-11-15',
    dueAt: '2026-11-30',
    paidAt: '2026-11-18',
    status: 'Paid',
    paymentMethod: 'Bank Transfer',
    notes: 'Annual Enterprise renewal (15% annual discount applied)',
  },
  {
    id: 'PINV-2026-106',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    planId: 'starter',
    billingCycle: 'monthly',
    amount: 450,
    currency: 'GHS',
    issuedAt: '2026-11-24',
    dueAt: '2026-12-01',
    status: 'Past Due',
    paymentMethod: 'Card',
    notes: 'Auto-charge declined — dunning reminder #1 queued',
  },
  {
    id: 'PINV-2026-105',
    businessId: 'biz_tamale_05',
    businessName: 'Northern Compute Solutions',
    planId: 'starter',
    billingCycle: 'monthly',
    amount: 450,
    currency: 'GHS',
    issuedAt: '2026-11-01',
    dueAt: '2026-11-15',
    status: 'Past Due',
    paymentMethod: 'Mobile Money',
    notes: 'Unpaid past grace window — account suspended',
  },
  {
    id: 'PINV-2026-104',
    businessId: 'biz_takoradi_04',
    businessName: 'Western Digital Mart',
    planId: 'growth',
    billingCycle: 'monthly',
    amount: 1150,
    currency: 'GHS',
    issuedAt: '2026-12-03',
    dueAt: '2026-12-10',
    status: 'Pending',
    paymentMethod: 'Bank Transfer',
    notes: 'Upcoming first paid cycle after 14-day trial',
  },
  {
    id: 'PINV-2026-103',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    planId: 'growth',
    billingCycle: 'monthly',
    amount: 1150,
    currency: 'GHS',
    issuedAt: '2026-11-01',
    dueAt: '2026-11-08',
    paidAt: '2026-11-02',
    status: 'Paid',
    paymentMethod: 'Card',
    notes: 'November 2026 Growth Plan renewal',
  },
]

const INITIAL_PLATFORM_SETTINGS: PlatformSettings = {
  allowSelfServeSignups: true,
  autoGracePeriodDays: 7,
  enforceOwnerMfa: true,
  maintenanceBanner: '',
}

const INITIAL_CUSTOMERS: CustomerRecord[] = [
  {
    id: 'cust_01',
    name: 'Nana Yaw Boateng',
    phone: '+233 24 551 2098',
    email: 'nyboateng@goldcoaststudios.example',
    company: 'Gold Coast Studios',
    notes: 'Prefers Apple & Dell Pro hardware with 2-year warranty.',
    createdAt: '2026-09-14T10:00:00Z',
  },
  {
    id: 'cust_02',
    name: 'Abena Mensah',
    phone: '+233 20 812 4431',
    email: 'abena@accrafintech.example',
    company: 'Accra FinTech Labs',
    notes: 'Bulk ThinkPad & monitor orders for engineering team.',
    createdAt: '2026-10-02T14:20:00Z',
  },
  {
    id: 'cust_03',
    name: 'Kojo Darko',
    phone: '+233 55 309 7712',
    email: 'kojo.darko@gmail.example',
    company: '',
    notes: 'Walk-in gaming PC and accessories buyer.',
    createdAt: '2026-11-08T11:45:00Z',
  },
  {
    id: 'cust_04',
    name: 'Efua Sackey',
    phone: '+233 27 901 6620',
    email: 'procurement@cantonmentsmed.example',
    company: 'Cantonments Medical Clinic',
    notes: 'Desktop PCs and networking gear for clinic reception.',
    createdAt: '2026-11-21T09:15:00Z',
  },
]

const INITIAL_EXPENSES: ExpenseRecord[] = [
  {
    id: 'EXP-2026-011',
    title: 'Osu Flagship Showroom Rent (December)',
    category: 'Rent',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    vendor: 'Oxford Street Properties Ltd',
    amount: 6500,
    date: '2026-12-01',
    paymentMethod: 'Bank Transfer',
    status: 'Recurring',
    reference: 'RENT-OSU-12',
    createdBy: 'Kwame Asante',
  },
  {
    id: 'EXP-2026-010',
    title: 'East Legon Branch Rent (December)',
    category: 'Rent',
    branchId: 'br_east_legon',
    branchName: 'East Legon Branch',
    vendor: 'Boundary Commercial Estates',
    amount: 4200,
    date: '2026-12-01',
    paymentMethod: 'Bank Transfer',
    status: 'Recurring',
    reference: 'RENT-ELG-12',
    createdBy: 'Kwame Asante',
  },
  {
    id: 'EXP-2026-009',
    title: 'ECG Power & Fiber Internet',
    category: 'Utilities & Internet',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    vendor: 'ECG / Telecel Business Fiber',
    amount: 1450,
    date: '2026-12-01',
    paymentMethod: 'Mobile Money',
    status: 'Paid',
    reference: 'UTL-8841',
    createdBy: 'Ama Osei',
  },
  {
    id: 'EXP-2026-008',
    title: 'Same-Day Hardware Courier Deliveries',
    category: 'Delivery & Logistics',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    vendor: 'Accra Express Dispatch',
    amount: 680,
    date: '2026-11-30',
    paymentMethod: 'Cash',
    status: 'Paid',
    reference: 'DSP-309',
    createdBy: 'Yaw Boateng',
  },
  {
    id: 'EXP-2026-007',
    title: 'Showroom Security & Cleaning Services',
    category: 'Shop Maintenance',
    branchId: 'br_east_legon',
    branchName: 'East Legon Branch',
    vendor: 'ShieldPro Facility Care',
    amount: 1200,
    date: '2026-11-29',
    paymentMethod: 'Bank Transfer',
    status: 'Unpaid',
    reference: 'INV-SP-442',
    createdBy: 'Ama Osei',
  },
  {
    id: 'EXP-2026-006',
    title: 'Digital Ads — Year-End Laptop Promo',
    category: 'Marketing',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    vendor: 'Meta / Google Ads',
    amount: 1800,
    date: '2026-11-28',
    paymentMethod: 'Card',
    status: 'Paid',
    reference: 'ADS-NOV-28',
    createdBy: 'Kwame Asante',
  },
]

const INITIAL_SUPPLIERS: SupplierRecord[] = [
  {
    id: 'sup_01',
    name: 'Accra Tech Distributors Ltd',
    contactName: 'Samuel Mensah',
    phone: '+233 30 278 4410',
    email: 'orders@accratechdist.example',
    paymentTerms: 'Net 30',
    outstandingBalance: 44000,
    notes: 'Primary Apple MacBook, Dell UltraSharp & OptiPlex distributor.',
    createdAt: '2026-01-18T09:00:00Z',
    payments: [
      {
        id: 'SPAY-1042',
        amount: 25000,
        method: 'Bank Transfer',
        reference: 'FT-2026-88412',
        recordedBy: 'Ama Mensah',
        recordedAt: '2026-05-04T14:20:00Z',
      },
    ],
  },
  {
    id: 'sup_02',
    name: 'West Africa IT Supply Co.',
    contactName: 'Beatrice Addo',
    phone: '+233 24 610 9920',
    email: 'sales@waitsupply.example',
    paymentTerms: 'Net 15',
    outstandingBalance: 12400,
    notes: 'Logitech, Samsung NVMe SSDs, networking routers & accessories.',
    createdAt: '2026-02-11T11:30:00Z',
    payments: [
      {
        id: 'SPAY-1039',
        amount: 10000,
        method: 'Mobile Money',
        reference: 'MOMO-442910',
        recordedBy: 'Ama Mensah',
        recordedAt: '2026-05-02T10:15:00Z',
      },
    ],
  },
  {
    id: 'sup_03',
    name: 'Global Peripherals Ghana',
    contactName: 'David Quartey',
    phone: '+233 50 441 8832',
    email: 'wholesale@globalperipherals.example',
    paymentTerms: 'Cash on Delivery',
    outstandingBalance: 0,
    notes: 'Gaming monitors, mechanical keyboards, and UPS power backups.',
    createdAt: '2026-04-05T15:00:00Z',
    payments: [],
  },
]

interface PersistedWorkspace {
  tills: TillDevice[]
  deliveries: StockDelivery[]
  transfers: StockTransfer[]
  branches: BranchRow[]
  staff: StaffMember[]
  customers: CustomerRecord[]
  expenses: ExpenseRecord[]
  suppliers: SupplierRecord[]
  plans: SubscriptionPlan[]
  subscription: SubscriptionState
  auditLogs: AuditEntry[]
  exceptions: ExceptionItem[]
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
  notifications: AppNotification[]
  notificationSettings: NotificationSettings
}

function defaultWorkspace(): PersistedWorkspace {
  return {
    tills: INITIAL_TILLS,
    deliveries: INITIAL_DELIVERIES,
    transfers: INITIAL_TRANSFERS,
    branches: INITIAL_BRANCHES,
    staff: expireStaffInvites(INITIAL_STAFF),
    customers: INITIAL_CUSTOMERS,
    expenses: INITIAL_EXPENSES,
    suppliers: INITIAL_SUPPLIERS,
    plans: SUBSCRIPTION_PLANS,
    subscription: INITIAL_SUBSCRIPTION,
    auditLogs: INITIAL_AUDIT_LOGS,
    exceptions: INITIAL_EXCEPTIONS.filter((e) => e.status === 'Resolved' || e.status === 'Dismissed'),
    platformBusinesses: INITIAL_PLATFORM_BUSINESSES,
    platformInvoices: INITIAL_PLATFORM_INVOICES,
    platformSettings: INITIAL_PLATFORM_SETTINGS,
    platformTransactions: INITIAL_PLATFORM_TRANSACTIONS,
    platformUsers: INITIAL_PLATFORM_USERS,
    platformAdmins: INITIAL_PLATFORM_ADMINS,
    platformTerminals: INITIAL_PLATFORM_TERMINALS,
    paymentGateways: INITIAL_PAYMENT_GATEWAYS,
    merchantFeatureFlags: DEFAULT_MERCHANT_FLAGS,
    securityAlerts: INITIAL_SECURITY_ALERTS,
    announcements: INITIAL_ANNOUNCEMENTS,
    apiKeys: INITIAL_API_KEYS,
    webhookLogs: INITIAL_WEBHOOK_LOGS,
    integrations: INITIAL_INTEGRATIONS,
    coupons: INITIAL_COUPONS,
    backups: INITIAL_BACKUPS,
    globalPosConfig: INITIAL_GLOBAL_POS_CONFIG,
    supportSessions: [],
    notifications: INITIAL_NOTIFICATIONS,
    notificationSettings: INITIAL_NOTIFICATION_SETTINGS,
  }
}

function loadWorkspace(): PersistedWorkspace {
  if (typeof window === 'undefined') return defaultWorkspace()
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY)
    if (!raw) return defaultWorkspace()
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>
    const base = defaultWorkspace()
    const subscription = advanceSubscription(parsed.subscription ?? base.subscription)
    return {
      tills: parsed.tills ?? base.tills,
      deliveries: parsed.deliveries ?? base.deliveries,
      transfers: parsed.transfers ?? base.transfers,
      branches: parsed.branches ?? base.branches,
      staff: expireStaffInvites(parsed.staff ?? base.staff),
      customers: parsed.customers ?? base.customers,
      expenses: parsed.expenses ?? base.expenses,
      suppliers: parsed.suppliers ?? base.suppliers,
      plans: parsed.plans ?? base.plans,
      subscription,
      auditLogs: parsed.auditLogs ?? base.auditLogs,
      exceptions: (parsed.exceptions ?? base.exceptions).filter((e) => !['EXC-401', 'EXC-402', 'EXC-403'].includes(e.id) || Boolean(e.decisionNote || e.history?.length)),
      platformBusinesses: (parsed.platformBusinesses ?? base.platformBusinesses).map((b) => b.id === 'biz_apex_01' ? { ...b, status: subscription.status, healthStatus: checkoutBlocked(subscription.status) ? 'Critical' : expansionBlocked(subscription.status) ? 'Degraded' : 'Healthy' } : b),
      platformInvoices: parsed.platformInvoices ?? base.platformInvoices,
      platformSettings: { ...base.platformSettings, ...(parsed.platformSettings ?? {}) },
      platformTransactions: parsed.platformTransactions ?? base.platformTransactions,
      platformUsers: parsed.platformUsers ?? base.platformUsers,
      platformAdmins: parsed.platformAdmins ?? base.platformAdmins,
      platformTerminals: parsed.platformTerminals ?? base.platformTerminals,
      paymentGateways: parsed.paymentGateways ?? base.paymentGateways,
      merchantFeatureFlags: { ...base.merchantFeatureFlags, ...(parsed.merchantFeatureFlags ?? {}) },
      securityAlerts: parsed.securityAlerts ?? base.securityAlerts,
      announcements: parsed.announcements ?? base.announcements,
      apiKeys: parsed.apiKeys ?? base.apiKeys,
      webhookLogs: parsed.webhookLogs ?? base.webhookLogs,
      integrations: parsed.integrations ?? base.integrations,
      coupons: parsed.coupons ?? base.coupons,
      backups: parsed.backups ?? base.backups,
      globalPosConfig: { ...base.globalPosConfig, ...(parsed.globalPosConfig ?? {}) },
      supportSessions: expireSupportSessions(parsed.supportSessions ?? base.supportSessions),
      notifications: parsed.notifications ?? base.notifications,
      notificationSettings: parsed.notificationSettings
        ? {
            ...base.notificationSettings,
            ...parsed.notificationSettings,
            preferences: parsed.notificationSettings.preferences?.length
              ? parsed.notificationSettings.preferences
              : base.notificationSettings.preferences,
          }
        : base.notificationSettings,
    }
  } catch {
    return defaultWorkspace()
  }
}

function mapDemoMovementType(
  type: string,
): StockMovementRow['type'] {
  if (type === 'Opening Stock') return 'Opening Stock'
  if (type === 'Stock Count') return 'Stock Count'
  if (type === 'Refund') return 'Refund'
  if (type === 'Sale') return 'Sale'
  if (type === 'Transfer') return 'Transfer'
  if (type === 'Damaged') return 'Damaged'
  if (type === 'Adjusted') return 'Adjusted'
  return 'Received'
}

export function WorkspaceDataProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { state: demoState, mutate: demoMutate } = useDemo()
  const [ws, setWs] = useState<PersistedWorkspace>(loadWorkspace)

  useEffect(() => {
    const expire = () => setWs((prev) => {
      const supportSessions = expireSupportSessions(prev.supportSessions)
      const staff = expireStaffInvites(prev.staff)
      const subscription = advanceSubscription(prev.subscription)
      if (supportSessions === prev.supportSessions && staff === prev.staff && subscription === prev.subscription) return prev
      return {
        ...prev, supportSessions, staff, subscription,
        platformBusinesses: subscription === prev.subscription ? prev.platformBusinesses : prev.platformBusinesses.map((b) => b.id === 'biz_apex_01' ? { ...b, status: subscription.status, healthStatus: subscription.status === 'Suspended' ? 'Critical' : 'Degraded' } : b),
      }
    })
    const timer = window.setInterval(expire, 1000)
    window.addEventListener('focus', expire)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', expire)
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(ws))
      window.dispatchEvent(new Event(STAFF_CHANGED))
    } catch {
      // ignore storage quota errors
    }
  }, [ws])

  const currentActor = user?.fullName || 'Kwame Asante'
  const currentRole = session?.activeBusiness.role
    ? ROLE_LABELS[session.activeBusiness.role]
    : 'Business owner'

  const reviewCases = useMemo(() => {
    const cases = new Map(liveExceptions(demoState).map((item) => [item.id, item]))
    for (const item of ws.exceptions) cases.set(item.id, { ...cases.get(item.id), ...item, details: cases.get(item.id)?.details || item.details, actionPath: cases.get(item.id)?.actionPath || item.actionPath })
    return [...cases.values()]
  }, [demoState, ws.exceptions])
  const visibleAudit = useMemo(() => [...ws.auditLogs, ...demoAuditEntries(demoState)]
    .filter((item) => canReadAudit(item, session?.activeBusiness))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)), [ws.auditLogs, demoState, session?.activeBusiness])
  const visibleExceptions = reviewCases.filter((item) => canReadAudit(item, session?.activeBusiness))

  const logAudit = useCallback(
    (
      entry: Omit<AuditEntry, 'id' | 'timestamp' | 'actor' | 'role'> & {
        actor?: string
        role?: string
      },
    ) => {
      const nextEntry: AuditEntry = {
        id: `AUD-${Date.now().toString().slice(-6)}`,
        timestamp: new Date().toISOString(),
        category: entry.category,
        action: entry.action,
        summary: entry.summary,
        actor: entry.actor || currentActor,
        role: entry.role || currentRole,
        branchId: entry.branchId,
        branchName: entry.branchName,
        entityRef: entry.entityRef,
        details: entry.details,
      }
      setWs((prev) => ({ ...prev, auditLogs: [nextEntry, ...prev.auditLogs].slice(0, 250) }))
    },
    [currentActor, currentRole],
  )

  const currentPlan = useMemo(
    () => ws.plans.find((p) => p.id === ws.subscription.planId) || ws.plans[1] || SUBSCRIPTION_PLANS[1],
    [ws.plans, ws.subscription.planId],
  )
  const isCheckoutBlocked = checkoutBlocked(ws.subscription.status)
  const isCreationBlocked = expansionBlocked(ws.subscription.status)
  const productOptions = useMemo(() => catalogueOptions(demoState), [demoState])
  const saveCatalogueOption: WorkspaceDataContextValue['saveCatalogueOption'] = (kind, name, existingId, meta) => {
    const id = existingId || `${kind}-${crypto.randomUUID()}`
    demoMutate((current, acting) => saveOption(current, kind, { id, name, description: meta?.description, color: meta?.color }, acting))
    logAudit({ category: 'Catalogue', action: existingId ? 'Catalogue Option Updated' : 'Catalogue Option Created', summary: `${kind}: ${name.trim()}`, branchName: 'All Branches', entityRef: id })
  }
  const toggleCatalogueOption: WorkspaceDataContextValue['toggleCatalogueOption'] = (kind, id) => {
    demoMutate((current, acting) => toggleOption(current, kind, id, acting))
    logAudit({ category: 'Catalogue', action: 'Catalogue Option Status Changed', summary: `${kind}: ${productOptions[kind].find((o) => o.id === id)?.name || id}`, branchName: 'All Branches', entityRef: id })
  }
  const deleteCatalogueOption: WorkspaceDataContextValue['deleteCatalogueOption'] = (kind, id) => {
    const existingOption = productOptions[kind].find((o) => o.id === id)
    demoMutate((current, acting) => deleteOption(current, kind, id, acting))
    logAudit({ category: 'Catalogue', action: 'Catalogue Option Deleted', summary: `Deleted ${kind}: ${existingOption?.name || id}`, branchName: 'All Branches', entityRef: id })
  }

  // Live catalogue bridged from DemoProvider (includes newly created products + live stock totals)
  const catalogue: CatalogueItem[] = useMemo(() => {
    return demoState.products.map((p) => {
      const totalStock = demoState.balances
        .filter((b) => b.productId === p.id)
        .reduce((sum, b) => sum + b.onHand, 0)
      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        category: p.category,
        unit: p.unit || 'Each',
        price: p.price,
        costPrice: p.costPrice,
        branchPrices: p.branchPrices,
        branchOverridePrice: p.branchPrices?.[session?.activeBranch?.id || session?.activeBusiness.branches[0]?.id || ''],
        stock: totalStock,
        reorderThreshold: p.reorderThreshold,
        trackStock: p.trackStock,
        status: p.status,
        image: p.image,
      }
    })
  }, [demoState.products, demoState.balances, session?.activeBranch?.id, session?.activeBusiness])

  // Live stock balances bridged from DemoProvider
  const balances: StockBalanceRow[] = useMemo(() => {
    return demoState.balances.map((b) => ({
      id: b.id,
      productId: b.productId,
      productName: b.productName,
      sku: b.sku,
      image: b.image,
      branchId: b.branchId,
      branchName: b.branchName,
      onHand: b.onHand,
      unit: demoState.products.find((p) => p.id === b.productId)?.unit || 'Each',
      reorder: b.reorder,
      revision: b.revision,
    }))
  }, [demoState.balances, demoState.products])

  // Live stock movements bridged from DemoProvider
  const movements: StockMovementRow[] = useMemo(() => {
    return demoState.movements.map((m) => ({
      ref: m.ref,
      productName: m.productName,
      sku: m.sku,
      image: m.image,
      branchId: m.branchId,
      branchName: m.branchName,
      type: mapDemoMovementType(m.type),
      qtyChange: m.qtyChange,
      balanceAfter: m.balanceAfter,
      actor: m.actor,
      time: m.time,
      note: m.reason,
    }))
  }, [demoState.movements])

  // Live branch open shift counts derived from DemoProvider shifts
  const branches: BranchRow[] = useMemo(() => {
    return ws.branches.map((b) => {
      const openShiftsCount = demoState.shifts.filter((s) => !s.closedAt && canonicalBranchId(s.branchId) === canonicalBranchId(b.id)).length
      const activeTillsCount = ws.tills.filter((t) => canonicalBranchId(t.branchId) === canonicalBranchId(b.id) && t.status !== 'Revoked').length
      const assignedStaffCount = ws.staff.filter(
        (s) => s.status === 'Active' && s.branches.includes(b.name),
      ).length
      return {
        ...b,
        openShifts: openShiftsCount,
        tillsCount: activeTillsCount,
        staffCount: assignedStaffCount,
      }
    })
  }, [ws.branches, ws.tills, ws.staff, demoState.shifts])

  // --- Tills ---
  const enrolTill: WorkspaceDataContextValue['enrolTill'] = (input) => {
    requireExpansion(ws.subscription, ws.tills.filter((t) => t.status !== 'Revoked').length, currentPlan.maxTills, 'tills')
    const num = String(ws.tills.length + 1).padStart(2, '0')
    const shortPrefix = input.branchCode.split('-')[0] || 'POS'
    const newTill: TillDevice = {
      id: `till_${Date.now()}`,
      name: input.name,
      code: `${shortPrefix}-TILL-${num}`,
      receiptPrefix: `${shortPrefix}${num}`,
      branchId: input.branchId,
      branchName: input.branchName,
      status: 'Online',
      lastSync: 'Just now',
      queuedEvents: 0,
      ackedToday: 0,
      authExpiry: '2027-12-01',
      appVersion: 'v2.4.1',
    }
    const token = `POS-ENROL-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
    setWs((prev) => ({ ...prev, tills: [newTill, ...prev.tills] }))
    logAudit({
      category: 'Branches',
      action: 'Till Enrolled',
      summary: `Enrolled till "${newTill.name}" (${newTill.code}) at ${newTill.branchName}`,
      branchName: newTill.branchName,
      entityRef: newTill.code,
    })
    return { till: newTill, token }
  }

  const syncTill = (tillId: string) => {
    const target = ws.tills.find((t) => t.id === tillId)
    setWs((prev) => ({
      ...prev,
      tills: prev.tills.map((t) =>
        t.id === tillId
          ? {
              ...t,
              status: t.status === 'Revoked' ? 'Revoked' : 'Online',
              lastSync: 'Just now',
              ackedToday: t.ackedToday + t.queuedEvents,
              queuedEvents: 0,
              exceptionNote: undefined,
            }
          : t,
      ),
    }))
    if (target) {
      logAudit({
        category: 'Sales',
        action: 'Till Synced',
        summary: `Synced ${target.queuedEvents} queued events from ${target.code} (${target.branchName})`,
        branchName: target.branchName,
        entityRef: target.code,
      })
    }
  }

  const toggleRevokeTill = (tillId: string): TillStatus => {
    const target = ws.tills.find((t) => t.id === tillId)
    if (!target) throw new Error('Till not found.')
    const nextStatus: TillStatus = target.status === 'Revoked' ? 'Online' : 'Revoked'
    if (target?.status === 'Revoked') requireExpansion(ws.subscription, ws.tills.filter((t) => t.status !== 'Revoked').length, currentPlan.maxTills, 'tills')
    setWs((prev) => ({
      ...prev,
      tills: prev.tills.map((t) => {
        if (t.id !== tillId) return t
        return {
          ...t,
          status: nextStatus,
          authExpiry: nextStatus === 'Revoked' ? 'Revoked' : '2027-12-01',
        }
      }),
    }))
    if (target) {
      logAudit({
        category: 'Branches',
        action: nextStatus === 'Revoked' ? 'Till Revoked' : 'Till Re-authorised',
        summary: `${nextStatus === 'Revoked' ? 'Revoked' : 'Re-authorised'} till ${target.code} (${target.branchName})`,
        branchName: target.branchName,
        entityRef: target.code,
      })
    }
    return nextStatus
  }

  // --- Catalogue (writes straight into DemoProvider so POS & Inventory see it immediately!) ---
  const addProduct: WorkspaceDataContextValue['addProduct'] = (input) => {
    const id = `p_${Date.now()}`
    const { openingStockByBranch, ...productFields } = input
    const sessionBranches = session?.activeBusiness.branches ?? []
    const primaryBranchId = session?.activeBranch?.id || sessionBranches[0]?.id || 'br_osu_01'
    const nowIso = new Date().toISOString()

    const qtyForBranch = (branchId: string) => {
      if (!productFields.trackStock) return 0
      if (openingStockByBranch) {
        return Math.max(0, Math.floor(openingStockByBranch[branchId] ?? 0))
      }
      return branchId === primaryBranchId ? Math.max(0, Math.floor(productFields.stock || 0)) : 0
    }

    const totalOpeningStock = productFields.trackStock
      ? sessionBranches.length > 0
        ? sessionBranches.reduce((sum, br) => sum + qtyForBranch(br.id), 0)
        : Math.max(0, Math.floor(productFields.stock || 0))
      : 0

    const newItem: CatalogueItem = { ...productFields, stock: totalOpeningStock, id, status: 'Active' }

    demoMutate((current, acting) => {
      const nextProducts = saveProduct(current, {
        id,
        name: productFields.name,
        sku: productFields.sku,
        barcode: productFields.barcode,
        category: productFields.category,
        unit: productFields.unit || 'Each',
        price: productFields.price,
        costPrice: productFields.costPrice,
        branchPrices: productFields.branchPrices,
        image: productFields.image,
        reorderThreshold: productFields.reorderThreshold,
        trackStock: productFields.trackStock,
        status: 'Active' as const,
      }, acting).products

      const newBalances = sessionBranches.map((br) => {
        const initialQty = qtyForBranch(br.id)
        return {
          id: `bal_${id}_${br.id}`,
          branchId: br.id,
          branchName: br.name,
          productId: id,
          productName: productFields.name,
          sku: productFields.sku,
          image: productFields.image,
          onHand: initialQty,
          reorder: productFields.reorderThreshold,
          revision: 1,
          initialized: initialQty > 0,
        }
      })

      const createdMovements = productFields.trackStock
        ? sessionBranches
            .map((br, idx) => {
              const initialQty = qtyForBranch(br.id)
              if (initialQty <= 0) return null
              return {
                ref: `INIT-${Date.now().toString().slice(-5)}-${idx + 1}`,
                branchId: br.id,
                branchName: br.name,
                productName: productFields.name,
                sku: productFields.sku,
                image: productFields.image,
                type: 'Opening Stock' as const,
                qtyChange: initialQty,
                balanceAfter: initialQty,
                actor: currentActor,
                time: nowIso,
                reason: 'Initial stock on product creation',
              }
            })
            .filter((m): m is NonNullable<typeof m> => m !== null)
        : []

      return {
        ...current,
        products: nextProducts,
        balances: [...newBalances, ...current.balances],
        movements: createdMovements.length > 0 ? [...createdMovements, ...current.movements] : current.movements,
      }
    })

    logAudit({
      category: 'Catalogue',
      action: 'Product Created',
      summary: `Created "${productFields.name}" (${productFields.sku}) at ${session?.activeBusiness.currency || 'GHS'} ${productFields.price.toFixed(2)}`,
      branchName: session?.activeBranch?.name || 'All Branches',
      entityRef: productFields.sku,
    })

    return newItem
  }

  const updateProduct: WorkspaceDataContextValue['updateProduct'] = (id, input) => {
    const productPatch = { ...input }
    delete productPatch.stock
    delete productPatch.branchOverridePrice
    demoMutate((current, acting) => {
      const product = current.products.find((p) => p.id === id)
      if (!product) throw new Error('Product not found.')
      return saveProduct(current, { ...product, ...productPatch }, acting)
    })
    logAudit({
      category: 'Catalogue',
      action: 'Product Updated',
      summary: `Updated product ${input.name || id}`,
      details: input.branchPrices ? `Default price: ${input.price ?? demoState.products.find((p) => p.id === id)?.price}. Branch prices: ${JSON.stringify(input.branchPrices)}. Omitted assigned branches use the default.` : undefined,
      branchName: 'All Branches',
      entityRef: input.sku || id,
    })
  }

  const toggleProductStatus = (id: string): 'Active' | 'Retired' => {
    const existing = demoState.products.find((p) => p.id === id)
    const nextStatus: 'Active' | 'Retired' = existing?.status === 'Active' ? 'Retired' : 'Active'
    demoMutate((current, acting) => {
      const product = current.products.find((p) => p.id === id)
      if (!product) throw new Error('Product not found.')
      return saveProduct(current, { ...product, status: nextStatus }, acting)
    })
    logAudit({
      category: 'Catalogue',
      action: nextStatus === 'Retired' ? 'Product Retired' : 'Product Reactivated',
      summary: `${nextStatus === 'Retired' ? 'Retired' : 'Reactivated'} "${existing?.name || id}"`,
      branchName: 'All Branches',
      entityRef: existing?.sku || id,
    })
    return nextStatus
  }

  const deleteProduct: WorkspaceDataContextValue['deleteProduct'] = (id) => {
    const existing = demoState.products.find((p) => p.id === id)
    if (!existing) throw new Error('Product not found.')
    demoMutate((current, acting) => {
      requireCapability(acting.role, 'catalogue.write')
      const nextBaskets = Object.fromEntries(
        Object.entries(current.baskets).map(([key, basket]) => [
          key,
          { ...basket, items: basket.items.filter((item) => item.product.id !== id) },
        ]),
      )
      return {
        ...current,
        products: current.products.filter((p) => p.id !== id),
        balances: current.balances.filter((b) => b.productId !== id),
        baskets: nextBaskets,
        tills: current.tills.map((t) => ({
          ...t,
          catalogue: t.catalogue.filter((p) => p.id !== id),
        })),
      }
    })
    logAudit({
      category: 'Catalogue',
      action: 'Product Deleted',
      summary: `Deleted product "${existing.name}" (${existing.sku}) from catalogue`,
      branchName: 'All Branches',
      entityRef: existing.sku || id,
    })
  }

  const importProductsBatch: WorkspaceDataContextValue['importProductsBatch'] = (items, mode = 'create') => {
    const created: CatalogueItem[] = []
    const sessionBranches = session?.activeBusiness.branches ?? []
    const primaryBranchId = session?.activeBranch?.id || sessionBranches[0]?.id || 'br_osu_01'

    demoMutate((current, acting) => {
      requireCapability(acting.role, 'catalogue.write')
      if (mode === 'update') {
        let next = current
        const seen = new Set<string>()
        for (const item of items) {
          const key = item.sku.trim().toUpperCase()
          if (seen.has(key)) throw new Error(`Duplicate SKU ${key} in file`)
          seen.add(key)
          const existing = next.products.find((p) => p.sku.toUpperCase() === key)
          if (!existing) throw new Error(`SKU ${key} was not found. Refresh the preview.`)
          const product = { ...existing, name: item.name, barcode: item.barcode || existing.barcode, category: item.category, unit: item.unit || existing.unit || 'Each', price: item.price, reorderThreshold: item.reorderThreshold }
          if (next.products.some((p) => p.id !== existing.id && p.barcode.toLowerCase() === product.barcode.toLowerCase())) throw new Error('This barcode is already assigned to another product.')
          next = saveProduct(next, product, acting)
          created.push({ ...item, id: existing.id, status: existing.status })
        }
        return next
      }
      const nextProducts = [...current.products]
      const nextBalances = [...current.balances]

      items.forEach((item, idx) => {
        validateProductOptions(current, item.category, item.unit || 'Each')
        const id = `p_csv_${Date.now()}_${idx}`
        created.push({ ...item, id, status: 'Active' })
        nextProducts.unshift({
          id,
          name: item.name,
          sku: item.sku,
          barcode: item.barcode,
          category: item.category,
          unit: item.unit || 'Each',
          price: item.price,
          image: item.image,
          reorderThreshold: item.reorderThreshold,
          trackStock: item.trackStock,
          status: 'Active',
        })
        sessionBranches.forEach((br) => {
          const initialQty = br.id === primaryBranchId ? Math.max(0, item.stock) : 0
          nextBalances.unshift({
            id: `bal_${id}_${br.id}`,
            branchId: br.id,
            branchName: br.name,
            productId: id,
            productName: item.name,
            sku: item.sku,
            image: item.image,
            onHand: initialQty,
            reorder: item.reorderThreshold,
            revision: 1,
            initialized: initialQty > 0,
          })
        })
      })

      return { ...current, products: nextProducts, balances: nextBalances }
    })

    logAudit({
      category: 'Catalogue',
      action: 'CSV Catalogue Imported',
      summary: `${mode === 'update' ? 'Updated' : 'Imported'} ${created.length} products via CSV upload`,
      branchName: 'All Branches',
      entityRef: `CSV-${created.length}`,
    })
    return created
  }

  const importSampleCsv = () => {
    importProductsBatch([
      {
        name: 'Anker 737 PowerCore 24K Power Bank',
        sku: 'ACC-ANK-737',
        barcode: '5901234567901',
        category: 'Accessories',
        price: 1850,
        stock: 15,
        reorderThreshold: 5,
        trackStock: true,
        image: PRODUCT_IMAGES.nvmeSsd,
      },
      {
        name: 'ASUS ROG Strix 27" 1440p 180Hz Monitor',
        sku: 'MON-ROG-27Q',
        barcode: '5901234567902',
        category: 'Monitors',
        price: 5900,
        stock: 7,
        reorderThreshold: 3,
        trackStock: true,
        image: PRODUCT_IMAGES.monitorUltrawide,
      },
    ])
  }

  // --- Complete Multi-Product Stock Receiving ---
  const receiveDelivery: WorkspaceDataContextValue['receiveDelivery'] = (input) => {
    const grnId = `GRN-2026-${String(ws.deliveries.length + 41).padStart(4, '0')}`
    const nowIso = new Date().toISOString()

    const resolvedLines: DeliveryLine[] = input.lines.map((line) => {
      const prod = demoState.products.find((p) => p.id === line.productId)
      return {
        productId: line.productId,
        productName: prod?.name || 'Product',
        unit: prod?.unit || 'Each',
        sku: prod?.sku || line.productId,
        image: prod?.image || PRODUCT_IMAGES.macbook,
        quantity: line.quantity,
        unitCost: line.unitCost,
        lineTotal: Number((line.quantity * line.unitCost).toFixed(2)),
      }
    })

    const totalUnits = resolvedLines.reduce((s, l) => s + l.quantity, 0)
    const totalCost = resolvedLines.reduce((s, l) => s + l.lineTotal, 0)

    const delivery: StockDelivery = {
      id: grnId,
      supplier: input.supplier.trim(),
      deliveryReference: input.deliveryReference.trim() || grnId,
      branchId: input.branchId,
      branchName: input.branchName,
      receivedBy: input.actor,
      receivedAt: nowIso,
      notes: input.notes.trim(),
      currency: session?.activeBusiness.currency || 'GHS',
      lines: resolvedLines,
      totalUnits,
      totalCost,
      status: 'Posted',
    }

    demoMutate((current) => {
      const nextBalances = [...current.balances]
      const nextMovements = [...current.movements]

      resolvedLines.forEach((line) => {
        const idx = nextBalances.findIndex(
          (b) => b.productId === line.productId && b.branchId === input.branchId,
        )
        let newBalance = line.quantity
        if (idx >= 0) {
          newBalance = nextBalances[idx].onHand + line.quantity
          nextBalances[idx] = {
            ...nextBalances[idx],
            onHand: newBalance,
            revision: nextBalances[idx].revision + 1,
            initialized: true,
          }
        } else {
          const prod = current.products.find((p) => p.id === line.productId)
          nextBalances.unshift({
            id: `bal_${line.productId}_${input.branchId}`,
            branchId: input.branchId,
            branchName: input.branchName,
            productId: line.productId,
            productName: line.productName,
            sku: line.sku,
            image: line.image,
            onHand: newBalance,
            reorder: prod?.reorderThreshold ?? 5,
            revision: 1,
            initialized: true,
          })
        }

        nextMovements.unshift({
          ref: grnId,
          branchId: input.branchId,
          branchName: input.branchName,
          productName: line.productName,
          sku: line.sku,
          image: line.image,
          type: 'Received',
          qtyChange: line.quantity,
          balanceAfter: newBalance,
          actor: input.actor,
          time: new Date().toISOString(),
          reason: `${input.supplier} (${delivery.deliveryReference}) · Unit cost ${line.unitCost.toFixed(2)}`,
        })
      })

      return { ...current, balances: nextBalances, movements: nextMovements }
    })

    setWs((prev) => ({ ...prev, deliveries: [delivery, ...prev.deliveries] }))
    logAudit({
      category: 'Stock',
      action: 'Delivery Received',
      summary: `Posted ${grnId} from ${delivery.supplier} (${resolvedLines.length} products, +${totalUnits} units)`,
      actor: input.actor,
      branchName: input.branchName,
      entityRef: grnId,
      details: `Ref: ${delivery.deliveryReference} · Total cost: ${totalCost.toFixed(2)}`,
    })

    return delivery
  }

  // --- Single Stock Movement (Adjust / Legacy Receive) ---
  const postStockMovement: WorkspaceDataContextValue['postStockMovement'] = ({
    balanceId,
    mode,
    qty,
    reason,
    actor,
  }) => {
    const target = demoState.balances.find((b) => b.id === balanceId)
    if (!target) throw new Error('Select an available stock balance.')
    const ref = `${mode === 'adjust' ? 'APR' : 'RCV'}-${crypto.randomUUID()}`
    const movementType = reason.toLowerCase().includes('damag') ? 'Damaged' as const : 'Adjusted' as const
    const at = new Date().toISOString()
    demoMutate((current, acting) => mode === 'adjust'
      ? requestApproval(current, { id: ref, branchId: target.branchId, summary: `Stock adjustment: ${target.productName} (${qty > 0 ? '+' : ''}${qty})`, reason, payload: { kind: 'stock_adjustment', balanceId, delta: qty, revision: target.revision, movementType } }, acting, at)
      : { ...current, ...postManualStockMovement(current, { id: ref, balanceId, delta: qty, type: 'Received', reason }, acting, at) })
    if (mode === 'receive') logAudit({ category: 'Stock', action: 'Stock Received', summary: `${qty} ? ${target.productName}`, actor, branchId: target.branchId, branchName: target.branchName, entityRef: ref, details: reason })
    return { ref, productName: target.productName, branchName: target.branchName, newBalance: mode === 'adjust' ? target.onHand : target.onHand + qty, delta: qty, pendingApproval: mode === 'adjust' }
  }

  const reconcileStockCount: WorkspaceDataContextValue['reconcileStockCount'] = ({
    entries,
    note,
  }) => {
    if (entries.length === 0) throw new Error('Enter at least one counted quantity first.')
    const trimmedNote = note.trim()
    const countRef = `CNT-${Date.now().toString().slice(-6)}`
    const at = new Date().toISOString()

    let matchedItems = 0
    let adjustedItems = 0
    let pendingApproval = false

    demoMutate((current, acting) => {
      if (!canEditStock(acting.role)) {
        throw new Error('Your current role cannot submit stock counts.')
      }

      const validated = entries.map((entry) => {
        if (!validStockQuantity(entry.counted)) {
          throw new Error('Enter whole non-negative counted quantities (0 or higher).')
        }
        const target = current.balances.find((b) => b.id === entry.balanceId)
        if (!target) throw new Error('One of the counted items is no longer available.')
        if (!acting.branchIds.includes(target.branchId)) {
          throw new Error(`You do not have stock access for ${target.branchName}.`)
        }
        return { target, counted: entry.counted, delta: entry.counted - target.onHand }
      })

      const changes = validated.filter((v) => v.delta !== 0)
      matchedItems = validated.length - changes.length
      adjustedItems = changes.length

      if (changes.length > 0 && !trimmedNote) {
        throw new Error('Add a short note explaining the difference between app stock and shop count.')
      }

      if (changes.length === 0) return current

      if (!canApproveStock(acting.role)) {
        pendingApproval = true
        let next = current
        for (const [idx, change] of changes.entries()) {
          const reqId = `${countRef}-${idx + 1}`
          next = requestApproval(
            next,
            {
              id: reqId,
              branchId: change.target.branchId,
              summary: `Stock count: ${change.target.productName} (${change.delta > 0 ? '+' : ''}${change.delta})`,
              reason: `Stock count: ${trimmedNote}`,
              payload: {
                kind: 'stock_adjustment',
                balanceId: change.target.id,
                delta: change.delta,
                revision: change.target.revision,
                movementType: trimmedNote.toLowerCase().includes('damag') ? 'Damaged' : 'Adjusted',
              },
            },
            acting,
            at,
          )
        }
        return next
      }

      const byId = new Map(changes.map((c) => [c.target.id, c]))
      const nextBalances = current.balances.map((b) => {
        const change = byId.get(b.id)
        if (!change) return b
        return {
          ...b,
          onHand: change.counted,
          revision: b.revision + 1,
          initialized: true,
        }
      })
      const newMovements = changes.map((c, idx) => ({
        ref: `${countRef}-${idx + 1}`,
        productName: c.target.productName,
        sku: c.target.sku,
        image: c.target.image,
        branchId: c.target.branchId,
        branchName: c.target.branchName,
        type: 'Count Adjustment' as const,
        qtyChange: c.delta,
        balanceAfter: c.counted,
        actor: acting.name,
        time: at,
        sourceRef: countRef,
        reason: trimmedNote,
      }))

      return {
        ...current,
        balances: nextBalances,
        movements: [...newMovements, ...current.movements],
      }
    })

    logAudit({
      category: 'Stock',
      action: pendingApproval ? 'Stock Count Submitted for Approval' : 'Stock Count Posted',
      summary: `${countRef}: Counted ${entries.length} item${entries.length === 1 ? '' : 's'} (${matchedItems} matched, ${adjustedItems} adjusted)`,
      branchName: session?.activeBranch?.name || 'All Branches',
      entityRef: countRef,
      details: trimmedNote || undefined,
    })

    return {
      ref: countRef,
      countedItems: entries.length,
      matchedItems,
      adjustedItems,
      pendingApproval,
    }
  }

  // --- Transfers ---
  const createTransfer: WorkspaceDataContextValue['createTransfer'] = (input) => {
    const permitted = session?.activeBusiness.branches || []
    for (const branchId of [input.fromBranchId, input.toBranchId]) {
      if (!permitted.some((b) => b.id === branchId)) throw new Error('Choose branches assigned to your account.')
      if (!ws.branches.some((b) => canonicalBranchId(b.id) === branchId && b.status === 'Active')) throw new Error('Choose active source and destination branches.')
    }
    const id = `TRF-${crypto.randomUUID().toUpperCase()}`
    let created: StockTransfer | undefined
    demoMutate((current, acting) => {
      const source = current.balances.find((b) => b.productId === input.productId && b.branchId === input.fromBranchId)
      if (source && source.onHand < input.quantity) throw new Error('Transfer quantity exceeds available source stock.')
      const product = current.products.find((p) => p.id === input.productId)
      const destination = permitted.find((b) => b.id === input.toBranchId)
      const destinationMissing = !current.balances.some((b) => b.productId === input.productId && b.branchId === input.toBranchId)
      const prepared = destinationMissing && source && product && destination ? {
        ...current,
        balances: [...current.balances, { ...source, id: `bal_${product.id}_${destination.id}`, branchId: destination.id, branchName: destination.name, onHand: 0, reorder: product.reorderThreshold, revision: 0, initialized: false }],
      } : current
      const next = createLiveTransfer(prepared, { ...input, id }, acting, new Date().toISOString())
      created = next.transfers.find((t) => t.id === id)
      return next
    })
    if (!created) throw new Error('Unable to create transfer.')
    logAudit({ category: 'Stock', action: 'Transfer Drafted', summary: `${created.id}: ${created.dispatchedQty} units of ${created.productName} (${created.fromBranch} to ${created.toBranch})`, branchId: input.fromBranchId, branchName: created.fromBranch, entityRef: created.id })
    return created
  }

  const dispatchTransfer = (id: string) => {
    if (demoState.transfers.some((t) => t.id === id)) {
      demoMutate((current, acting) => advanceTransfer(current, id, 'dispatch', acting, new Date().toISOString()))
      const live = demoState.transfers.find((t) => t.id === id)!
      logAudit({ category: 'Stock', action: 'Transfer Dispatched', summary: `${id}: ${live.dispatchedQty} units dispatched`, branchId: live.fromBranchId, branchName: live.fromBranch, entityRef: id })
      return
    }
    const trf = ws.transfers.find((t) => t.id === id)
    setWs((prev) => ({
      ...prev,
      transfers: prev.transfers.map((t) =>
        t.id === id ? { ...t, status: 'Dispatched', updatedAt: 'Just now' } : t,
      ),
    }))
    if (trf) {
      logAudit({
        category: 'Stock',
        action: 'Transfer Dispatched',
        summary: `Dispatched ${trf.id} (${trf.dispatchedQty} × ${trf.productName}) to ${trf.toBranch}`,
        branchName: trf.fromBranch,
        entityRef: trf.id,
      })
    }
  }

  const receiveTransfer = (id: string, acceptedQty: number) => {
    const live = demoState.transfers.find((t) => t.id === id)
    if (live) {
      demoMutate((current, acting) => advanceTransfer(current, id, 'receive', acting, new Date().toISOString(), acceptedQty))
      const shortfall = live.dispatchedQty - acceptedQty
      logAudit({ category: 'Stock', action: shortfall > 0 ? 'Transfer Shortfall Recorded' : 'Transfer Received', summary: `${id}: accepted ${acceptedQty}/${live.dispatchedQty} units`, branchId: live.toBranchId, branchName: live.toBranch, entityRef: id })
      return { isShortfall: shortfall > 0, shortfall }
    }
    const target = ws.transfers.find((t) => t.id === id)
    if (!target) return { isShortfall: false, shortfall: 0 }
    if (!Number.isSafeInteger(acceptedQty) || acceptedQty < 0 || acceptedQty > target.dispatchedQty) throw new Error('Enter a whole received quantity between zero and the dispatched quantity.')
    const isShortfall = acceptedQty < target.dispatchedQty
    const shortfall = Math.max(0, target.dispatchedQty - acceptedQty)
    setWs((prev) => ({
      ...prev,
      transfers: prev.transfers.map((t) =>
        t.id === id
          ? {
              ...t,
              receivedQty: acceptedQty,
              status: isShortfall ? 'Shortfall' : 'Received',
              updatedAt: 'Just now',
            }
          : t,
      ),
    }))
    logAudit({
      category: 'Stock',
      action: isShortfall ? 'Transfer Shortfall Recorded' : 'Transfer Received',
      summary: `${target.id}: accepted ${acceptedQty}/${target.dispatchedQty} × ${target.productName} at ${target.toBranch}`,
      branchName: target.toBranch,
      entityRef: target.id,
    })
    return { isShortfall, shortfall }
  }

  const resolveShortfall: WorkspaceDataContextValue['resolveShortfall'] = (id, action = 'writeoff', quantity, reason = '') => {
    const live = demoState.transfers.find((t) => t.id === id)
    if (live) {
      demoMutate((current, acting) => advanceTransfer(current, id, action, acting, new Date().toISOString(), quantity, reason))
      logAudit({ category: 'Exceptions', action: 'Shortfall Reconciled', summary: `${id}: ${action}, quantity ${quantity ?? 'remaining'}; ${reason || 'Shortfall written off'}`, branchId: live.toBranchId, branchName: live.toBranch, entityRef: id })
      return
    }
    if (action !== 'writeoff') throw new Error('This historical sample has no linked stock ledger. Create a new transfer to demonstrate stock-backed resolution.')
    requireCapability(session?.activeBusiness.role, 'transfer.writeoff')
    const target = ws.transfers.find((t) => t.id === id)
    if (!target || target.status !== 'Shortfall') throw new Error('Only an open shortfall can be resolved.')
    const remaining = target.dispatchedQty - (target.receivedQty ?? 0) - (target.returnedQty ?? 0) - (target.writtenOffQty ?? 0)
    const qty = quantity ?? remaining
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > remaining) throw new Error('Enter a positive whole quantity no greater than the unresolved shortfall.')
    const decision = { action, quantity: qty, reason: reason.trim() || 'Shortfall written off', actor: user?.fullName || 'User', at: new Date().toISOString() }
    setWs((prev) => ({ ...prev, transfers: prev.transfers.map((t) => t.id === id ? { ...t, writtenOffQty: (t.writtenOffQty ?? 0) + qty, resolutions: [...(t.resolutions ?? []), decision], status: qty === remaining ? 'Received' : 'Shortfall', updatedAt: decision.at } : t) }))
    logAudit({ category: 'Exceptions', action: 'Shortfall Reconciled', summary: `${id}: writeoff ${qty}; ${decision.reason}`, branchName: target.toBranch, entityRef: id })
  }

  // --- Branch Lifecycle with Archive Blockers & Connected Plan Caps ---
  const getBranchArchiveBlockers = useCallback(
    (branchId: string): BranchArchiveBlocker[] => {
      const branch = ws.branches.find((b) => b.id === branchId)
      if (!branch) return []
      return branchArchiveBlockers(branch, demoState, ws.transfers, ws.tills)
    },
    [ws.branches, ws.transfers, ws.tills, demoState],
  )

  const addBranch: WorkspaceDataContextValue['addBranch'] = (input) => {
    requireExpansion(ws.subscription, ws.branches.filter((b) => b.status === 'Active').length, currentPlan.maxShops, 'shops')
    const makeHq = Boolean(input.isHeadquarters) || ws.branches.length === 0
    const created: BranchRow = {
      id: `br_${Date.now()}`,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      city: input.city.trim() || 'Accra',
      address: input.address.trim(),
      manager: input.manager.trim() || 'Unassigned',
      tillsCount: 0,
      staffCount: 0,
      openShifts: 0,
      isHeadquarters: makeHq,
      status: 'Active',
    }
    setWs((prev) => ({
      ...prev,
      branches: [
        ...prev.branches.map((b) => (makeHq ? { ...b, isHeadquarters: false } : b)),
        created,
      ],
    }))
    logAudit({
      category: 'Branches',
      action: 'Shop Created',
      summary: `Created shop "${created.name}" (${created.code}) in ${created.city}`,
      branchName: created.name,
      entityRef: created.code,
    })
    return created
  }

  const updateBranch: WorkspaceDataContextValue['updateBranch'] = (id, input) => {
    const existing = ws.branches.find((b) => b.id === id)
    if (!existing) return

    const nextName = input.name !== undefined ? input.name.trim() || existing.name : existing.name
    const nextCode =
      input.code !== undefined ? input.code.trim().toUpperCase() || existing.code : existing.code
    const nextPatch: Partial<BranchRow> = {
      ...input,
      ...(input.name !== undefined ? { name: nextName } : {}),
      ...(input.code !== undefined ? { code: nextCode } : {}),
      ...(input.city !== undefined ? { city: input.city.trim() || existing.city } : {}),
      ...(input.address !== undefined ? { address: input.address.trim() } : {}),
      ...(input.manager !== undefined ? { manager: input.manager.trim() || 'Unassigned' } : {}),
    }

    const oldNameKey = existing.name.toLowerCase()
    const renamed = nextName !== existing.name
    const promoteHq = input.isHeadquarters === true

    setWs((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => {
        if (b.id === id) return { ...b, ...nextPatch }
        if (promoteHq && b.isHeadquarters) return { ...b, isHeadquarters: false }
        return b
      }),
      staff: renamed
        ? prev.staff.map((member) => ({
            ...member,
            branches: member.branches.map((brName) =>
              brName.toLowerCase() === oldNameKey ? nextName : brName,
            ),
          }))
        : prev.staff,
    }))
    logAudit({
      category: 'Branches',
      action: 'Shop Updated',
      summary: `Updated shop details for "${nextName}"`,
      branchName: nextName,
      entityRef: nextCode,
    })
  }

  const toggleArchiveBranch: WorkspaceDataContextValue['toggleArchiveBranch'] = (id) => {
    const branch = ws.branches.find((b) => b.id === id)
    if (!branch) return { ok: false, message: 'Shop not found.' }

    if (branch.status === 'Active') {
      const blockers = getBranchArchiveBlockers(id)
      if (blockers.length > 0) {
        return {
          ok: false,
          message: `Cannot archive ${branch.name}: resolve ${blockers.length} active blocker${blockers.length > 1 ? 's' : ''} first.`,
          blockers,
        }
      }
      setWs((prev) => ({
        ...prev,
        branches: prev.branches.map((b) => (b.id === id ? { ...b, status: 'Archived' } : b)),
      }))
      logAudit({
        category: 'Branches',
        action: 'Shop Archived',
        summary: `Archived shop "${branch.name}" (${branch.code})`,
        branchName: branch.name,
        entityRef: branch.code,
      })
      return { ok: true, message: `${branch.name} archived.` }
    }

    // Reactivation consumes a shop entitlement just like creating a shop.
    try {
      requireExpansion(ws.subscription, ws.branches.filter((b) => b.status === 'Active').length, currentPlan.maxShops, 'shops')
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : 'Unable to reactivate shop.' }
    }

    setWs((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === id ? { ...b, status: 'Active' } : b)),
    }))
    logAudit({
      category: 'Branches',
      action: 'Shop Reactivated',
      summary: `Reactivated shop "${branch.name}" (${branch.code})`,
      branchName: branch.name,
      entityRef: branch.code,
    })
    return { ok: true, message: `${branch.name} reactivated.` }
  }

  // --- Staff Administration ---
  const addStaff: WorkspaceDataContextValue['addStaff'] = (input) => {
    const cleanName = input.name.trim()
    const cleanEmail = input.email.trim().toLowerCase()
    if (!cleanName || !cleanEmail) {
      throw new Error('Full name and work email are required.')
    }
    if (ws.staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
      throw new Error(`A staff member with email "${cleanEmail}" already exists.`)
    }
    requireExpansion(
      ws.subscription,
      expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited')
        .length,
      currentPlan.maxStaff,
      'staff',
    )
    const nowIso = new Date().toISOString()
    const member: StaffMember = {
      id: `stf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      email: cleanEmail,
      avatar: STAFF_AVATARS.grace,
      role: input.role,
      business: session?.activeBusiness,
      branches: input.branches,
      mfaEnabled: Boolean(input.mfaEnabled),
      status: 'Active',
      acceptedAt: nowIso,
    }
    setWs((prev) => ({ ...prev, staff: [member, ...prev.staff] }))
    logAudit({
      category: 'Staff',
      action: 'Staff Added',
      summary: `Added ${member.name} (${member.role}) to ${member.branches.join(', ')}`,
      branchName: member.branches[0] || 'All Branches',
      entityRef: member.email,
    })
    return member
  }

  const inviteStaff: WorkspaceDataContextValue['inviteStaff'] = (input) => {
    requireExpansion(ws.subscription, expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length, currentPlan.maxStaff, 'staff')
    const now = new Date()
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    const member: StaffMember = {
      id: `stf_${Date.now()}`,
      name: input.name,
      email: input.email,
      avatar: STAFF_AVATARS.grace,
      role: input.role,
      business: session?.activeBusiness,
      branches: input.branches,
      mfaEnabled: false,
      status: 'Invited',
      invitedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    }
    setWs((prev) => ({ ...prev, staff: [member, ...prev.staff] }))
    logAudit({
      category: 'Staff',
      action: 'Staff Invited',
      summary: `Invited ${member.name} (${member.role}) to ${member.branches.join(', ')}`,
      branchName: member.branches[0] || 'All Branches',
      entityRef: member.email,
    })
    return member
  }

  const updateStaff: WorkspaceDataContextValue['updateStaff'] = (id, input) => {
    const existing = ws.staff.find((s) => s.id === id)
    const cleanName = input.name.trim() || existing?.name || ''
    setWs((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id
          ? { ...s, ...input, name: cleanName, business: s.business || session?.activeBusiness }
          : s,
      ),
    }))
    logAudit({
      category: 'Staff',
      action: 'Staff Updated',
      summary: `Updated ${cleanName}: role ${input.role}, shops: ${input.branches.join(', ')}`,
      branchName: input.branches[0] || 'All Branches',
      entityRef: existing?.email || id,
    })
  }

  const resendStaffInvite = (id: string) => {
    const existing = ws.staff.find((s) => s.id === id)
    if (!existing || !['Invited', 'Expired'].includes(existing.status)) return
    const effectiveStaff = expireStaffInvites(ws.staff)
    const reserved = effectiveStaff.find((s) => s.id === id)?.status === 'Invited'
    requireExpansion(ws.subscription, effectiveStaff.filter((s) => s.status === 'Active' || s.status === 'Invited').length, currentPlan.maxStaff, 'staff', reserved ? 0 : 1)
    const now = new Date()
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    setWs((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id
          ? { ...s, status: 'Invited', invitedAt: now.toISOString(), expiresAt: expires.toISOString() }
          : s,
      ),
    }))
    if (existing) {
      logAudit({
        category: 'Staff',
        action: 'Invite Resent',
        summary: `Resent invitation link to ${existing.name} (${existing.email}) — expires in 7 days`,
        branchName: existing.branches[0] || 'All Branches',
        entityRef: existing.email,
      })
    }
  }

  const acceptStaffInvite = (id: string, name?: string): StaffMember => {
    const existing = ws.staff.find((s) => s.id === id)
    const accepted = acceptStaffInvitation(existing, name)
    requireExpansion(ws.subscription, expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length, currentPlan.maxStaff, 'staff', 0)
    setWs((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id
          ? accepted
          : s,
      ),
    }))
    if (existing) {
      logAudit({
        category: 'Staff',
        action: 'Invite Accepted',
        summary: `${existing.name} accepted invitation and joined as ${existing.role}`,
        branchName: existing.branches[0] || 'All Branches',
        entityRef: existing.email,
      })
    }
    return accepted
  }

  const toggleRevokeStaff = (id: string): StaffStatus | null => {
    const target = ws.staff.find((s) => s.id === id)
    if (!target || target.role === 'Owner') return null
    if (target.status === 'Revoked') requireExpansion(ws.subscription, expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length, currentPlan.maxStaff, 'staff')
    const nextStatus: StaffStatus = target.status === 'Revoked' ? 'Active' : 'Revoked'
    setWs((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === id ? { ...s, status: nextStatus } : s)),
    }))
    logAudit({
      category: 'Staff',
      action: nextStatus === 'Revoked' ? 'Staff Access Revoked' : 'Staff Access Restored',
      summary: `${nextStatus === 'Revoked' ? 'Revoked' : 'Restored'} access for ${target.name} (${target.role})`,
      branchName: target.branches[0] || 'All Branches',
      entityRef: target.email,
    })
    return nextStatus
  }

  // --- Subscription Lifecycle ---
  const setSubscriptionPlan: WorkspaceDataContextValue['setSubscriptionPlan'] = (planId) => {
    const plan = ws.plans.find((p) => p.id === planId) || SUBSCRIPTION_PLANS.find((p) => p.id === planId)
    if (!plan) return { ok: false, message: 'Plan not found.' }

    const error = planLimitError(plan, {
      shops: ws.branches.filter((b) => b.status === 'Active').length,
      tills: ws.tills.filter((t) => t.status !== 'Revoked').length,
      staff: expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length,
    })
    if (error) return { ok: false, message: error }

    setWs((prev) => ({
      ...prev,
      subscription: { ...prev.subscription, planId },
      platformBusinesses: prev.platformBusinesses.map((b) =>
        b.id === 'biz_apex_01'
          ? { ...b, planId, maxShops: plan.maxShops, mrr: plan.monthlyPrice }
          : b,
      ),
    }))
    logAudit({
      category: 'Subscription',
      action: 'Plan Changed',
      summary: `Updated plan to ${plan.name} (${plan.maxShops} shops, ${plan.maxStaff} staff)`,
      branchName: 'All Branches',
      entityRef: plan.id.toUpperCase(),
    })
    return {
      ok: true,
      message: `Subscription updated to ${plan.name} (${plan.maxShops} shops · ${plan.maxStaff} staff).`,
    }
  }

  const setSubscriptionBillingCycle = (cycle: 'monthly' | 'annual') => {
    setWs((prev) => ({
      ...prev,
      subscription: {
        ...prev.subscription,
        billingCycle: cycle,
        nextBillingDate: computeNextBillingDate(cycle),
      },
    }))
    logAudit({
      category: 'Subscription',
      action: 'Billing Cycle Changed',
      summary: `Switched billing cycle preference to ${cycle === 'annual' ? 'Annual (-15%)' : 'Monthly'}`,
      branchName: 'All Branches',
      entityRef: cycle.toUpperCase(),
    })
  }

  const setSubscriptionStatus = (status: SubscriptionStatus, reason?: string) => {
    setWs((prev) => ({
      ...prev,
      subscription: selectSubscriptionStatus(prev.subscription, status, reason),
      platformBusinesses: prev.platformBusinesses.map((b) =>
        b.id === 'biz_apex_01'
          ? {
              ...b,
              status,
              healthStatus:
                status === 'Suspended' || status === 'Cancelled'
                  ? 'Critical'
                  : status === 'Past Due' || status === 'Grace Period'
                    ? 'Degraded'
                    : 'Healthy',
            }
          : b,
      ),
    }))
    logAudit({
      category: 'Subscription',
      action: 'Subscription Status Changed',
      summary: `Subscription transitioned to "${status}"${reason ? ` — ${reason}` : ''}`,
      branchName: 'All Branches',
      entityRef: status.toUpperCase(),
    })
  }

  // --- Exceptions ---
  const addException: WorkspaceDataContextValue['addException'] = (item) => {
    requireCapability(session?.activeBusiness.role, 'sales.view')
    if (item.type !== 'Disputed Sale') throw new Error('Stock and sync exceptions are generated from their source records.')
    const sale = demoState.sales.find((s) => s.id === item.referenceId)
    if (!sale || !session?.activeBusiness.branches.some((b) => b.id === sale.branchId) || (session.activeBusiness.role === 'cashier' && sale.cashierId !== user?.id)) throw new Error('This sale is outside your assigned access.')
    if (!item.details.trim()) throw new Error('Record the customer dispute reason.')
    if (reviewCases.some((e) => e.type === 'Disputed Sale' && e.referenceId === sale.id && ['Open', 'Under Review'].includes(e.status))) throw new Error('This sale already has an open dispute.')
    const created: ExceptionItem = { ...item, id: `EXC-${crypto.randomUUID()}`, branchId: sale.branchId, branchName: sale.branchName, relatedId: sale.id, actionPath: `/sales?receipt=${encodeURIComponent(sale.id)}`, reportedBy: currentActor, createdAt: new Date().toISOString(), status: 'Open', history: [] }
    setWs((prev) => ({ ...prev, exceptions: [created, ...prev.exceptions] }))
    logAudit({ category: 'Exceptions', action: 'Sale Dispute Reported', summary: created.summary, branchId: sale.branchId, branchName: sale.branchName, entityRef: sale.id, details: item.details.trim() })
    return created
  }

  const resolveException = (id: string, decision: ExceptionStatus, note: string, outcome?: string) => {
    const target = reviewCases.find((e) => e.id === id)
    const updated = decideException(target, decision, note, outcome, demoState, session?.activeBusiness, currentActor, new Date().toISOString())
    setWs((prev) => ({ ...prev, exceptions: [updated, ...prev.exceptions.filter((e) => e.id !== id)] }))
    logAudit({ category: 'Exceptions', action: `Exception ${decision}`, summary: `${updated.id} (${updated.type}) marked ${decision}`, branchId: updated.branchId, branchName: updated.branchName, entityRef: updated.referenceId, details: `${outcome ? `${outcome}: ` : ''}${note.trim()}` })
  }

  // --- Platform Operator Console ---
  const updatePlatformBusiness: WorkspaceDataContextValue['updatePlatformBusiness'] = (
    id,
    patch,
    reason,
  ) => {
    const target = ws.platformBusinesses.find((b) => b.id === id)
    const nextPlan = patch.planId
      ? ws.plans.find((p) => p.id === patch.planId)
      : undefined
    if (patch.planId && !nextPlan) throw new Error('Plan not found.')
    if (target && nextPlan) {
      const oldPlan = ws.plans.find((p) => p.id === target.planId)
      if (id !== 'biz_apex_01' && target.activeStaff === undefined && oldPlan && nextPlan.maxStaff < oldPlan.maxStaff) throw new Error('Staff usage is unavailable for this account; cannot verify the downgrade.')
      const error = planLimitError(nextPlan, id === 'biz_apex_01' ? {
        shops: ws.branches.filter((b) => b.status === 'Active').length,
        tills: ws.tills.filter((t) => t.status !== 'Revoked').length,
        staff: expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length,
      } : { shops: target.activeShops, tills: target.activeTills, staff: target.activeStaff ?? 0 })
      if (error) throw new Error(error)
    }

    setWs((prev) => ({
      ...prev,
      platformBusinesses: prev.platformBusinesses.map((b) =>
        b.id === id
          ? {
              ...b,
              ...patch,
              maxShops: patch.maxShops ?? (nextPlan ? nextPlan.maxShops : b.maxShops),
              maxTills: patch.maxTills ?? (nextPlan ? nextPlan.maxTills : b.maxTills),
              maxStaff: patch.maxStaff ?? (nextPlan ? nextPlan.maxStaff : b.maxStaff),
              mrr:
                patch.status === 'Trial' || patch.status === 'Suspended' || patch.status === 'Cancelled'
                  ? 0
                  : nextPlan
                    ? nextPlan.monthlyPrice
                    : patch.status === 'Active' && b.mrr === 0
                      ? (prev.plans.find((p) => p.id === b.planId)?.monthlyPrice ?? b.mrr)
                      : b.mrr,
            }
          : b,
      ),
      subscription:
        id === 'biz_apex_01'
          ? {
              ...selectSubscriptionStatus(prev.subscription, patch.status ?? prev.subscription.status, reason),
              planId: patch.planId ?? prev.subscription.planId,
              status: patch.status ?? prev.subscription.status,
              statusReason: reason || prev.subscription.statusReason,
            }
          : prev.subscription,
    }))

    if (target) {
      logAudit({
        category: 'Platform',
        action: 'Tenant Account Updated',
        summary: `Platform operator updated ${target.name} (${patch.planId ? `plan → ${patch.planId}` : ''}${patch.planId && patch.status ? ', ' : ''}${patch.status ? `status → ${patch.status}` : ''})`,
        branchName: 'Platform Console',
        entityRef: target.id,
        details: reason,
      })
    }
  }

  const startSupportAccess: WorkspaceDataContextValue['startSupportAccess'] = (
    businessId,
    durationMinutes,
    reason,
  ) => {
    const target = ws.platformBusinesses.find((b) => b.id === businessId)
    const now = new Date()
    const expires = new Date(now.getTime() + durationMinutes * 60 * 1000)
    const sessionRecord: SupportAccessSession = {
      id: `SUP-${Date.now().toString().slice(-5)}`,
      businessId,
      businessName: target?.name || businessId,
      grantedBy: currentActor,
      reason,
      startedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      durationMinutes,
      status: 'Active',
    }
    setWs((prev) => ({ ...prev, supportSessions: [sessionRecord, ...prev.supportSessions] }))
    logAudit({
      category: 'Platform',
      action: 'Support Access Granted',
      summary: `Started ${durationMinutes}-min support session for ${sessionRecord.businessName}`,
      branchName: 'Platform Console',
      entityRef: sessionRecord.id,
      details: reason,
    })
    return sessionRecord
  }

  const revokeSupportAccess = (sessionId: string) => {
    const target = ws.supportSessions.find((s) => s.id === sessionId)
    setWs((prev) => ({
      ...prev,
      supportSessions: prev.supportSessions.map((s) =>
        s.id === sessionId ? { ...s, status: 'Revoked' } : s,
      ),
    }))
    if (target) {
      logAudit({
        category: 'Platform',
        action: 'Support Access Revoked',
        summary: `Revoked support session ${target.id} for ${target.businessName}`,
        branchName: 'Platform Console',
        entityRef: target.id,
      })
    }
  }

  // --- Customers ---
  const addCustomer: WorkspaceDataContextValue['addCustomer'] = (input) => {
    const created: CustomerRecord = {
      id: `cust_${Date.now()}`,
      name: input.name.trim(),
      phone: input.phone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      company: input.company?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    }
    setWs((prev) => ({ ...prev, customers: [created, ...prev.customers] }))
    logAudit({
      category: 'Sales',
      action: 'Customer Added',
      summary: `Added customer "${created.name}"${created.company ? ` (${created.company})` : ''}`,
      branchName: session?.activeBranch?.name || 'All Branches',
      entityRef: created.id,
    })
    return created
  }

  const updateCustomer: WorkspaceDataContextValue['updateCustomer'] = (id, input) => {
    setWs((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === id
          ? {
              ...c,
              ...input,
              name: input.name !== undefined ? input.name.trim() : c.name,
              phone: input.phone !== undefined ? input.phone.trim() || undefined : c.phone,
              email: input.email !== undefined ? input.email.trim() || undefined : c.email,
              company: input.company !== undefined ? input.company.trim() || undefined : c.company,
              notes: input.notes !== undefined ? input.notes.trim() || undefined : c.notes,
            }
          : c,
      ),
    }))
    logAudit({
      category: 'Sales',
      action: 'Customer Updated',
      summary: `Updated customer ${input.name || id}`,
      branchName: session?.activeBranch?.name || 'All Branches',
      entityRef: id,
    })
  }

  const upsertCustomerFromSale: WorkspaceDataContextValue['upsertCustomerFromSale'] = (
    name,
    phone,
  ) => {
    const cleanName = name.trim()
    const cleanPhone = phone?.trim() || undefined
    const existing = ws.customers.find(
      (c) =>
        c.name.toLowerCase() === cleanName.toLowerCase() ||
        (cleanPhone && c.phone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')),
    )
    if (existing) {
      if (cleanPhone && !existing.phone) {
        updateCustomer(existing.id, { phone: cleanPhone })
      }
      return existing
    }
    return addCustomer({ name: cleanName, phone: cleanPhone })
  }

  // --- Expenses ---
  const addExpense: WorkspaceDataContextValue['addExpense'] = (input) => {
    const year = (input.date || new Date().toISOString()).slice(0, 4) || '2026'
    const existingIds = new Set(ws.expenses.map((e) => e.id))
    let maxSeq = ws.expenses.length + 11
    for (const exp of ws.expenses) {
      const m = exp.id.match(/(\d+)$/)
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]))
    }
    let nextSeq = maxSeq + 1
    let nextId = `EXP-${year}-${String(nextSeq).padStart(3, '0')}`
    while (existingIds.has(nextId)) {
      nextSeq += 1
      nextId = `EXP-${year}-${String(nextSeq).padStart(3, '0')}`
    }

    const created: ExpenseRecord = {
      ...input,
      id: nextId,
      title: input.title.trim(),
      vendor: input.vendor.trim(),
      amount: Number(Math.max(0, input.amount).toFixed(2)),
      reference: input.reference?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
    }
    setWs((prev) => ({ ...prev, expenses: [created, ...prev.expenses] }))
    logAudit({
      category: 'Sales',
      action: 'Expense Recorded',
      summary: `Recorded ${created.category} expense "${created.title}" (${session?.activeBusiness.currency || 'GHS'} ${created.amount.toFixed(2)})`,
      branchName: created.branchName,
      entityRef: created.id,
    })
    return created
  }

  const updateExpense: WorkspaceDataContextValue['updateExpense'] = (id, input) => {
    const nextPatch: Partial<ExpenseRecord> = {
      ...input,
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.vendor !== undefined ? { vendor: input.vendor.trim() } : {}),
      ...(input.amount !== undefined
        ? { amount: Number(Math.max(0, input.amount).toFixed(2)) }
        : {}),
      ...(input.reference !== undefined ? { reference: input.reference.trim() || undefined } : {}),
      ...(input.notes !== undefined ? { notes: input.notes.trim() || undefined } : {}),
    }
    setWs((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...nextPatch } : e)),
    }))
    logAudit({
      category: 'Sales',
      action: 'Expense Updated',
      summary: `Updated expense ${nextPatch.title || id}`,
      branchName: input.branchName || session?.activeBranch?.name || 'All Branches',
      entityRef: id,
    })
  }

  const markExpensePaid = (id: string) => {
    const target = ws.expenses.find((e) => e.id === id)
    if (!target || target.status === 'Paid') return
    setWs((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, status: 'Paid' } : e)),
    }))
    logAudit({
      category: 'Sales',
      action: 'Expense Marked Paid',
      summary: `Marked "${target.title}" (${target.amount.toFixed(2)}) as Paid`,
      branchName: target.branchName,
      entityRef: target.id,
    })
  }

  const deleteExpense: WorkspaceDataContextValue['deleteExpense'] = (id) => {
    const target = ws.expenses.find((e) => e.id === id)
    if (!target) return { ok: false, message: 'Expense not found.' }
    setWs((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }))
    logAudit({
      category: 'Sales',
      action: 'Expense Deleted',
      summary: `Deleted expense "${target.title}" (${session?.activeBusiness.currency || 'GHS'} ${target.amount.toFixed(2)})`,
      branchName: target.branchName,
      entityRef: target.id,
    })
    return { ok: true, message: `Deleted expense "${target.title}".` }
  }

  // --- Suppliers ---
  const addSupplier: WorkspaceDataContextValue['addSupplier'] = (input) => {
    const created: SupplierRecord = {
      id: `sup_${Date.now()}`,
      name: input.name.trim(),
      contactName: input.contactName?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      paymentTerms: input.paymentTerms.trim() || 'Net 30',
      outstandingBalance: Number(Math.max(0, input.outstandingBalance || 0).toFixed(2)),
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
      payments: [],
    }
    setWs((prev) => ({ ...prev, suppliers: [created, ...prev.suppliers] }))
    logAudit({
      category: 'Stock',
      action: 'Supplier Added',
      summary: `Added supplier "${created.name}" (${created.paymentTerms})`,
      branchName: 'All Branches',
      entityRef: created.id,
    })
    return created
  }

  const updateSupplier: WorkspaceDataContextValue['updateSupplier'] = (id, input) => {
    const existing = ws.suppliers.find((s) => s.id === id)
    if (!existing) return

    const nextName = input.name !== undefined ? input.name.trim() || existing.name : existing.name
    const nextPatch: Partial<SupplierRecord> = {
      ...(input.name !== undefined ? { name: nextName } : {}),
      ...(input.contactName !== undefined ? { contactName: input.contactName.trim() || undefined } : {}),
      ...(input.phone !== undefined ? { phone: input.phone.trim() || undefined } : {}),
      ...(input.email !== undefined ? { email: input.email.trim() || undefined } : {}),
      ...(input.paymentTerms !== undefined
        ? { paymentTerms: input.paymentTerms.trim() || 'Net 30' }
        : {}),
      ...(input.outstandingBalance !== undefined
        ? { outstandingBalance: Number(Math.max(0, input.outstandingBalance || 0).toFixed(2)) }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes.trim() || undefined } : {}),
    }

    const oldNameKey = existing.name.toLowerCase()
    const renamed = nextName !== existing.name

    setWs((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, ...nextPatch } : s)),
      deliveries: renamed
        ? prev.deliveries.map((d) =>
            d.supplier.toLowerCase() === oldNameKey ? { ...d, supplier: nextName } : d,
          )
        : prev.deliveries,
    }))
    logAudit({
      category: 'Stock',
      action: 'Supplier Updated',
      summary: `Updated supplier "${nextName}"`,
      branchName: 'All Branches',
      entityRef: id,
    })
  }

  const deleteSupplier: WorkspaceDataContextValue['deleteSupplier'] = (id) => {
    const target = ws.suppliers.find((s) => s.id === id)
    if (!target) return { ok: false, message: 'Supplier not found.' }

    const linkedDeliveries = ws.deliveries.filter(
      (d) => d.supplier.toLowerCase() === target.name.toLowerCase(),
    ).length
    if (linkedDeliveries > 0) {
      return {
        ok: false,
        message: `Cannot delete "${target.name}" because ${linkedDeliveries} posted deliver${
          linkedDeliveries === 1 ? 'y is' : 'ies are'
        } linked to it.`,
      }
    }

    if (target.outstandingBalance > 0) {
      return {
        ok: false,
        message: `Cannot delete "${target.name}" while an unpaid balance remains. Settle the balance first.`,
      }
    }

    setWs((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== id),
    }))
    logAudit({
      category: 'Stock',
      action: 'Supplier Deleted',
      summary: `Deleted supplier "${target.name}"`,
      branchName: 'All Branches',
      entityRef: target.id,
    })
    return { ok: true, message: `Deleted supplier "${target.name}".` }
  }

  const recordSupplierPayment: WorkspaceDataContextValue['recordSupplierPayment'] = (
    id,
    amount,
    reference,
    method: SupplierPaymentMethod = 'Bank Transfer',
  ) => {
    const target = ws.suppliers.find((s) => s.id === id)
    if (!target) return { ok: false, message: 'Supplier not found.' }

    const currency = session?.activeBusiness.currency || 'GHS'
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, message: 'Enter a payment amount greater than zero.' }
    }

    const roundedAmount = Number(amount.toFixed(2))
    const currentBalance = Number(target.outstandingBalance.toFixed(2))
    if (roundedAmount > currentBalance) {
      return {
        ok: false,
        message: `Payment cannot exceed the outstanding balance (${currency} ${currentBalance.toFixed(2)}).`,
      }
    }

    const cleanRef = reference?.trim() || undefined
    const payment: SupplierPaymentRecord = {
      id: `SPAY-${Date.now().toString().slice(-6)}`,
      amount: roundedAmount,
      method,
      reference: cleanRef,
      recordedBy: user?.fullName || 'Owner',
      recordedAt: new Date().toISOString(),
    }

    setWs((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === id
          ? {
              ...s,
              outstandingBalance: Number(Math.max(0, s.outstandingBalance - roundedAmount).toFixed(2)),
              payments: [payment, ...(s.payments || [])],
            }
          : s,
      ),
    }))
    logAudit({
      category: 'Stock',
      action: 'Supplier Payment Recorded',
      summary: `Paid ${currency} ${roundedAmount.toFixed(2)} via ${method} to ${target.name}${
        cleanRef ? ` (Ref: ${cleanRef})` : ''
      }`,
      branchName: 'All Branches',
      entityRef: target.id,
    })
    return {
      ok: true,
      message: `Recorded ${method} payment of ${currency} ${roundedAmount.toFixed(2)} to ${target.name}.`,
      payment,
    }
  }

  // --- Plan Upgrade Checkout & Auto-Invoicing ---
  const upgradeSubscriptionWithInvoice: WorkspaceDataContextValue['upgradeSubscriptionWithInvoice'] = ({
    planId,
    billingCycle,
    paymentMethod,
    paymentReference,
  }) => {
    const plan = ws.plans.find((p) => p.id === planId) || SUBSCRIPTION_PLANS.find((p) => p.id === planId)
    if (!plan) return { ok: false, message: 'Selected plan not found.' }

    const limitErr = planLimitError(plan, {
      shops: ws.branches.filter((b) => b.status === 'Active').length,
      tills: ws.tills.filter((t) => t.status !== 'Revoked').length,
      staff: expireStaffInvites(ws.staff).filter((s) => s.status === 'Active' || s.status === 'Invited').length,
    })
    if (limitErr) return { ok: false, message: limitErr }

    const now = new Date()
    const billedAmount = getBilledTotal(plan.monthlyPrice, billingCycle)
    const invId = generateNextInvoiceId(ws.subscription.invoices, now)
    const todayLabel = now.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    const nextBillingDate = computeNextBillingDate(billingCycle, now)
    const refSuffix = paymentReference?.trim() ? ` · Ref ${paymentReference.trim()}` : ''

    setWs((prev) => ({
      ...prev,
      subscription: {
        ...prev.subscription,
        planId,
        billingCycle,
        status: 'Active',
        statusReason: undefined,
        nextBillingDate,
        invoices: [
          {
            id: invId,
            date: todayLabel,
            plan: `${plan.name} (${billingCycle === 'annual' ? 'Annual' : 'Monthly'} · ${paymentMethod}${refSuffix})`,
            amount: billedAmount,
            status: 'Paid',
          },
          ...prev.subscription.invoices,
        ],
      },
      platformBusinesses: prev.platformBusinesses.map((b) =>
        b.id === 'biz_apex_01'
          ? {
              ...b,
              planId,
              status: 'Active',
              maxShops: plan.maxShops,
              mrr: plan.monthlyPrice,
              healthStatus: 'Healthy',
            }
          : b,
      ),
    }))

    logAudit({
      category: 'Subscription',
      action: 'Plan Updated & Invoiced',
      summary: `Switched to ${plan.name} (${billingCycle}) via ${paymentMethod}${refSuffix} — Invoice ${invId} (${billedAmount.toFixed(2)})`,
      branchName: 'All Branches',
      entityRef: invId,
    })

    return {
      ok: true,
      invoiceId: invId,
      message: `Switched to ${plan.name} (${plan.maxShops} shops · ${plan.maxStaff} staff). Invoice ${invId} added to Billing History.`,
    }
  }

  // --- Platform Company Onboarding ---
  const onboardPlatformBusiness: WorkspaceDataContextValue['onboardPlatformBusiness'] = (input) => {
    const plan = ws.plans.find((p) => p.id === input.planId) || ws.plans[1] || SUBSCRIPTION_PLANS[1]
    const billingCycle = input.billingCycle || 'monthly'
    const trialDays = input.trialDays ?? 14
    const today = new Date()
    const trialEnd = new Date(today.getTime() + trialDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const nextRenewal = new Date(
      today.getTime() + (billingCycle === 'annual' ? 365 : 30) * 24 * 60 * 60 * 1000,
    )
      .toISOString()
      .slice(0, 10)
    const slug =
      input.slug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') || `company-${Date.now().toString().slice(-4)}`
    const created: PlatformBusinessAccount = {
      id: `biz_${slug.replace(/-/g, '_').slice(0, 14)}_${Date.now().toString().slice(-3)}`,
      name: input.name.trim(),
      slug,
      ownerName: input.ownerName.trim(),
      ownerEmail: input.ownerEmail.trim().toLowerCase(),
      country: input.country.trim() || 'Ghana',
      currency: input.currency.trim().toUpperCase() || 'GHS',
      planId: plan.id,
      billingCycle,
      status: input.status,
      activeShops: 1,
      maxShops: plan.maxShops,
      activeTills: 1,
      maxTills: plan.maxTills,
      activeStaff: 1,
      maxStaff: plan.maxStaff,
      onlineTills: 1,
      pendingSyncEvents: 0,
      mrr: input.status === 'Trial' ? 0 : plan.monthlyPrice,
      createdAt: today.toISOString().slice(0, 10),
      renewalDate: input.status === 'Trial' ? trialEnd : nextRenewal,
      trialEndsAt: input.status === 'Trial' ? trialEnd : undefined,
      lastActivityAt: 'Just now',
      healthStatus: 'Healthy',
    }
    const billedAmount =
      billingCycle === 'annual' ? Math.round(plan.monthlyPrice * 0.85 * 12) : plan.monthlyPrice
    const initialInvoice: PlatformInvoice | null =
      input.status === 'Active'
        ? {
            id: `PINV-2026-${String(ws.platformInvoices.length + 109).padStart(3, '0')}`,
            businessId: created.id,
            businessName: created.name,
            planId: plan.id,
            billingCycle,
            amount: billedAmount,
            currency: created.currency,
            issuedAt: today.toISOString().slice(0, 10),
            dueAt: today.toISOString().slice(0, 10),
            paidAt: today.toISOString().slice(0, 10),
            status: 'Paid',
            paymentMethod: 'Bank Transfer',
            notes: `Initial onboarding invoice (${plan.name} · ${billingCycle})`,
          }
        : null

    setWs((prev) => ({
      ...prev,
      platformBusinesses: [created, ...prev.platformBusinesses],
      platformInvoices: initialInvoice ? [initialInvoice, ...prev.platformInvoices] : prev.platformInvoices,
      platformUsers: [
        {
          id: `pu_${Date.now()}`,
          name: created.ownerName,
          email: created.ownerEmail,
          businessId: created.id,
          businessName: created.name,
          role: 'Business Owner',
          branchScope: input.hqBranchName.trim(),
          mfaEnabled: true,
          status: 'Active',
          lastLoginAt: 'Just now',
        },
        ...prev.platformUsers,
      ],
      platformTerminals: [
        {
          id: `pterm_${Date.now()}`,
          code: `${input.hqBranchCode.trim().toUpperCase()}-TILL-01`,
          name: `${input.hqBranchName.trim()} Counter 1`,
          businessId: created.id,
          businessName: created.name,
          branchName: input.hqBranchName.trim(),
          status: 'Online',
          appVersion: 'v2.4.1',
          lastSyncAt: 'Just now',
          pendingOfflineTx: 0,
          activeCashier: created.ownerName,
        },
        ...prev.platformTerminals,
      ],
      merchantFeatureFlags: {
        ...prev.merchantFeatureFlags,
        [created.id]: {
          offlinePos: true,
          multiWarehouse: plan.id !== 'starter',
          apiAccess: plan.id === 'enterprise',
          advancedReports: plan.id !== 'starter',
        },
      },
    }))
    logAudit({
      category: 'Platform',
      action: 'Company Onboarded',
      summary: `Onboarded "${created.name}" (${plan.name} · ${created.status}) with HQ "${input.hqBranchName.trim()}" (${input.hqBranchCode.trim().toUpperCase()})`,
      branchName: 'Platform Console',
      entityRef: created.id,
      details: `Owner: ${created.ownerName} (${created.ownerEmail}) · City: ${input.hqCity.trim()}`,
    })
    return created
  }

  const issuePlatformInvoice: WorkspaceDataContextValue['issuePlatformInvoice'] = (input) => {
    const biz = ws.platformBusinesses.find((b) => b.id === input.businessId)
    const today = new Date().toISOString().slice(0, 10)
    const created: PlatformInvoice = {
      id: `PINV-2026-${String(ws.platformInvoices.length + 109).padStart(3, '0')}`,
      businessId: input.businessId,
      businessName: biz?.name || input.businessId,
      planId: input.planId,
      billingCycle: input.billingCycle,
      amount: Math.max(0, input.amount),
      currency: biz?.currency || 'GHS',
      issuedAt: today,
      dueAt: input.dueAt || today,
      paidAt: input.status === 'Paid' ? today : undefined,
      status: input.status,
      paymentMethod: input.paymentMethod || 'Bank Transfer',
      notes: input.notes?.trim() || undefined,
    }
    setWs((prev) => ({
      ...prev,
      platformInvoices: [created, ...prev.platformInvoices],
    }))
    logAudit({
      category: 'Platform',
      action: 'Invoice Issued',
      summary: `Issued ${created.id} (${created.currency} ${created.amount.toFixed(2)} · ${created.status}) to ${created.businessName}`,
      branchName: 'Platform Console',
      entityRef: created.id,
      details: created.notes,
    })
    return created
  }

  const markPlatformInvoicePaid = (invoiceId: string) => {
    const target = ws.platformInvoices.find((inv) => inv.id === invoiceId)
    if (!target || target.status === 'Paid' || target.status === 'Void') return
    const today = new Date().toISOString().slice(0, 10)
    setWs((prev) => ({
      ...prev,
      platformInvoices: prev.platformInvoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, status: 'Paid', paidAt: today } : inv,
      ),
      platformBusinesses: prev.platformBusinesses.map((b) => {
        if (b.id !== target.businessId) return b
        const plan = prev.plans.find((p) => p.id === b.planId)
        if (b.status === 'Past Due' || b.status === 'Grace Period' || b.status === 'Suspended' || b.status === 'Trial') {
          return {
            ...b,
            status: 'Active',
            mrr: plan?.monthlyPrice ?? b.mrr,
            healthStatus: b.pendingSyncEvents > 0 ? 'Degraded' : 'Healthy',
          }
        }
        return b
      }),
    }))
    logAudit({
      category: 'Platform',
      action: 'Invoice Marked Paid',
      summary: `Marked ${target.id} (${target.currency} ${target.amount.toFixed(2)}) Paid for ${target.businessName}`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const voidPlatformInvoice = (invoiceId: string, reason: string) => {
    const target = ws.platformInvoices.find((inv) => inv.id === invoiceId)
    if (!target || target.status === 'Void') return
    setWs((prev) => ({
      ...prev,
      platformInvoices: prev.platformInvoices.map((inv) =>
        inv.id === invoiceId
          ? { ...inv, status: 'Void', notes: `${inv.notes ? `${inv.notes} · ` : ''}Voided: ${reason}` }
          : inv,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Invoice Voided',
      summary: `Voided invoice ${target.id} for ${target.businessName}`,
      branchName: 'Platform Console',
      entityRef: target.id,
      details: reason,
    })
  }

  const sendInvoiceReminder = (invoiceId: string) => {
    const target = ws.platformInvoices.find((inv) => inv.id === invoiceId)
    if (!target) return
    const biz = ws.platformBusinesses.find((b) => b.id === target.businessId)
    logAudit({
      category: 'Platform',
      action: 'Payment Reminder Sent',
      summary: `Sent payment reminder for ${target.id} (${target.currency} ${target.amount.toFixed(2)}) to ${biz?.ownerEmail || target.businessName}`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const extendPlatformTrial = (businessId: string, days: number, reason: string) => {
    const target = ws.platformBusinesses.find((b) => b.id === businessId)
    if (!target) return
    const baseDate = target.trialEndsAt ? new Date(target.trialEndsAt) : new Date()
    const nextDate = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    setWs((prev) => ({
      ...prev,
      platformBusinesses: prev.platformBusinesses.map((b) =>
        b.id === businessId ? { ...b, status: 'Trial', trialEndsAt: nextDate, renewalDate: nextDate } : b,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Trial Extended',
      summary: `Extended trial for ${target.name} by ${days} days (until ${nextDate})`,
      branchName: 'Platform Console',
      entityRef: target.id,
      details: reason,
    })
  }

  const createSubscriptionPlan: WorkspaceDataContextValue['createSubscriptionPlan'] = (
    input,
    reason,
  ) => {
    const baseSlug =
      input.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `plan-${Date.now().toString().slice(-4)}`
    const uniqueId = ws.plans.some((p) => p.id === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-3)}`
      : baseSlug
    const created: SubscriptionPlan = {
      id: uniqueId,
      name: input.name.trim(),
      monthlyPrice: Math.max(0, input.monthlyPrice),
      maxShops: Math.max(1, input.maxShops),
      maxTills: Math.max(1, input.maxTills),
      maxStaff: Math.max(1, input.maxStaff),
      features: input.features.length > 0 ? input.features : ['Offline POS & sync'],
    }
    setWs((prev) => ({ ...prev, plans: [...prev.plans, created] }))
    logAudit({
      category: 'Platform',
      action: 'Plan Created',
      summary: `Created new plan "${created.name}" (GHS ${created.monthlyPrice}/mo · ${created.maxShops} shops)`,
      branchName: 'Platform Console',
      entityRef: created.id,
      details: reason,
    })
    return created
  }

  const updateSubscriptionPlanConfig: WorkspaceDataContextValue['updateSubscriptionPlanConfig'] = (
    planId,
    patch,
    reason,
  ) => {
    setWs((prev) => {
      const nextPlans = prev.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p))
      const updated = nextPlans.find((p) => p.id === planId)
      return {
        ...prev,
        plans: nextPlans,
        platformBusinesses: updated
          ? prev.platformBusinesses.map((b) =>
              b.planId === planId
                ? {
                    ...b,
                    maxShops: updated.maxShops,
                    maxTills: updated.maxTills,
                    maxStaff: updated.maxStaff,
                    mrr:
                      b.status === 'Trial' || b.status === 'Suspended' || b.status === 'Cancelled'
                        ? 0
                        : updated.monthlyPrice,
                  }
                : b,
            )
          : prev.platformBusinesses,
      }
    })
    logAudit({
      category: 'Platform',
      action: 'SaaS Plan Updated',
      summary: `Updated ${planId.toUpperCase()} plan pricing & quotas`,
      branchName: 'Platform Console',
      entityRef: planId,
      details: reason,
    })
  }

  const updatePlatformSettings: WorkspaceDataContextValue['updatePlatformSettings'] = (patch) => {
    setWs((prev) => ({
      ...prev,
      platformSettings: { ...prev.platformSettings, ...patch },
    }))
    logAudit({
      category: 'Platform',
      action: 'Platform Policy Updated',
      summary: `Updated global platform policy settings`,
      branchName: 'Platform Console',
      entityRef: 'platform_settings',
      details: Object.keys(patch).join(', '),
    })
  }

  const flagPlatformTransaction: WorkspaceDataContextValue['flagPlatformTransaction'] = (
    txId,
    flag,
    reason,
  ) => {
    const target = ws.platformTransactions.find((t) => t.id === txId)
    if (!target) return
    setWs((prev) => ({
      ...prev,
      platformTransactions: prev.platformTransactions.map((t) =>
        t.id === txId
          ? {
              ...t,
              status: flag ? 'Flagged' : 'Completed',
              flagReason: flag ? reason || 'Flagged for fraud/compliance review' : undefined,
            }
          : t,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: flag ? 'Transaction Flagged' : 'Transaction Cleared',
      summary: `${flag ? 'Flagged' : 'Cleared'} ${target.reference} (${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.reference,
      details: reason,
    })
  }

  const settlePlatformTransaction: WorkspaceDataContextValue['settlePlatformTransaction'] = (
    txId,
  ) => {
    const target = ws.platformTransactions.find((t) => t.id === txId)
    if (!target || target.settlementStatus === 'Settled') return
    setWs((prev) => ({
      ...prev,
      platformTransactions: prev.platformTransactions.map((t) =>
        t.id === txId ? { ...t, settlementStatus: 'Settled' } : t,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Transaction Settled',
      summary: `Reconciled settlement for ${target.reference} (${target.currency} ${target.amount.toFixed(2)} · ${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.reference,
    })
  }

  const togglePlatformUserStatus: WorkspaceDataContextValue['togglePlatformUserStatus'] = (userId) => {
    const target = ws.platformUsers.find((u) => u.id === userId)
    if (!target) return
    const nextStatus = target.status === 'Suspended' ? 'Active' : 'Suspended'
    setWs((prev) => ({
      ...prev,
      platformUsers: prev.platformUsers.map((u) =>
        u.id === userId ? { ...u, status: nextStatus } : u,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextStatus === 'Suspended' ? 'User Suspended' : 'User Reactivated',
      summary: `${nextStatus === 'Suspended' ? 'Suspended' : 'Reactivated'} ${target.name} (${target.role} · ${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const addPlatformAdmin: WorkspaceDataContextValue['addPlatformAdmin'] = (input) => {
    const created: PlatformAdminMember = {
      id: `adm_${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || undefined,
      role: input.role,
      department: input.department.trim() || 'Platform Operations',
      mfaEnabled: input.mfaEnabled,
      status: input.status || 'Invited',
      lastLoginAt: input.status === 'Active' ? 'Just now' : 'Pending invite',
      createdAt: new Date().toISOString().slice(0, 10),
    }
    setWs((prev) => ({ ...prev, platformAdmins: [created, ...prev.platformAdmins] }))
    logAudit({
      category: 'Platform',
      action: 'Platform Staff Added',
      summary: `Added ${created.name} (${created.role} · ${created.email}) to Super Admin team`,
      branchName: 'Platform Console',
      entityRef: created.id,
      details: `Department: ${created.department} · Status: ${created.status}`,
    })
    return created
  }

  const updatePlatformAdmin: WorkspaceDataContextValue['updatePlatformAdmin'] = (id, patch) => {
    const target = ws.platformAdmins.find((a) => a.id === id)
    if (!target) return
    setWs((prev) => ({
      ...prev,
      platformAdmins: prev.platformAdmins.map((a) =>
        a.id === id
          ? {
              ...a,
              ...patch,
              name: patch.name !== undefined ? patch.name.trim() : a.name,
              email: patch.email !== undefined ? patch.email.trim().toLowerCase() : a.email,
              phone: patch.phone !== undefined ? patch.phone.trim() || undefined : a.phone,
              department: patch.department !== undefined ? patch.department.trim() : a.department,
            }
          : a,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Platform Staff Updated',
      summary: `Updated ${patch.name || target.name} (${patch.role || target.role})`,
      branchName: 'Platform Console',
      entityRef: id,
    })
  }

  const togglePlatformAdminStatus: WorkspaceDataContextValue['togglePlatformAdminStatus'] = (id) => {
    const target = ws.platformAdmins.find((a) => a.id === id)
    if (!target || target.isRoot) return
    const nextStatus = target.status === 'Suspended' ? 'Active' : 'Suspended'
    setWs((prev) => ({
      ...prev,
      platformAdmins: prev.platformAdmins.map((a) =>
        a.id === id ? { ...a, status: nextStatus } : a,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextStatus === 'Suspended' ? 'Platform Staff Suspended' : 'Platform Staff Activated',
      summary: `${nextStatus === 'Suspended' ? 'Suspended' : 'Activated'} ${target.name} (${target.role})`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const resendPlatformAdminInvite: WorkspaceDataContextValue['resendPlatformAdminInvite'] = (id) => {
    const target = ws.platformAdmins.find((a) => a.id === id)
    if (!target) return
    logAudit({
      category: 'Platform',
      action: 'Platform Invite Resent',
      summary: `Resent platform staff invite to ${target.email} (${target.role})`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const syncPlatformTerminal: WorkspaceDataContextValue['syncPlatformTerminal'] = (terminalId) => {
    const target = ws.platformTerminals.find((t) => t.id === terminalId)
    if (!target || target.status === 'Revoked') return
    setWs((prev) => ({
      ...prev,
      platformTerminals: prev.platformTerminals.map((t) =>
        t.id === terminalId
          ? { ...t, status: 'Online', lastSyncAt: 'Just now', pendingOfflineTx: 0 }
          : t,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Terminal Force Synced',
      summary: `Synced ${target.pendingOfflineTx} offline events on ${target.code} (${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.code,
    })
  }

  const togglePlatformTerminalRevoke: WorkspaceDataContextValue['togglePlatformTerminalRevoke'] = (
    terminalId,
  ) => {
    const target = ws.platformTerminals.find((t) => t.id === terminalId)
    if (!target) return
    const nextStatus = target.status === 'Revoked' ? 'Online' : 'Revoked'
    setWs((prev) => ({
      ...prev,
      platformTerminals: prev.platformTerminals.map((t) =>
        t.id === terminalId ? { ...t, status: nextStatus, lastSyncAt: nextStatus === 'Online' ? 'Just now' : t.lastSyncAt } : t,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextStatus === 'Revoked' ? 'Terminal Revoked' : 'Terminal Reactivated',
      summary: `${nextStatus === 'Revoked' ? 'Revoked' : 'Reactivated'} terminal ${target.code} (${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.code,
    })
  }

  const togglePaymentGateway: WorkspaceDataContextValue['togglePaymentGateway'] = (gatewayId) => {
    const target = ws.paymentGateways.find((g) => g.id === gatewayId)
    if (!target) return
    const nextEnabled = !target.enabled
    setWs((prev) => ({
      ...prev,
      paymentGateways: prev.paymentGateways.map((g) =>
        g.id === gatewayId ? { ...g, enabled: nextEnabled } : g,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextEnabled ? 'Payment Gateway Enabled' : 'Payment Gateway Disabled',
      summary: `${nextEnabled ? 'Enabled' : 'Disabled'} ${target.name} across the POS platform`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const updateMerchantFeatureFlags: WorkspaceDataContextValue['updateMerchantFeatureFlags'] = (
    businessId,
    patch,
  ) => {
    const target = ws.platformBusinesses.find((b) => b.id === businessId)
    setWs((prev) => {
      const current: MerchantFeatureFlags = prev.merchantFeatureFlags[businessId] ?? {
        offlinePos: true,
        multiWarehouse: false,
        apiAccess: false,
        advancedReports: false,
      }
      return {
        ...prev,
        merchantFeatureFlags: {
          ...prev.merchantFeatureFlags,
          [businessId]: { ...current, ...patch },
        },
      }
    })
    logAudit({
      category: 'Platform',
      action: 'Merchant Feature Flags Updated',
      summary: `Updated module flags for ${target?.name || businessId}`,
      branchName: 'Platform Console',
      entityRef: businessId,
      details: Object.entries(patch)
        .map(([k, v]) => `${k}=${v}`)
        .join(', '),
    })
  }

  const updateSecurityAlertStatus: WorkspaceDataContextValue['updateSecurityAlertStatus'] = (
    alertId,
    status,
    note,
  ) => {
    const target = ws.securityAlerts.find((a) => a.id === alertId)
    if (!target) return
    setWs((prev) => ({
      ...prev,
      securityAlerts: prev.securityAlerts.map((a) =>
        a.id === alertId ? { ...a, status, resolutionNote: note || a.resolutionNote } : a,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: `Security Alert ${status}`,
      summary: `Marked ${target.id} (${target.category} · ${target.businessName}) as ${status}`,
      branchName: 'Platform Console',
      entityRef: target.id,
      details: note,
    })
  }

  const createAnnouncement: WorkspaceDataContextValue['createAnnouncement'] = (input) => {
    const matchingCompanies =
      input.audience === 'All Companies'
        ? ws.platformBusinesses.length
        : ws.platformBusinesses.filter((b) =>
            input.audience.toLowerCase().startsWith(b.planId),
          ).length
    const created: PlatformAnnouncement = {
      id: `ANN-2026-${String(ws.announcements.length + 10).padStart(2, '0')}`,
      title: input.title.trim(),
      message: input.message.trim(),
      category: input.category,
      audience: input.audience,
      channels: input.channels.length ? input.channels : ['In-App'],
      status: input.status,
      publishedAt: input.publishedAt || new Date().toISOString().slice(0, 10),
      deliveredCount: input.status === 'Active' ? matchingCompanies : 0,
      readRatePct: input.status === 'Active' ? 12 : 0,
    }
    const merchantNotice: AppNotification | null =
      input.status === 'Active'
        ? {
            id: `NTF-M-${Date.now()}`,
            scope: 'merchant',
            title: created.title,
            message: created.message,
            category: created.category === 'Billing Notice' ? 'Billing' : 'System',
            priority: created.category === 'Maintenance' ? 'High' : 'Normal',
            source: 'Platform Announcement',
            entityRef: created.id,
            actionLabel: created.category === 'Billing Notice' ? 'Open Subscriptions' : 'Open POS',
            actionPath: created.category === 'Billing Notice' ? '/subscriptions' : '/pos',
            createdAt: 'Just now',
            read: false,
            archived: false,
            meta: [
              { label: 'Notice ID', value: created.id },
              { label: 'Category', value: created.category },
              { label: 'Audience', value: created.audience },
              { label: 'Channels', value: created.channels.join(', ') },
            ],
          }
        : null
    setWs((prev) => ({
      ...prev,
      announcements: [created, ...prev.announcements],
      notifications: merchantNotice ? [merchantNotice, ...prev.notifications] : prev.notifications,
    }))
    logAudit({
      category: 'Platform',
      action: input.status === 'Scheduled' ? 'Announcement Scheduled' : 'Announcement Published',
      summary: `${input.status === 'Scheduled' ? 'Scheduled' : 'Published'} "${created.title}" to ${created.audience} (${created.channels.join(', ')})`,
      branchName: 'Platform Console',
      entityRef: created.id,
    })
    return created
  }

  const publishScheduledAnnouncement: WorkspaceDataContextValue['publishScheduledAnnouncement'] = (
    id,
  ) => {
    const target = ws.announcements.find((a) => a.id === id)
    if (!target || target.status !== 'Scheduled') return
    const matchingCompanies =
      target.audience === 'All Companies'
        ? ws.platformBusinesses.length
        : ws.platformBusinesses.filter((b) =>
            target.audience.toLowerCase().startsWith(b.planId),
          ).length
    const merchantNotice: AppNotification = {
      id: `NTF-M-${Date.now()}`,
      scope: 'merchant',
      title: target.title,
      message: target.message,
      category: target.category === 'Billing Notice' ? 'Billing' : 'System',
      priority: target.category === 'Maintenance' ? 'High' : 'Normal',
      source: 'Platform Announcement',
      entityRef: target.id,
      actionLabel: target.category === 'Billing Notice' ? 'Open Subscriptions' : 'Open POS',
      actionPath: target.category === 'Billing Notice' ? '/subscriptions' : '/pos',
      createdAt: 'Just now',
      read: false,
      archived: false,
      meta: [
        { label: 'Notice ID', value: target.id },
        { label: 'Category', value: target.category },
        { label: 'Audience', value: target.audience },
        { label: 'Channels', value: target.channels.join(', ') },
      ],
    }
    setWs((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === id
          ? {
              ...a,
              status: 'Active',
              publishedAt: new Date().toISOString().slice(0, 10),
              deliveredCount: Math.max(1, matchingCompanies),
              readRatePct: 18,
            }
          : a,
      ),
      notifications: [merchantNotice, ...prev.notifications],
    }))
    logAudit({
      category: 'Platform',
      action: 'Announcement Published',
      summary: `Published scheduled notice "${target.title}" to ${target.audience}`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const toggleAnnouncementArchive: WorkspaceDataContextValue['toggleAnnouncementArchive'] = (id) => {
    const target = ws.announcements.find((a) => a.id === id)
    if (!target) return
    const nextStatus = target.status === 'Archived' ? 'Active' : 'Archived'
    setWs((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === id ? { ...a, status: nextStatus } : a,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextStatus === 'Archived' ? 'Announcement Archived' : 'Announcement Republished',
      summary: `${nextStatus === 'Archived' ? 'Archived' : 'Republished'} "${target.title}"`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const createApiKey: WorkspaceDataContextValue['createApiKey'] = (input) => {
    const biz = ws.platformBusinesses.find((b) => b.id === input.businessId)
    const rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)
    const fullSecret = `pk_live_${rand}`
    const prefix = `${fullSecret.slice(0, 12)}...${fullSecret.slice(-4)}`
    const keyRecord: PlatformApiKey = {
      id: `key_${Date.now()}`,
      name: input.name.trim(),
      prefix,
      businessId: input.businessId,
      businessName: biz?.name || 'Platform Global',
      scopes: input.scopes.length ? input.scopes : ['read:sales'],
      rateLimitPerMin: Math.max(10, input.rateLimitPerMin || 120),
      requestsToday: 0,
      status: 'Active',
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsedAt: 'Never',
    }
    setWs((prev) => ({ ...prev, apiKeys: [keyRecord, ...prev.apiKeys] }))
    logAudit({
      category: 'Platform',
      action: 'API Key Issued',
      summary: `Issued API key "${keyRecord.name}" for ${keyRecord.businessName}`,
      branchName: 'Platform Console',
      entityRef: keyRecord.id,
      details: `Scopes: ${keyRecord.scopes.join(', ')}`,
    })
    return { keyRecord, fullSecret }
  }

  const revokeApiKey: WorkspaceDataContextValue['revokeApiKey'] = (id) => {
    const target = ws.apiKeys.find((k) => k.id === id)
    if (!target || target.status === 'Revoked') return
    setWs((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) => (k.id === id ? { ...k, status: 'Revoked' } : k)),
    }))
    logAudit({
      category: 'Platform',
      action: 'API Key Revoked',
      summary: `Revoked API key "${target.name}" (${target.businessName})`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const retryWebhookDelivery: WorkspaceDataContextValue['retryWebhookDelivery'] = (id) => {
    const target = ws.webhookLogs.find((w) => w.id === id)
    if (!target) return
    setWs((prev) => ({
      ...prev,
      webhookLogs: prev.webhookLogs.map((w) =>
        w.id === id
          ? { ...w, status: 'Delivered', httpStatus: 200, latencyMs: 184, timestamp: 'Just now' }
          : w,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: 'Webhook Retried',
      summary: `Retried webhook ${target.event} for ${target.businessName} (HTTP 200)`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const toggleIntegration: WorkspaceDataContextValue['toggleIntegration'] = (id) => {
    const target = ws.integrations.find((i) => i.id === id)
    if (!target) return
    const nextEnabled = !target.enabled
    setWs((prev) => ({
      ...prev,
      integrations: prev.integrations.map((i) =>
        i.id === id ? { ...i, enabled: nextEnabled } : i,
      ),
    }))
    logAudit({
      category: 'Platform',
      action: nextEnabled ? 'Integration Enabled' : 'Integration Disabled',
      summary: `${nextEnabled ? 'Enabled' : 'Disabled'} ${target.name} platform integration`,
      branchName: 'Platform Console',
      entityRef: target.id,
    })
  }

  const createCoupon: WorkspaceDataContextValue['createCoupon'] = (input) => {
    const created: PlatformCoupon = {
      ...input,
      id: `cpn_${Date.now()}`,
      code: input.code.trim().toUpperCase(),
      description: input.description.trim(),
      usedCount: 0,
    }
    setWs((prev) => ({ ...prev, coupons: [created, ...prev.coupons] }))
    logAudit({
      category: 'Platform',
      action: 'Coupon Created',
      summary: `Created promo code ${created.code} (${created.discountType === 'Percent' ? `${created.discountValue}%` : `GHS ${created.discountValue}`} off)`,
      branchName: 'Platform Console',
      entityRef: created.code,
    })
    return created
  }

  const toggleCouponActive: WorkspaceDataContextValue['toggleCouponActive'] = (id) => {
    const target = ws.coupons.find((c) => c.id === id)
    if (!target) return
    const nextActive = !target.active
    setWs((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) => (c.id === id ? { ...c, active: nextActive } : c)),
    }))
    logAudit({
      category: 'Platform',
      action: nextActive ? 'Coupon Activated' : 'Coupon Deactivated',
      summary: `${nextActive ? 'Activated' : 'Deactivated'} promo code ${target.code}`,
      branchName: 'Platform Console',
      entityRef: target.code,
    })
  }

  const triggerManualBackup: WorkspaceDataContextValue['triggerManualBackup'] = (label) => {
    const now = new Date()
    const stamp = `${now.toISOString().slice(0, 10)} ${now.toISOString().slice(11, 16)} UTC`
    const created: PlatformBackupSnapshot = {
      id: `BKP-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(ws.backups.length + 1).padStart(2, '0')}`,
      label: label?.trim() || 'On-Demand Encrypted Snapshot',
      type: 'Manual Snapshot',
      sizeMb: 432 + ws.platformBusinesses.length * 4,
      status: 'Verified',
      createdAt: stamp,
      retentionDays: ws.globalPosConfig.retentionDays,
    }
    setWs((prev) => ({ ...prev, backups: [created, ...prev.backups] }))
    logAudit({
      category: 'Platform',
      action: 'Manual Backup Triggered',
      summary: `Created verified database backup ${created.id} (${created.sizeMb} MB)`,
      branchName: 'Platform Console',
      entityRef: created.id,
    })
    return created
  }

  const updateGlobalPosConfig: WorkspaceDataContextValue['updateGlobalPosConfig'] = (patch) => {
    setWs((prev) => ({
      ...prev,
      globalPosConfig: { ...prev.globalPosConfig, ...patch },
    }))
    logAudit({
      category: 'Platform',
      action: 'Global POS Config Saved',
      summary: `Updated global POS platform configuration (${Object.keys(patch).join(', ')})`,
      branchName: 'Platform Console',
      entityRef: 'global_pos_config',
    })
  }

  // --- Notifications ---
  const markNotificationRead: WorkspaceDataContextValue['markNotificationRead'] = (id, read = true) => {
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read } : n)),
    }))
  }

  const markAllNotificationsRead: WorkspaceDataContextValue['markAllNotificationsRead'] = (
    scope,
    ids,
  ) => {
    const idSet = ids ? new Set(ids) : null
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.scope === scope && !n.archived && (!idSet || idSet.has(n.id))
          ? { ...n, read: true }
          : n,
      ),
    }))
  }

  const toggleNotificationArchive: WorkspaceDataContextValue['toggleNotificationArchive'] = (id) => {
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id
          ? {
              ...n,
              archived: !n.archived,
              read: !n.archived ? true : n.read,
              pinned: !n.archived ? false : n.pinned,
            }
          : n,
      ),
    }))
  }

  const archiveReadNotifications: WorkspaceDataContextValue['archiveReadNotifications'] = (
    scope,
    ids,
  ) => {
    const idSet = ids ? new Set(ids) : null
    const matches = ws.notifications.filter(
      (n) =>
        n.scope === scope &&
        !n.archived &&
        n.read &&
        !n.pinned &&
        (!idSet || idSet.has(n.id)),
    )
    if (matches.length === 0) return 0
    const matchIds = new Set(matches.map((n) => n.id))
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        matchIds.has(n.id) ? { ...n, archived: true, pinned: false } : n,
      ),
    }))
    return matches.length
  }

  const toggleNotificationPin: WorkspaceDataContextValue['toggleNotificationPin'] = (id) => {
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned } : n,
      ),
    }))
  }

  const deleteNotification: WorkspaceDataContextValue['deleteNotification'] = (id) => {
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => n.id !== id),
    }))
  }

  const clearArchivedNotifications: WorkspaceDataContextValue['clearArchivedNotifications'] = (
    scope,
    ids,
  ) => {
    const idSet = ids ? new Set(ids) : null
    setWs((prev) => ({
      ...prev,
      notifications: prev.notifications.filter(
        (n) => !(n.scope === scope && n.archived && (!idSet || idSet.has(n.id))),
      ),
    }))
  }

  const updateNotificationPreference: WorkspaceDataContextValue['updateNotificationPreference'] = (
    scope,
    category,
    channel,
    value,
  ) => {
    setWs((prev) => ({
      ...prev,
      notificationSettings: {
        ...prev.notificationSettings,
        preferences: prev.notificationSettings.preferences.map((pref) =>
          pref.scope === scope && pref.category === category
            ? { ...pref, [channel]: value }
            : pref,
        ),
      },
    }))
  }

  const updateNotificationSettings: WorkspaceDataContextValue['updateNotificationSettings'] = (patch) => {
    setWs((prev) => ({
      ...prev,
      notificationSettings: {
        ...prev.notificationSettings,
        ...patch,
      },
    }))
  }

  const resetNotificationPreferences: WorkspaceDataContextValue['resetNotificationPreferences'] = (
    scope,
  ) => {
    const defaultsForScope = new Map(
      INITIAL_NOTIFICATION_SETTINGS.preferences
        .filter((p) => p.scope === scope)
        .map((p) => [p.category, p]),
    )
    setWs((prev) => ({
      ...prev,
      notificationSettings: {
        digestFrequency: INITIAL_NOTIFICATION_SETTINGS.digestFrequency,
        quietHoursEnabled: INITIAL_NOTIFICATION_SETTINGS.quietHoursEnabled,
        quietHoursRange: INITIAL_NOTIFICATION_SETTINGS.quietHoursRange,
        preferences: prev.notificationSettings.preferences.map((pref) =>
          pref.scope === scope ? (defaultsForScope.get(pref.category) ?? pref) : pref,
        ),
      },
    }))
  }

  // --- Reset Demo Data ---
  const resetDemoData = () => {
    try {
      window.localStorage.removeItem(WORKSPACE_STORAGE_KEY)
      window.localStorage.removeItem(DEMO_STORAGE_KEY)
    } catch {
      // ignore
    }
    setWs(defaultWorkspace())
    window.location.reload()
  }

  return (
    <WorkspaceDataContext.Provider
      value={{
        tills: ws.tills,
        enrolTill,
        syncTill,
        toggleRevokeTill,
        catalogue,
        catalogueCategories: productOptions.categories,
        productUnits: productOptions.units,
        saveCatalogueOption,
        toggleCatalogueOption,
        deleteCatalogueOption,
        addProduct,
        updateProduct,
        toggleProductStatus,
        deleteProduct,
        importSampleCsv,
        importProductsBatch,
        balances,
        movements,
        deliveries: ws.deliveries.map((d) => ({ ...d, currency: d.currency || session?.user?.memberships?.find((m) => m.businessId === session.activeBusiness.businessId)?.currency || 'GHS' })),
        receiveDelivery,
        postStockMovement,
        reconcileStockCount,
        transfers: [...new Map([...ws.transfers, ...demoState.transfers].map((t) => [t.id, t])).values()],
        createTransfer,
        dispatchTransfer,
        receiveTransfer,
        resolveShortfall,
        branches,
        planMaxShops: currentPlan.maxShops,
        planMaxTills: currentPlan.maxTills,
        planMaxStaff: currentPlan.maxStaff,
        getBranchArchiveBlockers,
        addBranch,
        updateBranch,
        toggleArchiveBranch,
        staff: ws.staff,
        addStaff,
        inviteStaff,
        updateStaff,
        resendStaffInvite,
        acceptStaffInvite,
        toggleRevokeStaff,
        customers: ws.customers,
        addCustomer,
        updateCustomer,
        upsertCustomerFromSale,
        expenses: ws.expenses,
        addExpense,
        updateExpense,
        markExpensePaid,
        deleteExpense,
        suppliers: ws.suppliers,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        recordSupplierPayment,
        plans: ws.plans,
        subscription: ws.subscription,
        currentPlan,
        isCheckoutBlocked,
        isCreationBlocked,
        setSubscriptionPlan,
        setSubscriptionBillingCycle,
        setSubscriptionStatus,
        upgradeSubscriptionWithInvoice,
        auditLogs: visibleAudit,
        logAudit,
        exceptions: visibleExceptions,
        addException,
        resolveException,
        platformBusinesses: ws.platformBusinesses,
        platformInvoices: ws.platformInvoices,
        platformSettings: ws.platformSettings,
        platformTransactions: ws.platformTransactions,
        platformUsers: ws.platformUsers,
        platformAdmins: ws.platformAdmins,
        platformTerminals: ws.platformTerminals,
        paymentGateways: ws.paymentGateways,
        merchantFeatureFlags: ws.merchantFeatureFlags,
        securityAlerts: ws.securityAlerts,
        announcements: ws.announcements,
        apiKeys: ws.apiKeys,
        webhookLogs: ws.webhookLogs,
        integrations: ws.integrations,
        coupons: ws.coupons,
        backups: ws.backups,
        globalPosConfig: ws.globalPosConfig,
        supportSessions: ws.supportSessions,
        flagPlatformTransaction,
        settlePlatformTransaction,
        togglePlatformUserStatus,
        addPlatformAdmin,
        updatePlatformAdmin,
        togglePlatformAdminStatus,
        resendPlatformAdminInvite,
        syncPlatformTerminal,
        togglePlatformTerminalRevoke,
        togglePaymentGateway,
        updateMerchantFeatureFlags,
        updateSecurityAlertStatus,
        createAnnouncement,
        publishScheduledAnnouncement,
        toggleAnnouncementArchive,
        createApiKey,
        revokeApiKey,
        retryWebhookDelivery,
        toggleIntegration,
        createCoupon,
        toggleCouponActive,
        triggerManualBackup,
        updateGlobalPosConfig,
        onboardPlatformBusiness,
        updatePlatformBusiness,
        issuePlatformInvoice,
        markPlatformInvoicePaid,
        voidPlatformInvoice,
        sendInvoiceReminder,
        extendPlatformTrial,
        createSubscriptionPlan,
        updateSubscriptionPlanConfig,
        updatePlatformSettings,
        startSupportAccess,
        revokeSupportAccess,
        notifications: ws.notifications,
        notificationSettings: ws.notificationSettings,
        markNotificationRead,
        markAllNotificationsRead,
        toggleNotificationArchive,
        archiveReadNotifications,
        toggleNotificationPin,
        deleteNotification,
        clearArchivedNotifications,
        updateNotificationPreference,
        updateNotificationSettings,
        resetNotificationPreferences,
        resetDemoData,
      }}
    >
      {children}
    </WorkspaceDataContext.Provider>
  )
}
