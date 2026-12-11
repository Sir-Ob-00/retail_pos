export type SecurityAlertSeverity = 'Critical' | 'High' | 'Medium'
export type SecurityAlertStatus = 'Open' | 'Investigating' | 'Resolved' | 'Dismissed'

export interface SecurityAlertRecord {
  id: string
  category: 'Excessive Refunds' | 'Abnormal Discount' | 'Failed Logins' | 'Unauthorized Terminal'
  severity: SecurityAlertSeverity
  status: SecurityAlertStatus
  businessId: string
  businessName: string
  actorName: string
  summary: string
  detectedAt: string
  resolutionNote?: string
}

export type AnnouncementAudience = 'All Companies' | 'Starter Plan' | 'Growth Plan' | 'Enterprise Plan'
export type AnnouncementStatus = 'Active' | 'Scheduled' | 'Archived'

export interface PlatformAnnouncement {
  id: string
  title: string
  message: string
  category: 'Software Update' | 'Maintenance' | 'Billing Notice' | 'Feature Release'
  audience: AnnouncementAudience
  channels: ('In-App' | 'Email' | 'SMS')[]
  status: AnnouncementStatus
  publishedAt: string
  deliveredCount: number
  readRatePct: number
}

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

export interface GlobalPosConfig {
  defaultCurrency: string
  defaultTaxRatePct: number
  barcodeStandard: 'EAN-13' | 'Code 128' | 'UPC-A'
  decimalPrecision: 2 | 0
  posReleaseChannel: 'Stable (v2.4.1)' | 'Beta (v2.5.0-rc1)'
  defaultReceiptFooter: string
  backupSchedule: 'Daily 02:00 UTC' | 'Every 12 Hours' | 'Weekly Sunday'
  retentionDays: number
}

export const INITIAL_SECURITY_ALERTS: SecurityAlertRecord[] = [
  {
    id: 'SEC-904',
    category: 'Abnormal Discount',
    severity: 'High',
    status: 'Open',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    actorName: 'Isaac Tetteh (TEM-TILL-01)',
    summary: '3 consecutive manual discounts above 25% applied within 14 minutes',
    detectedAt: 'Today, 13:14',
  },
  {
    id: 'SEC-903',
    category: 'Excessive Refunds',
    severity: 'Critical',
    status: 'Investigating',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    actorName: 'Isaac Tetteh',
    summary: 'GHS 9,200 refunded in single shift (3.4x merchant daily average)',
    detectedAt: 'Yesterday, 17:22',
  },
  {
    id: 'SEC-902',
    category: 'Failed Logins',
    severity: 'Medium',
    status: 'Open',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    actorName: 'Unknown IP (197.251.xx.42)',
    summary: '7 consecutive failed password attempts on owner@apexretail.example',
    detectedAt: 'Yesterday, 09:05',
  },
  {
    id: 'SEC-901',
    category: 'Unauthorized Terminal',
    severity: 'High',
    status: 'Resolved',
    businessId: 'biz_tamale_05',
    businessName: 'Northern Compute Solutions',
    actorName: 'TAM-TILL-01',
    summary: 'Revoked terminal attempted offline batch sync after account suspension',
    detectedAt: '01 Dec, 11:40',
    resolutionNote: 'Device certificate revoked and sync token rejected automatically.',
  },
]

export const INITIAL_ANNOUNCEMENTS: PlatformAnnouncement[] = [
  {
    id: 'ANN-2026-09',
    title: 'POS Terminal v2.4.1 — Faster Offline MoMo Queueing',
    message:
      'All terminals running v2.3.x should update before 15 Dec to receive improved offline sync reconciliation and GhQR receipt formatting.',
    category: 'Software Update',
    audience: 'All Companies',
    channels: ['In-App', 'Email'],
    status: 'Active',
    publishedAt: '2026-12-03',
    deliveredCount: 5,
    readRatePct: 84,
  },
  {
    id: 'ANN-2026-08',
    title: 'Scheduled Billing Gateway Maintenance (Sunday 02:00 UTC)',
    message:
      'Paystack & MTN MoMo recurring subscription renewals will pause for 15 minutes during routine database failover testing. Live POS checkouts are unaffected.',
    category: 'Maintenance',
    audience: 'All Companies',
    channels: ['In-App', 'Email', 'SMS'],
    status: 'Scheduled',
    publishedAt: '2026-12-07',
    deliveredCount: 0,
    readRatePct: 0,
  },
  {
    id: 'ANN-2026-07',
    title: 'Enterprise Multi-Warehouse Transfer Shortfall Audit',
    message:
      'Enterprise merchants can now resolve inter-branch transfer shortfalls directly with automatic inventory write-off audit trails.',
    category: 'Feature Release',
    audience: 'Enterprise Plan',
    channels: ['In-App', 'Email'],
    status: 'Active',
    publishedAt: '2026-11-28',
    deliveredCount: 1,
    readRatePct: 100,
  },
]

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

export const INITIAL_GLOBAL_POS_CONFIG: GlobalPosConfig = {
  defaultCurrency: 'GHS',
  defaultTaxRatePct: 15,
  barcodeStandard: 'EAN-13',
  decimalPrecision: 2,
  posReleaseChannel: 'Stable (v2.4.1)',
  defaultReceiptFooter: 'Thank you for shopping with us. Powered by Retail POS.',
  backupSchedule: 'Daily 02:00 UTC',
  retentionDays: 90,
}
