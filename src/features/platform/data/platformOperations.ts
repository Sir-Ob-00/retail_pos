export type PlatformTxPaymentMethod = 'Cash' | 'Mobile Money' | 'Card' | 'Bank Transfer'
export type PlatformTxStatus = 'Completed' | 'Refunded' | 'Failed' | 'Flagged'
export type PlatformSettlementStatus = 'Settled' | 'Pending' | 'Failed'

export interface PlatformTransaction {
  id: string
  reference: string
  businessId: string
  businessName: string
  branchName: string
  terminalCode: string
  cashierName: string
  paymentMethod: PlatformTxPaymentMethod
  amount: number
  currency: string
  status: PlatformTxStatus
  settlementStatus: PlatformSettlementStatus
  timestamp: string
  flagReason?: string
}

export type PlatformUserRole = 'Business Owner' | 'Sales Person' | 'Cashier'
export type PlatformUserStatus = 'Active' | 'Suspended' | 'Invited'

export type PlatformAdminRole =
  | 'Super Admin'
  | 'Operations Staff'
  | 'Billing Staff'
  | 'Support Staff'
  | 'Auditor'

export type PlatformAdminStatus = 'Active' | 'Invited' | 'Suspended'

export interface PlatformAdminMember {
  id: string
  name: string
  email: string
  phone?: string
  role: PlatformAdminRole
  department: string
  mfaEnabled: boolean
  status: PlatformAdminStatus
  lastLoginAt: string
  createdAt: string
  isRoot?: boolean
}

export const PLATFORM_ADMIN_ROLE_META: Record<
  PlatformAdminRole,
  { summary: string; permissions: string[] }
> = {
  'Super Admin': {
    summary: 'Full unrestricted control over all companies, billing, staff, security, and system settings.',
    permissions: ['All companies & onboarding', 'Plans, invoices & coupons', 'Manage Super Admins & staff', 'Security, API & backups'],
  },
  'Operations Staff': {
    summary: 'Onboards new companies, manages trials, and oversees platform health and announcements.',
    permissions: ['Onboard & edit companies', 'Extend trials & feature toggles', 'Publish announcements', 'View reports & audit logs'],
  },
  'Billing Staff': {
    summary: 'Manages SaaS subscriptions, manual invoices, payment settlements, and promo coupons.',
    permissions: ['Issue & mark invoices paid', 'Manage plans & pricing', 'Create & toggle coupons', 'View payment gateways & reports'],
  },
  'Support Staff': {
    summary: 'Assists merchants via timed support access, terminal diagnostics, and status monitoring.',
    permissions: ['Grant timed support access', 'Force-sync offline terminals', 'View company details', 'Send merchant notices'],
  },
  Auditor: {
    summary: 'Read-only oversight of audit trails, fraud alerts, and platform financial reports.',
    permissions: ['Read-only audit logs', 'Review fraud & security alerts', 'Export compliance CSVs', 'No write or delete access'],
  },
}

export const INITIAL_PLATFORM_ADMINS: PlatformAdminMember[] = [
  {
    id: 'adm_01',
    name: 'Nii Armah',
    email: 'superadmin@retailpos.gh',
    phone: '+233 24 800 1001',
    role: 'Super Admin',
    department: 'Executive Platform',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: 'Online now',
    createdAt: '2025-08-01',
    isRoot: true,
  },
  {
    id: 'adm_02',
    name: 'Esi Mensah',
    email: 'esi.mensah@retailpos.gh',
    phone: '+233 20 712 4402',
    role: 'Operations Staff',
    department: 'Merchant Onboarding',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '14 mins ago',
    createdAt: '2025-10-12',
  },
  {
    id: 'adm_03',
    name: 'Kwabena Boateng',
    email: 'kwabena.b@retailpos.gh',
    phone: '+233 55 330 8910',
    role: 'Billing Staff',
    department: 'Revenue & Subscriptions',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '1 hour ago',
    createdAt: '2026-01-19',
  },
  {
    id: 'adm_04',
    name: 'Adwoa Owusu',
    email: 'adwoa.o@retailpos.gh',
    phone: '+233 27 409 1122',
    role: 'Support Staff',
    department: 'Merchant Support',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '28 mins ago',
    createdAt: '2026-03-04',
  },
  {
    id: 'adm_05',
    name: 'Yaw Asare',
    email: 'yaw.asare@retailpos.gh',
    phone: '+233 50 912 6601',
    role: 'Auditor',
    department: 'Risk & Compliance',
    mfaEnabled: false,
    status: 'Invited',
    lastLoginAt: 'Pending invite',
    createdAt: '2026-12-02',
  },
]

export interface PlatformUserAccount {
  id: string
  name: string
  email: string
  businessId: string
  businessName: string
  role: PlatformUserRole
  branchScope: string
  mfaEnabled: boolean
  status: PlatformUserStatus
  lastLoginAt: string
}

export interface PlatformTerminalRecord {
  id: string
  code: string
  name: string
  businessId: string
  businessName: string
  branchName: string
  status: 'Online' | 'Offline' | 'Revoked'
  appVersion: string
  lastSyncAt: string
  pendingOfflineTx: number
  activeCashier: string
}

export interface PaymentGatewayConfig {
  id: string
  name: string
  provider: string
  channels: string
  enabled: boolean
  feePercent: number
  successRate: number
  avgLatencyMs: number
  settlementCycle: string
  webhookStatus: 'Healthy' | 'Degraded'
  monthlyVolume: number
}

export interface MerchantFeatureFlags {
  offlinePos: boolean
  multiWarehouse: boolean
  apiAccess: boolean
  advancedReports: boolean
}

export const DEFAULT_MERCHANT_FLAGS: Record<string, MerchantFeatureFlags> = {
  biz_apex_01: { offlinePos: true, multiWarehouse: true, apiAccess: false, advancedReports: true },
  biz_kumasi_02: { offlinePos: true, multiWarehouse: true, apiAccess: true, advancedReports: true },
  biz_tema_03: { offlinePos: true, multiWarehouse: false, apiAccess: false, advancedReports: false },
  biz_takoradi_04: { offlinePos: true, multiWarehouse: true, apiAccess: false, advancedReports: true },
  biz_tamale_05: { offlinePos: false, multiWarehouse: false, apiAccess: false, advancedReports: false },
}

export const INITIAL_PLATFORM_TRANSACTIONS: PlatformTransaction[] = [
  {
    id: 'ptx_01',
    reference: 'OSU-2026-8842',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Osu Flagship Store',
    terminalCode: 'OSU-TILL-01',
    cashierName: 'Kofi Mensah',
    paymentMethod: 'Card',
    amount: 24500,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 14:22',
  },
  {
    id: 'ptx_02',
    reference: 'KUM-2026-5519',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    branchName: 'Adum Central HQ',
    terminalCode: 'KUM-TILL-01',
    cashierName: 'Yaw Frimpong',
    paymentMethod: 'Mobile Money',
    amount: 14800,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 14:15',
  },
  {
    id: 'ptx_03',
    reference: 'KUM-2026-5518',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    branchName: 'KNUST Tech Plaza',
    terminalCode: 'KUM-TILL-04',
    cashierName: 'Abena Sarpong',
    paymentMethod: 'Bank Transfer',
    amount: 42000,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Pending',
    timestamp: '2026-12-04 13:50',
  },
  {
    id: 'ptx_04',
    reference: 'TEM-2026-1904',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    branchName: 'Community 1 Showroom',
    terminalCode: 'TEM-TILL-01',
    cashierName: 'Isaac Tetteh',
    paymentMethod: 'Mobile Money',
    amount: 6950,
    currency: 'GHS',
    status: 'Flagged',
    settlementStatus: 'Pending',
    timestamp: '2026-12-04 13:12',
    flagReason: '3 consecutive manual discounts above 25% threshold',
  },
  {
    id: 'ptx_05',
    reference: 'OSU-2026-8841',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Airport City Mall',
    terminalCode: 'AIR-TILL-01',
    cashierName: 'Efua Boateng',
    paymentMethod: 'Cash',
    amount: 4250,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 12:44',
  },
  {
    id: 'ptx_06',
    reference: 'TAK-2026-0312',
    businessId: 'biz_takoradi_04',
    businessName: 'Western Digital Mart',
    branchName: 'Market Circle Outlet',
    terminalCode: 'TAK-TILL-01',
    cashierName: 'Samuel Eshun',
    paymentMethod: 'Card',
    amount: 8400,
    currency: 'GHS',
    status: 'Failed',
    settlementStatus: 'Failed',
    timestamp: '2026-12-04 11:58',
    flagReason: 'Card issuer timeout (Paystack code 54)',
  },
  {
    id: 'ptx_07',
    reference: 'KUM-2026-5512',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    branchName: 'Adum Central HQ',
    terminalCode: 'KUM-TILL-02',
    cashierName: 'Yaw Frimpong',
    paymentMethod: 'Mobile Money',
    amount: 3100,
    currency: 'GHS',
    status: 'Refunded',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 11:20',
  },
  {
    id: 'ptx_08',
    reference: 'OSU-2026-8839',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Osu Flagship Store',
    terminalCode: 'OSU-TILL-02',
    cashierName: 'Kofi Mensah',
    paymentMethod: 'Mobile Money',
    amount: 11200,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 10:35',
  },
  {
    id: 'ptx_09',
    reference: 'TAK-2026-0311',
    businessId: 'biz_takoradi_04',
    businessName: 'Western Digital Mart',
    branchName: 'Takoradi Mall Branch',
    terminalCode: 'TAK-TILL-02',
    cashierName: 'Grace Appiah',
    paymentMethod: 'Cash',
    amount: 5600,
    currency: 'GHS',
    status: 'Completed',
    settlementStatus: 'Settled',
    timestamp: '2026-12-04 09:48',
  },
  {
    id: 'ptx_10',
    reference: 'TEM-2026-1901',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    branchName: 'Community 1 Showroom',
    terminalCode: 'TEM-TILL-02',
    cashierName: 'Isaac Tetteh',
    paymentMethod: 'Card',
    amount: 9200,
    currency: 'GHS',
    status: 'Refunded',
    settlementStatus: 'Settled',
    timestamp: '2026-12-03 17:15',
  },
]

export const INITIAL_PLATFORM_USERS: PlatformUserAccount[] = [
  {
    id: 'pu_01',
    name: 'Kwame Asante',
    email: 'owner@apexretail.example',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    role: 'Business Owner',
    branchScope: 'All Branches (2)',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '4 mins ago',
  },
  {
    id: 'pu_02',
    name: 'Ama Osei',
    email: 'ama.osei@apexretail.example',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    role: 'Sales Person',
    branchScope: 'Osu Flagship, Airport City',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '18 mins ago',
  },
  {
    id: 'pu_03',
    name: 'Kofi Mensah',
    email: 'cashier@apexretail.example',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    role: 'Cashier',
    branchScope: 'Osu Flagship Store',
    mfaEnabled: false,
    status: 'Active',
    lastLoginAt: '2 mins ago',
  },
  {
    id: 'pu_04',
    name: 'Akosua Mensah',
    email: 'akosua@ashantiworkstations.example',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    role: 'Business Owner',
    branchScope: 'All Branches (6)',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '12 mins ago',
  },
  {
    id: 'pu_05',
    name: 'Yaw Frimpong',
    email: 'yaw.f@ashantiworkstations.example',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    role: 'Cashier',
    branchScope: 'Adum Central HQ',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '9 mins ago',
  },
  {
    id: 'pu_06',
    name: 'Abena Sarpong',
    email: 'abena.s@ashantiworkstations.example',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    role: 'Sales Person',
    branchScope: 'KNUST Tech Plaza',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '31 mins ago',
  },
  {
    id: 'pu_07',
    name: 'Daniel Ofori',
    email: 'daniel@harbourtech.example',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    role: 'Business Owner',
    branchScope: 'Community 1 Showroom',
    mfaEnabled: false,
    status: 'Active',
    lastLoginAt: '3 hours ago',
  },
  {
    id: 'pu_08',
    name: 'Isaac Tetteh',
    email: 'isaac@harbourtech.example',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    role: 'Cashier',
    branchScope: 'Community 1 Showroom',
    mfaEnabled: false,
    status: 'Active',
    lastLoginAt: '44 mins ago',
  },
  {
    id: 'pu_09',
    name: 'Grace Appiah',
    email: 'grace@wdmart.example',
    businessId: 'biz_takoradi_04',
    businessName: 'Western Digital Mart',
    role: 'Business Owner',
    branchScope: 'All Branches (2)',
    mfaEnabled: true,
    status: 'Active',
    lastLoginAt: '22 mins ago',
  },
  {
    id: 'pu_10',
    name: 'Ibrahim Fuseini',
    email: 'ibrahim@northerncompute.example',
    businessId: 'biz_tamale_05',
    businessName: 'Northern Compute Solutions',
    role: 'Business Owner',
    branchScope: 'Tamale Central',
    mfaEnabled: false,
    status: 'Suspended',
    lastLoginAt: '9 days ago',
  },
]

export const INITIAL_PLATFORM_TERMINALS: PlatformTerminalRecord[] = [
  {
    id: 'pterm_01',
    code: 'OSU-TILL-01',
    name: 'Osu Front Counter 1',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Osu Flagship Store',
    status: 'Online',
    appVersion: 'v2.4.1',
    lastSyncAt: '1 min ago',
    pendingOfflineTx: 0,
    activeCashier: 'Kofi Mensah',
  },
  {
    id: 'pterm_02',
    code: 'OSU-TILL-02',
    name: 'Osu Accessories Desk',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Osu Flagship Store',
    status: 'Offline',
    appVersion: 'v2.4.0',
    lastSyncAt: '38 mins ago',
    pendingOfflineTx: 6,
    activeCashier: 'Ama Osei',
  },
  {
    id: 'pterm_03',
    code: 'AIR-TILL-01',
    name: 'Airport Mall Till 1',
    businessId: 'biz_apex_01',
    businessName: 'Apex Computers & IT Retail',
    branchName: 'Airport City Mall',
    status: 'Online',
    appVersion: 'v2.4.1',
    lastSyncAt: 'Just now',
    pendingOfflineTx: 0,
    activeCashier: 'Efua Boateng',
  },
  {
    id: 'pterm_04',
    code: 'KUM-TILL-01',
    name: 'Adum Main Checkout',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    branchName: 'Adum Central HQ',
    status: 'Online',
    appVersion: 'v2.4.1',
    lastSyncAt: 'Just now',
    pendingOfflineTx: 0,
    activeCashier: 'Yaw Frimpong',
  },
  {
    id: 'pterm_05',
    code: 'KUM-TILL-04',
    name: 'KNUST Express Desk',
    businessId: 'biz_kumasi_02',
    businessName: 'Ashanti Workstation Hub',
    branchName: 'KNUST Tech Plaza',
    status: 'Online',
    appVersion: 'v2.4.1',
    lastSyncAt: '2 mins ago',
    pendingOfflineTx: 0,
    activeCashier: 'Abena Sarpong',
  },
  {
    id: 'pterm_06',
    code: 'TEM-TILL-01',
    name: 'Tema Counter A',
    businessId: 'biz_tema_03',
    businessName: 'Harbour Tech Gadgets',
    branchName: 'Community 1 Showroom',
    status: 'Offline',
    appVersion: 'v2.3.8',
    lastSyncAt: '2 hours ago',
    pendingOfflineTx: 12,
    activeCashier: 'Isaac Tetteh',
  },
  {
    id: 'pterm_07',
    code: 'TAK-TILL-01',
    name: 'Market Circle POS 1',
    businessId: 'biz_takoradi_04',
    businessName: 'Western Digital Mart',
    branchName: 'Market Circle Outlet',
    status: 'Online',
    appVersion: 'v2.4.1',
    lastSyncAt: '4 mins ago',
    pendingOfflineTx: 0,
    activeCashier: 'Samuel Eshun',
  },
  {
    id: 'pterm_08',
    code: 'TAM-TILL-01',
    name: 'Tamale Main Till',
    businessId: 'biz_tamale_05',
    businessName: 'Northern Compute Solutions',
    branchName: 'Tamale Central',
    status: 'Revoked',
    appVersion: 'v2.3.5',
    lastSyncAt: '9 days ago',
    pendingOfflineTx: 0,
    activeCashier: '—',
  },
]

export const INITIAL_PAYMENT_GATEWAYS: PaymentGatewayConfig[] = [
  {
    id: 'gw_momo',
    name: 'MTN MoMo & Telecel Cash',
    provider: 'Ghana Mobile Money Rails',
    channels: 'USSD Push · QR Prompt · Instant Wallet',
    enabled: true,
    feePercent: 1.0,
    successRate: 98.7,
    avgLatencyMs: 620,
    settlementCycle: 'T+0 (Instant)',
    webhookStatus: 'Healthy',
    monthlyVolume: 482000,
  },
  {
    id: 'gw_paystack',
    name: 'Paystack Card Terminals',
    provider: 'Paystack Ghana',
    channels: 'Visa · Mastercard · Apple Pay',
    enabled: true,
    feePercent: 1.95,
    successRate: 99.2,
    avgLatencyMs: 410,
    settlementCycle: 'T+1 Business Day',
    webhookStatus: 'Healthy',
    monthlyVolume: 615000,
  },
  {
    id: 'gw_hubtel',
    name: 'Hubtel POS Checkout',
    provider: 'Hubtel Payments',
    channels: 'MoMo · GhQR · Cards',
    enabled: true,
    feePercent: 1.5,
    successRate: 97.9,
    avgLatencyMs: 740,
    settlementCycle: 'T+1 Business Day',
    webhookStatus: 'Healthy',
    monthlyVolume: 214000,
  },
  {
    id: 'gw_bank',
    name: 'Direct Bank Transfer (GIP)',
    provider: 'GhIPSS Instant Pay',
    channels: 'Corporate Bank Transfers · Invoice Settlement',
    enabled: true,
    feePercent: 0.5,
    successRate: 99.6,
    avgLatencyMs: 890,
    settlementCycle: 'T+0 (Instant)',
    webhookStatus: 'Healthy',
    monthlyVolume: 348000,
  },
  {
    id: 'gw_cash',
    name: 'Cash Drawer & Till Float',
    provider: 'Native POS Cash Ledger',
    channels: 'Offline-first Cash Reconciliation',
    enabled: true,
    feePercent: 0,
    successRate: 100.0,
    avgLatencyMs: 12,
    settlementCycle: 'Shift Close',
    webhookStatus: 'Healthy',
    monthlyVolume: 290000,
  },
]
