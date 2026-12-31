// Local-only platform data. The backend has no endpoints yet for API keys, webhook logs,
// integrations, coupons or backups, so these screens keep working from this seed data.

export interface PlatformApiKey {
  id: string
  name: string
  prefix: string
  businessId: string
  businessName: string
  scopes: string[]
  rateLimitPerMin: number
  requestsToday: number
  status: 'Active' | 'Revoked'
  createdAt: string
  lastUsedAt: string
}

export interface WebhookLogRecord {
  id: string
  event: string
  businessName: string
  endpoint: string
  httpStatus: number
  latencyMs: number
  status: 'Delivered' | 'Failed' | 'Retrying'
  timestamp: string
}

export interface PlatformIntegrationRecord {
  id: string
  name: string
  category: 'Accounting' | 'E-Commerce' | 'Messaging' | 'Payments'
  description: string
  connectedMerchants: number
  enabled: boolean
  status: 'Operational' | 'Degraded'
}

export interface PlatformCoupon {
  id: string
  code: string
  description: string
  discountType: 'Percent' | 'Fixed'
  discountValue: number
  appliesTo: 'All Plans' | 'Starter' | 'Growth' | 'Enterprise'
  usedCount: number
  maxUses: number
  expiresAt: string
  active: boolean
}

export interface PlatformBackupSnapshot {
  id: string
  label: string
  type: 'Automated Daily' | 'Manual Snapshot' | 'Pre-Migration'
  sizeMb: number
  status: 'Completed' | 'Verified'
  createdAt: string
  retentionDays: number
}

export const INITIAL_API_KEYS: PlatformApiKey[] = [
  {
    id: 'key_01',
    name: 'Ashanti ERP Stock Bridge',
    prefix: 'pk_live_ash9...4f21',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    scopes: ['read:sales', 'read:inventory', 'write:inventory'],
    rateLimitPerMin: 600,
    requestsToday: 4820,
    status: 'Active',
    createdAt: '2026-06-14',
    lastUsedAt: '1 min ago',
  },
  {
    id: 'key_02',
    name: 'Apex Accounting Export Bot',
    prefix: 'pk_live_apx2...9b08',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    scopes: ['read:sales', 'read:expenses'],
    rateLimitPerMin: 120,
    requestsToday: 312,
    status: 'Active',
    createdAt: '2026-09-02',
    lastUsedAt: '19 mins ago',
  },
  {
    id: 'key_03',
    name: 'Legacy Webhook Worker',
    prefix: 'pk_live_har7...1c30',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    scopes: ['read:sales'],
    rateLimitPerMin: 60,
    requestsToday: 0,
    status: 'Revoked',
    createdAt: '2026-05-20',
    lastUsedAt: '14 days ago',
  },
]

export const INITIAL_WEBHOOK_LOGS: WebhookLogRecord[] = [
  {
    id: 'wh_884',
    event: 'payment.settled',
    businessName: 'Ashanti Workstation Hub',
    endpoint: 'https://erp.ashantiworkstations.example/hooks/pos',
    httpStatus: 200,
    latencyMs: 142,
    status: 'Delivered',
    timestamp: 'Today, 14:21',
  },
  {
    id: 'wh_883',
    event: 'sale.synced',
    businessName: 'Apex Computers & IT Retail',
    endpoint: 'https://books.apexretail.example/api/webhooks/sales',
    httpStatus: 200,
    latencyMs: 218,
    status: 'Delivered',
    timestamp: 'Today, 14:12',
  },
  {
    id: 'wh_882',
    event: 'subscription.past_due',
    businessName: 'Harbour Tech Gadgets',
    endpoint: 'https://billing.harbourtech.example/events',
    httpStatus: 503,
    latencyMs: 4120,
    status: 'Failed',
    timestamp: 'Today, 13:45',
  },
  {
    id: 'wh_881',
    event: 'stock.low_threshold',
    businessName: 'Ashanti Workstation Hub',
    endpoint: 'https://erp.ashantiworkstations.example/hooks/pos',
    httpStatus: 200,
    latencyMs: 165,
    status: 'Delivered',
    timestamp: 'Today, 12:30',
  },
]

export const INITIAL_INTEGRATIONS: PlatformIntegrationRecord[] = [
  {
    id: 'int_quickbooks',
    name: 'QuickBooks & Xero Accounting',
    category: 'Accounting',
    description: 'Automated daily sales, VAT, and expense journal sync for merchants',
    connectedMerchants: 3,
    enabled: true,
    status: 'Operational',
  },
  {
    id: 'int_shopify',
    name: 'Shopify & WooCommerce Inventory',
    category: 'E-Commerce',
    description: 'Two-way real-time stock level sync between physical POS branches and online stores',
    connectedMerchants: 2,
    enabled: true,
    status: 'Operational',
  },
  {
    id: 'int_hubtel_sms',
    name: 'Hubtel SMS & Receipt Alerts',
    category: 'Messaging',
    description: 'Ghana SMS delivery for digital receipts, MFA OTPs, and renewal reminders',
    connectedMerchants: 5,
    enabled: true,
    status: 'Operational',
  },
  {
    id: 'int_paystack_cloud',
    name: 'Paystack Terminal Cloud',
    category: 'Payments',
    description: 'Push-to-terminal card checkout and automated settlement reconciliation',
    connectedMerchants: 4,
    enabled: true,
    status: 'Operational',
  },
]

export const INITIAL_COUPONS: PlatformCoupon[] = [
  {
    id: 'cpn_01',
    code: 'LAUNCH20',
    description: '20% off first 3 months for newly onboarded companies',
    discountType: 'Percent',
    discountValue: 20,
    appliesTo: 'All Plans',
    usedCount: 4,
    maxUses: 50,
    expiresAt: '2027-03-31',
    active: true,
  },
  {
    id: 'cpn_02',
    code: 'GROWTH300',
    description: 'GHS 300 off Growth Plan upgrade invoice',
    discountType: 'Fixed',
    discountValue: 300,
    appliesTo: 'Growth',
    usedCount: 2,
    maxUses: 25,
    expiresAt: '2027-01-31',
    active: true,
  },
  {
    id: 'cpn_03',
    code: 'BLACKFRIDAY25',
    description: '25% seasonal discount on annual plans',
    discountType: 'Percent',
    discountValue: 25,
    appliesTo: 'Enterprise',
    usedCount: 10,
    maxUses: 10,
    expiresAt: '2026-11-30',
    active: false,
  },
]

export const INITIAL_BACKUPS: PlatformBackupSnapshot[] = [
  {
    id: 'BKP-2026-1204',
    label: 'Daily Encrypted Full Snapshot',
    type: 'Automated Daily',
    sizeMb: 428,
    status: 'Verified',
    createdAt: '2026-12-04 02:00 UTC',
    retentionDays: 90,
  },
  {
    id: 'BKP-2026-1203',
    label: 'Daily Encrypted Full Snapshot',
    type: 'Automated Daily',
    sizeMb: 421,
    status: 'Verified',
    createdAt: '2026-12-03 02:00 UTC',
    retentionDays: 90,
  },
  {
    id: 'BKP-2026-1201',
    label: 'Pre-v2.4.1 Schema Migration Backup',
    type: 'Pre-Migration',
    sizeMb: 412,
    status: 'Verified',
    createdAt: '2026-12-01 22:15 UTC',
    retentionDays: 180,
  },
]
