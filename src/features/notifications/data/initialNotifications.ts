import { canVisit } from '../../auth/lib/permissions'
import type { UserRole } from '../../auth/types'

export type NotificationScope = 'platform' | 'merchant'

export type NotificationCategory =
  | 'Billing'
  | 'Security'
  | 'Operations'
  | 'Companies'
  | 'Inventory'
  | 'Sales'
  | 'System'

export type NotificationPriority = 'Critical' | 'High' | 'Normal'

export interface AppNotification {
  id: string
  scope: NotificationScope
  title: string
  message: string
  category: NotificationCategory
  priority: NotificationPriority
  source: string
  entityRef?: string
  actionLabel?: string
  actionPath?: string
  createdAt: string
  read: boolean
  archived: boolean
  pinned?: boolean
  meta?: { label: string; value: string }[]
}

export interface NotificationPreference {
  category: NotificationCategory
  scope: NotificationScope
  label: string
  description: string
  inApp: boolean
  email: boolean
  sms: boolean
}

export interface NotificationSettings {
  digestFrequency: 'Instant' | 'Hourly Summary' | 'Daily Digest'
  quietHoursEnabled: boolean
  quietHoursRange: string
  preferences: NotificationPreference[]
}

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  // --- Super Admin / Platform Scope ---
  {
    id: 'NTF-P-101',
    scope: 'platform',
    title: 'Excessive Refunds at Harbour Tech Gadgets',
    message:
      'GHS 9,200 was refunded in a single shift by Isaac Tetteh (3.4x merchant daily average). Security alert SEC-903 is currently under investigation.',
    category: 'Security',
    priority: 'Critical',
    source: 'Security & Fraud',
    entityRef: 'SEC-903',
    actionLabel: 'Review Alert',
    actionPath: '/platform/security',
    createdAt: 'Today, 14:18',
    read: false,
    archived: false,
    pinned: true,
    meta: [
      { label: 'Company', value: 'Harbour Tech Gadgets' },
      { label: 'Actor', value: 'Isaac Tetteh' },
      { label: 'Refund Total', value: 'GHS 9,200' },
      { label: 'Alert ID', value: 'SEC-903' },
    ],
  },
  {
    id: 'NTF-P-102',
    scope: 'platform',
    title: 'Past-Due Invoice for Harbour Tech Gadgets',
    message:
      'Invoice PINV-2026-106 (GHS 450, Starter Plan) was due on 01 Dec 2026. Auto-charge declined and payment reminder #1 is queued.',
    category: 'Billing',
    priority: 'Critical',
    source: 'Subscriptions & Billing',
    entityRef: 'PINV-2026-106',
    actionLabel: 'Open Billing',
    actionPath: '/platform/subscriptions',
    createdAt: 'Today, 13:52',
    read: false,
    archived: false,
    meta: [
      { label: 'Company', value: 'Harbour Tech Gadgets' },
      { label: 'Invoice', value: 'PINV-2026-106' },
      { label: 'Amount Due', value: 'GHS 450' },
      { label: 'Payment Method', value: 'Card (Declined)' },
    ],
  },
  {
    id: 'NTF-P-103',
    scope: 'platform',
    title: 'Abnormal Manual Discounts Detected',
    message:
      '3 consecutive manual discounts above 25% were applied within 14 minutes on terminal TEM-TILL-01 at Harbour Tech Gadgets.',
    category: 'Security',
    priority: 'High',
    source: 'Security & Fraud',
    entityRef: 'SEC-904',
    actionLabel: 'Inspect Incident',
    actionPath: '/platform/security',
    createdAt: 'Today, 13:14',
    read: false,
    archived: false,
    meta: [
      { label: 'Company', value: 'Harbour Tech Gadgets' },
      { label: 'Terminal', value: 'TEM-TILL-01' },
      { label: 'Operator', value: 'Isaac Tetteh' },
      { label: 'Alert ID', value: 'SEC-904' },
    ],
  },
  {
    id: 'NTF-P-104',
    scope: 'platform',
    title: 'Webhook Delivery Failed (HTTP 503)',
    message:
      'Event subscription.past_due to https://billing.harbourtech.example/events timed out after 4,120 ms and requires retry.',
    category: 'Operations',
    priority: 'High',
    source: 'API & Integrations',
    entityRef: 'wh_882',
    actionLabel: 'Retry Webhook',
    actionPath: '/platform/integrations',
    createdAt: 'Today, 12:45',
    read: false,
    archived: false,
    meta: [
      { label: 'Company', value: 'Harbour Tech Gadgets' },
      { label: 'Event', value: 'subscription.past_due' },
      { label: 'HTTP Status', value: '503 Service Unavailable' },
      { label: 'Latency', value: '4,120 ms' },
    ],
  },
  {
    id: 'NTF-P-105',
    scope: 'platform',
    title: 'Free Trial Ending Soon — Western Digital Mart',
    message:
      'Western Digital Mart is on a Growth Plan trial ending 10 Dec 2026 (2 active shops, 2 online tills). Follow up to convert or extend.',
    category: 'Billing',
    priority: 'High',
    source: 'Subscriptions & Billing',
    entityRef: 'biz_takoradi_04',
    actionLabel: 'View Company',
    actionPath: '/platform/businesses/biz_takoradi_04',
    createdAt: 'Today, 11:20',
    read: false,
    archived: false,
    meta: [
      { label: 'Company', value: 'Western Digital Mart' },
      { label: 'Owner', value: 'Grace Appiah' },
      { label: 'Plan Trial', value: 'Growth Plan' },
      { label: 'Trial Ends', value: '2026-12-10' },
    ],
  },
  {
    id: 'NTF-P-106',
    scope: 'platform',
    title: 'Offline Queue Buildup at Harbour Tech Gadgets',
    message:
      '12 offline POS sync events are waiting to upload from Harbour Tech Gadgets. Company health status is currently Degraded.',
    category: 'Operations',
    priority: 'Normal',
    source: 'Company Health',
    entityRef: 'biz_tema_03',
    actionLabel: 'Inspect Company',
    actionPath: '/platform/businesses/biz_tema_03',
    createdAt: 'Today, 10:05',
    read: false,
    archived: false,
    meta: [
      { label: 'Company', value: 'Harbour Tech Gadgets' },
      { label: 'Pending Events', value: '12 receipts' },
      { label: 'Online Tills', value: '1 / 2 online' },
      { label: 'Health', value: 'Degraded' },
    ],
  },
  {
    id: 'NTF-P-107',
    scope: 'platform',
    title: 'Scheduled Maintenance Notice Queued',
    message:
      'Announcement ANN-2026-08 (Sunday 02:00 UTC Billing Gateway Maintenance) is scheduled to send via In-App, Email, and SMS on 07 Dec 2026.',
    category: 'System',
    priority: 'Normal',
    source: 'Announcements',
    entityRef: 'ANN-2026-08',
    actionLabel: 'Open Announcements',
    actionPath: '/platform/announcements',
    createdAt: 'Yesterday, 16:40',
    read: false,
    archived: false,
    meta: [
      { label: 'Notice ID', value: 'ANN-2026-08' },
      { label: 'Audience', value: 'All Companies' },
      { label: 'Channels', value: 'In-App, Email, SMS' },
      { label: 'Scheduled For', value: '2026-12-07' },
    ],
  },
  {
    id: 'NTF-P-108',
    scope: 'platform',
    title: 'Growth Plan Renewal Paid — Apex Computers',
    message:
      'Invoice PINV-2026-108 for GHS 1,150 was settled via Mobile Money by Apex Computers & IT Retail. Next renewal date is 01 Jan 2027.',
    category: 'Companies',
    priority: 'Normal',
    source: 'Subscriptions & Billing',
    entityRef: 'PINV-2026-108',
    actionLabel: 'View Company',
    actionPath: '/platform/businesses/biz_apex_01',
    createdAt: 'Yesterday, 09:30',
    read: true,
    archived: false,
    meta: [
      { label: 'Company', value: 'Apex Computers & IT Retail' },
      { label: 'Invoice', value: 'PINV-2026-108' },
      { label: 'Amount Paid', value: 'GHS 1,150' },
      { label: 'Method', value: 'Mobile Money' },
    ],
  },
  {
    id: 'NTF-P-109',
    scope: 'platform',
    title: 'Revoked Terminal Sync Automatically Blocked',
    message:
      'Revoked terminal TAM-TILL-01 at Northern Compute Solutions attempted an offline batch sync after account suspension. Token was rejected automatically.',
    category: 'Security',
    priority: 'Normal',
    source: 'Security & Fraud',
    entityRef: 'SEC-901',
    actionLabel: 'View Security',
    actionPath: '/platform/security',
    createdAt: '01 Dec, 11:40',
    read: true,
    archived: false,
    meta: [
      { label: 'Company', value: 'Northern Compute Solutions' },
      { label: 'Terminal', value: 'TAM-TILL-01' },
      { label: 'Status', value: 'Resolved' },
      { label: 'Alert ID', value: 'SEC-901' },
    ],
  },
  {
    id: 'NTF-P-110',
    scope: 'platform',
    title: 'Annual Enterprise Renewal Settled',
    message:
      'Ashanti Workstation Hub paid invoice PINV-2026-107 (GHS 28,560 via Bank Transfer) with 15% annual billing discount applied.',
    category: 'Billing',
    priority: 'Normal',
    source: 'Subscriptions & Billing',
    entityRef: 'PINV-2026-107',
    actionLabel: 'Open Billing',
    actionPath: '/platform/subscriptions',
    createdAt: '18 Nov, 15:10',
    read: true,
    archived: true,
    meta: [
      { label: 'Company', value: 'Ashanti Workstation Hub' },
      { label: 'Invoice', value: 'PINV-2026-107' },
      { label: 'Amount Paid', value: 'GHS 28,560' },
      { label: 'Cycle', value: 'Annual Enterprise' },
    ],
  },

  // --- Merchant / Store Workspace Scope ---
  {
    id: 'NTF-M-201',
    scope: 'merchant',
    title: 'Cash Shift Open at Osu Flagship Store',
    message:
      'Front Counter 1 has an active cash shift open with 42 sales recorded. Review expected cash before end-of-day reconciliation.',
    category: 'Operations',
    priority: 'High',
    source: 'Sales & Reports',
    entityRef: 'OSU-TILL-01',
    actionLabel: 'Open Reports',
    actionPath: '/reports',
    createdAt: 'Today, 14:12',
    read: false,
    archived: false,
    pinned: true,
    meta: [
      { label: 'Branch', value: 'Osu Flagship Store' },
      { label: 'Counter', value: 'Front Counter 1' },
      { label: 'Receipts', value: '42 completed' },
    ],
  },
  {
    id: 'NTF-M-202',
    scope: 'merchant',
    title: 'Low Stock Alert at Osu Flagship Store',
    message:
      'Fast-moving products have fallen below their reorder threshold at Osu Flagship Store. Review stock counts to schedule replenishment.',
    category: 'Inventory',
    priority: 'High',
    source: 'Stock Counts',
    entityRef: 'br_osu_01',
    actionLabel: 'Check Stock',
    actionPath: '/inventory',
    createdAt: 'Today, 12:35',
    read: false,
    archived: false,
    meta: [
      { label: 'Shop', value: 'Osu Flagship Store' },
      { label: 'Trigger', value: 'Below reorder point' },
      { label: 'Recommended', value: 'Receive supplier delivery' },
    ],
  },
  {
    id: 'NTF-M-203',
    scope: 'merchant',
    title: 'Approval Requests Waiting for Review',
    message:
      'Pending operational requests require manager review before stock adjustments or overrides can be finalized.',
    category: 'Sales',
    priority: 'High',
    source: 'Approvals & Requests',
    entityRef: 'APR-QUEUE',
    actionLabel: 'Open Approvals',
    actionPath: '/approvals',
    createdAt: 'Today, 11:05',
    read: false,
    archived: false,
    meta: [
      { label: 'Queue', value: 'Manager Approvals' },
      { label: 'Status', value: 'Waiting review' },
    ],
  },
  {
    id: 'NTF-M-204',
    scope: 'merchant',
    title: 'POS Terminal v2.4.1 — Faster Offline MoMo Queueing',
    message:
      'All terminals running v2.3.x should update before 15 Dec to receive improved offline sync reconciliation and GhQR receipt formatting.',
    category: 'System',
    priority: 'Normal',
    source: 'Platform Announcement',
    entityRef: 'ANN-2026-09',
    actionLabel: 'Open POS',
    actionPath: '/pos',
    createdAt: '03 Dec, 09:00',
    read: false,
    archived: false,
    meta: [
      { label: 'Notice ID', value: 'ANN-2026-09' },
      { label: 'Category', value: 'Software Update' },
      { label: 'Published By', value: 'POS Control Center' },
    ],
  },
  {
    id: 'NTF-M-205',
    scope: 'merchant',
    title: 'Inter-Branch Transfer Requires Confirmation',
    message:
      'Check active inter-branch stock transfers between Osu Flagship Store and Airport City Mall to confirm received quantities.',
    category: 'Inventory',
    priority: 'Normal',
    source: 'Stock Transfers',
    entityRef: 'TRF-QUEUE',
    actionLabel: 'View Transfers',
    actionPath: '/inventory/transfers',
    createdAt: 'Yesterday, 16:20',
    read: true,
    archived: false,
    meta: [
      { label: 'Module', value: 'Stock Transfers' },
      { label: 'Branches', value: 'Osu Flagship ↔ Airport City Mall' },
    ],
  },
  {
    id: 'NTF-M-206',
    scope: 'merchant',
    title: 'December Growth Plan Renewal Confirmed',
    message:
      'Your GHS 1,150 Growth Plan payment via Mobile Money was confirmed. Next billing date is 01 Jan 2027.',
    category: 'Billing',
    priority: 'Normal',
    source: 'Subscriptions',
    entityRef: 'INV-2026-12',
    actionLabel: 'View Billing',
    actionPath: '/subscriptions',
    createdAt: '01 Dec, 08:15',
    read: true,
    archived: false,
    meta: [
      { label: 'Plan', value: 'Growth Plan' },
      { label: 'Amount', value: 'GHS 1,150' },
      { label: 'Next Billing', value: '2027-01-01' },
    ],
  },
  {
    id: 'NTF-M-207',
    scope: 'merchant',
    title: 'Front Counter 1 Shift Closed Cleanly',
    message:
      'Front Counter 1 (OSU-TILL-01) reconciled 42 sales receipts with zero cash drawer variance.',
    category: 'Sales',
    priority: 'Normal',
    source: 'Sales & Receipts',
    entityRef: 'OSU-TILL-01',
    actionLabel: 'View Sales',
    actionPath: '/sales',
    createdAt: '30 Nov, 19:05',
    read: true,
    archived: true,
    meta: [
      { label: 'Terminal', value: 'OSU-TILL-01' },
      { label: 'Receipts', value: '42 acknowledged' },
      { label: 'Variance', value: 'GHS 0.00' },
    ],
  },
]

export const INITIAL_NOTIFICATION_SETTINGS: NotificationSettings = {
  digestFrequency: 'Instant',
  quietHoursEnabled: false,
  quietHoursRange: '22:00 – 06:00',
  preferences: [
    // Platform preferences
    {
      category: 'Security',
      scope: 'platform',
      label: 'Security & Fraud Alerts',
      description: 'Abnormal discounts, excessive refunds, failed logins, and revoked terminal attempts.',
      inApp: true,
      email: true,
      sms: true,
    },
    {
      category: 'Billing',
      scope: 'platform',
      label: 'Subscriptions & Billing',
      description: 'Past-due invoices, declined renewals, trial expirations, and new payments.',
      inApp: true,
      email: true,
      sms: false,
    },
    {
      category: 'Operations',
      scope: 'platform',
      label: 'Webhooks & Sync Health',
      description: 'Failed webhook deliveries, degraded merchant health, and offline sync spikes.',
      inApp: true,
      email: true,
      sms: false,
    },
    {
      category: 'Companies',
      scope: 'platform',
      label: 'Company Onboarding & Plans',
      description: 'New companies provisioned, plan upgrades, and account status changes.',
      inApp: true,
      email: false,
      sms: false,
    },
    {
      category: 'System',
      scope: 'platform',
      label: 'System, Backups & Notices',
      description: 'Scheduled announcements, automated backup verification, and platform config changes.',
      inApp: true,
      email: false,
      sms: false,
    },
    // Merchant preferences
    {
      category: 'Operations',
      scope: 'merchant',
      label: 'Shifts & Sync',
      description: 'Open shift reminders, queued offline receipts, and sync issues.',
      inApp: true,
      email: true,
      sms: true,
    },
    {
      category: 'Inventory',
      scope: 'merchant',
      label: 'Stock & Transfers',
      description: 'Low stock reorder alerts, incoming deliveries, and transfer shortfalls.',
      inApp: true,
      email: true,
      sms: false,
    },
    {
      category: 'Sales',
      scope: 'merchant',
      label: 'Sales & Approvals',
      description: 'Pending discount/refund approvals and shift reconciliation summaries.',
      inApp: true,
      email: false,
      sms: false,
    },
    {
      category: 'Billing',
      scope: 'merchant',
      label: 'Subscription & Invoices',
      description: 'Renewal confirmations, plan limits, and payment reminders.',
      inApp: true,
      email: true,
      sms: false,
    },
    {
      category: 'System',
      scope: 'merchant',
      label: 'Platform Updates',
      description: 'POS software releases, maintenance windows, and service announcements.',
      inApp: true,
      email: true,
      sms: false,
    },
  ],
}

export function canRoleAccessNotification(
  item: AppNotification,
  role: UserRole | undefined,
): boolean {
  if (!role) return false
  if (item.scope === 'platform' && role !== 'platform_operator') return false
  if (item.actionPath && !canVisit(role, item.actionPath)) return false
  return true
}

export function isInAppCategoryEnabled(
  scope: NotificationScope,
  category: NotificationCategory,
  preferences: NotificationPreference[] = [],
): boolean {
  const pref = preferences.find((p) => p.scope === scope && p.category === category)
  return pref ? pref.inApp : true
}

export function getVisibleUnreadCount(
  notifications: AppNotification[],
  scope: NotificationScope,
  role: UserRole | undefined,
  preferences: NotificationPreference[] = [],
): number {
  return notifications.filter(
    (n) =>
      n.scope === scope &&
      !n.archived &&
      !n.read &&
      canRoleAccessNotification(n, role) &&
      isInAppCategoryEnabled(scope, n.category, preferences),
  ).length
}

export function categoryIconStyle(priority: NotificationPriority) {
  if (priority === 'Critical') return 'bg-rose-50 text-rose-700 border-rose-200/80'
  if (priority === 'High') return 'bg-amber-50 text-amber-800 border-amber-200/80'
  return 'bg-app text-ink-muted border-divider'
}

export function priorityPill(priority: NotificationPriority) {
  if (priority === 'Critical') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (priority === 'High') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}
