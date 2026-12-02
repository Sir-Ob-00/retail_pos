import type { UserRole } from '../types'

export const ROLE_LABELS: Record<UserRole, string> = {
  cashier: 'Cashier', stockkeeper: 'Stockkeeper', branch_manager: 'Branch manager',
  business_owner: 'Business owner', platform_operator: 'Platform operator',
}

export type Capability = 'checkout' | 'sales.view' | 'refund' | 'catalogue.write' | 'stock.prepare' | 'stock.receive' | 'stock.adjust' | 'stock.approve' | 'transfer' | 'transfer.writeoff' | 'reports' | 'export' | 'tills.view' | 'tills.manage' | 'approvals.review' | 'business.admin' | 'sync.view' | 'sync.review'
const managers: Capability[] = ['checkout', 'sales.view', 'refund', 'stock.prepare', 'stock.receive', 'stock.adjust', 'stock.approve', 'transfer', 'transfer.writeoff', 'reports', 'export', 'tills.view', 'approvals.review', 'sync.view', 'sync.review']
const permissions: Record<UserRole, readonly Capability[]> = {
  cashier: ['checkout', 'sales.view', 'sync.view'],
  stockkeeper: ['stock.prepare', 'stock.receive', 'transfer'],
  branch_manager: managers,
  business_owner: [...managers, 'catalogue.write', 'tills.manage', 'business.admin'],
  platform_operator: [...managers, 'catalogue.write', 'tills.manage', 'business.admin'],
}
export function can(role: UserRole | undefined, capability: Capability) {
  return Boolean(role && permissions[role]?.includes(capability))
}
export function requireCapability(role: UserRole | undefined, capability: Capability) {
  if (!can(role, capability)) throw new Error('Access denied: your current role cannot perform this action.')
}
export const landingPath = (role?: UserRole) => role === 'cashier' ? '/pos' : role === 'stockkeeper' ? '/inventory' : '/dashboard'

const routeCapabilities: Record<string, Capability | 'all' | 'stock.read'> = {
  '/dashboard': 'all', '/pos': 'checkout', '/sales': 'sales.view', '/catalogue': 'stock.read',
  '/inventory': 'stock.read', '/inventory/opening-stock': 'stock.prepare', '/inventory/counts': 'stock.prepare',
  '/inventory/transfers': 'transfer', '/reports': 'reports', '/tills': 'tills.view',
  '/branches': 'business.admin', '/staff': 'business.admin', '/subscriptions': 'business.admin', '/settings': 'business.admin',
  '/approvals': 'all', '/demo/roles': 'all', '/sync': 'sync.view',
}
export function canVisit(role: UserRole | undefined, path: string) {
  if (!role || !permissions[role]) return false
  const capability = routeCapabilities[path.replace(/\/$/, '') || '/']
  if (capability === 'all') return true
  if (capability === 'stock.read') return role !== 'cashier'
  return capability ? can(role, capability) : false
}
