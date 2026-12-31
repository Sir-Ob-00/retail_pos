import type { UserRole } from '../types'

export const ROLE_LABELS: Record<UserRole, string> = {
  cashier: 'Cashier',
  sales_person: 'Sales Person',
  stockkeeper: 'Stockkeeper',
  branch_manager: 'Branch Manager',
  business_owner: 'Business Owner',
  platform_operator: 'Super Admin',
}

export type Capability = 'checkout' | 'sales.view' | 'refund' | 'catalogue.write' | 'stock.prepare' | 'stock.receive' | 'stock.adjust' | 'stock.approve' | 'transfer' | 'transfer.writeoff' | 'reports' | 'export' | 'tills.view' | 'tills.manage' | 'approvals.review' | 'business.admin' | 'sync.view' | 'sync.review'
const managers: Capability[] = ['checkout', 'sales.view', 'refund', 'stock.prepare', 'stock.receive', 'stock.adjust', 'stock.approve', 'transfer', 'transfer.writeoff', 'reports', 'export', 'tills.view', 'approvals.review', 'sync.view', 'sync.review']
const permissions: Record<UserRole, readonly Capability[]> = {
  cashier: ['checkout', 'sales.view', 'sync.view'],
  sales_person: ['checkout', 'sales.view', 'stock.prepare', 'stock.receive', 'transfer', 'sync.view'],
  stockkeeper: ['stock.prepare', 'stock.receive', 'transfer'],
  branch_manager: managers,
  business_owner: [...managers, 'catalogue.write', 'tills.manage', 'business.admin'],
  platform_operator: [...managers, 'catalogue.write', 'tills.manage', 'business.admin'],
}
const BACKEND_CAPABILITY_ALIASES: Partial<Record<Capability | 'stock.read', readonly string[]>> = {
  checkout: ['checkout', 'checkout.operate', 'sales.create'],
  'sales.view': ['sales.view', 'sales.read'],
  refund: ['refund', 'refunds.create', 'sales.refund'],
  'catalogue.write': ['catalogue.write', 'products.write'],
  'stock.read': ['stock.read', 'catalogue.read', 'inventory.read'],
  'stock.prepare': ['stock.prepare', 'inventory.adjust', 'inventory.count'],
  'stock.receive': ['stock.receive', 'inventory.receive'],
  'stock.adjust': ['stock.adjust', 'inventory.adjust'],
  'stock.approve': ['stock.approve', 'inventory.approve'],
  transfer: ['transfer', 'transfers.manage', 'transfers.create'],
  'transfer.writeoff': ['transfer.writeoff', 'transfers.writeoff'],
  reports: ['reports', 'reports.read'],
  export: ['export', 'exports.create', 'reports.export'],
  'approvals.review': ['approvals.review', 'approvals.manage'],
  'business.admin': ['business.admin', 'settings.write', 'staff.manage'],
}

export function can(
  role: UserRole | undefined,
  capability: Capability,
  serverCapabilities?: readonly string[],
) {
  if (!role || !permissions[role]) return false
  if (serverCapabilities && serverCapabilities.length > 0) {
    const aliases = BACKEND_CAPABILITY_ALIASES[capability] ?? [capability]
    if (aliases.some((alias) => serverCapabilities.includes(alias))) return true
  }
  return permissions[role].includes(capability)
}
export function requireCapability(role: UserRole | undefined, capability: Capability) {
  if (!can(role, capability)) throw new Error('Access denied: your current role cannot perform this action.')
}
export const landingPath = (role?: UserRole) =>
  role === 'platform_operator'
    ? '/platform'
    : role === 'cashier' || role === 'sales_person'
      ? '/pos'
      : role === 'stockkeeper'
        ? '/inventory'
        : '/dashboard'

const routeCapabilities: Record<string, Capability | 'all' | 'stock.read'> = {
  '/dashboard': 'stock.read', '/pos': 'checkout', '/sales': 'sales.view',
  '/customers': 'sales.view', '/customers/new': 'sales.view',
  '/catalogue': 'stock.read',
  '/catalogue/categories': 'stock.read',
  '/catalogue/categories/new': 'catalogue.write',
  '/catalogue/new': 'catalogue.write', '/catalogue/import': 'catalogue.write', '/catalogue/options': 'catalogue.write',
  '/inventory': 'stock.read', '/inventory/receive': 'stock.receive', '/inventory/adjust': 'stock.prepare',
  '/inventory/counts': 'stock.prepare',
  '/shifts': 'checkout', '/tills': 'tills.view', '/approvals': 'approvals.review',
  '/inventory/transfers': 'transfer', '/inventory/transfers/new': 'transfer',
  '/reports': 'reports',
  '/branches': 'business.admin', '/branches/new': 'business.admin',
  '/staff': 'business.admin', '/staff/new': 'business.admin',
  '/expenses': 'reports', '/expenses/new': 'reports',
  '/suppliers': 'stock.read', '/suppliers/new': 'stock.receive',
  '/subscriptions': 'business.admin', '/settings': 'business.admin',
  '/notifications': 'all', '/profile': 'all', '/audit': 'reports',
  '/platform': 'business.admin',
  '/platform/companies': 'business.admin',
  '/platform/businesses/new': 'business.admin',
  '/platform/reports': 'business.admin',
  '/platform/terminals': 'business.admin',
  '/platform/users': 'business.admin',
  '/platform/users/new': 'business.admin',
  '/platform/transactions': 'business.admin',
  '/platform/subscriptions': 'business.admin',
  '/platform/invoices/new': 'business.admin',
  '/platform/plans': 'business.admin',
  '/platform/plans/new': 'business.admin',
  '/platform/announcements': 'business.admin',
  '/platform/announcements/new': 'business.admin',
  '/platform/notifications': 'business.admin',
  '/platform/support': 'business.admin',
  '/platform/integrations': 'business.admin',
  '/platform/integrations/keys/new': 'business.admin',
  '/platform/security': 'business.admin',
  '/platform/system': 'business.admin',
  '/platform/coupons/new': 'business.admin',
}

function resolveRouteCapability(normalizedPath: string): Capability | 'all' | 'stock.read' | undefined {
  if (routeCapabilities[normalizedPath]) return routeCapabilities[normalizedPath]
  if (/^\/customers\/[^/]+(\/edit)?$/.test(normalizedPath)) return 'sales.view'
  if (/^\/catalogue\/categories\/[^/]+\/edit$/.test(normalizedPath)) return 'catalogue.write'
  if (/^\/catalogue\/categories\/[^/]+$/.test(normalizedPath)) return 'stock.read'
  if (/^\/catalogue\/[^/]+\/edit$/.test(normalizedPath)) return 'catalogue.write'
  if (/^\/catalogue\/[^/]+$/.test(normalizedPath)) return 'stock.read'
  if (/^\/inventory\/balances\/[^/]+$/.test(normalizedPath)) return 'stock.read'
  if (/^\/inventory\/deliveries\/[^/]+$/.test(normalizedPath)) return 'stock.read'
  if (/^\/inventory\/transfers\/[^/]+$/.test(normalizedPath)) return 'transfer'
  if (/^\/inventory\/counts\/[^/]+$/.test(normalizedPath)) return 'stock.prepare'
  if (/^\/branches\/[^/]+(\/edit)?$/.test(normalizedPath)) return 'business.admin'
  if (/^\/staff\/[^/]+(\/edit)?$/.test(normalizedPath)) return 'business.admin'
  if (/^\/expenses\/[^/]+(\/edit)?$/.test(normalizedPath)) return 'reports'
  if (/^\/suppliers\/[^/]+\/edit$/.test(normalizedPath)) return 'stock.receive'
  if (/^\/suppliers\/[^/]+$/.test(normalizedPath)) return 'stock.read'
  if (/^\/subscriptions\/upgrade\/[^/]+$/.test(normalizedPath)) return 'business.admin'
  if (/^\/platform\/businesses\/[^/]+$/.test(normalizedPath)) return 'business.admin'
  if (/^\/platform\/plans\/[^/]+\/edit$/.test(normalizedPath)) return 'business.admin'
  if (/^\/platform\/users\/[^/]+\/edit$/.test(normalizedPath)) return 'business.admin'
  if (/^\/platform\/announcements\/[^/]+\/edit$/.test(normalizedPath)) return 'business.admin'
  return undefined
}

export function canVisit(
  role: UserRole | undefined,
  path: string,
  serverCapabilities?: readonly string[],
) {
  if (!role || !permissions[role]) return false
  const normalized = path.replace(/\/$/, '') || '/'
  const capability = resolveRouteCapability(normalized)
  if (capability === 'all') return true
  if (capability === 'stock.read') {
    if (serverCapabilities && serverCapabilities.length > 0) {
      const aliases = BACKEND_CAPABILITY_ALIASES['stock.read'] ?? []
      if (aliases.some((alias) => serverCapabilities.includes(alias))) return true
    }
    return role !== 'cashier'
  }
  if (normalized === '/platform' || normalized.startsWith('/platform/')) return role === 'platform_operator' && Boolean(capability)
  return capability ? can(role, capability, serverCapabilities) : false
}
