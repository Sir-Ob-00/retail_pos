import type { StaffRole, StaffStatus } from '../../../app/context/workspaceDataDef'

export interface StaffRoleDefinition {
  value: StaffRole
  summary: string
  capabilities: string[]
}

export const STAFF_ROLES: StaffRoleDefinition[] = [
  {
    value: 'Owner',
    summary: 'Full business control across all shops, staff, billing, expenses, inventory, reports, and POS.',
    capabilities: [
      'Manage shops, staff roles, billing plans, and business settings',
      'View P&L analytics, expenses, audit reviews, and all shop reports',
      'Full catalogue, inventory counts, transfers, suppliers, and POS checkout',
    ],
  },
  {
    value: 'Branch Manager',
    summary: 'Manages assigned shops, shifts, refunds, stock counts, transfers, expenses, and reports.',
    capabilities: [
      'Run POS checkout, issue refunds, and reconcile cashier shifts',
      'Approve stock counts, adjustments, transfers, and exception reviews',
      'Track shop expenses, suppliers, and branch analytics reports',
    ],
  },
  {
    value: 'Sales Person',
    summary: 'Floor and B2B sales: POS checkout, customer directory, stock viewing, deliveries, and transfers.',
    capabilities: [
      'Process POS sales, receipts, and manage customer profiles',
      'Receive supplier deliveries and coordinate inter-shop stock transfers',
      'View catalogue pricing and available stock across assigned shops',
    ],
  },
  {
    value: 'Stockkeeper',
    summary: 'Inventory specialist: stock counts, count sheets, receiving deliveries, suppliers, and transfers.',
    capabilities: [
      'Conduct physical stock counts and prepare count sheets',
      'Receive supplier deliveries and manage vendor records',
      'Dispatch and receive inter-shop stock transfers',
    ],
  },
  {
    value: 'Cashier',
    summary: 'Counter checkout: open/close cash shifts, process customer sales, and review own receipts.',
    capabilities: [
      'Open and close cashier shifts with drawer reconciliation',
      'Complete POS sales across cash, mobile money, and card tenders',
      'View and reprint own receipts in assigned shops',
    ],
  },
]

export function staffRoleBadge(role: StaffRole): string {
  if (role === 'Owner') return 'bg-selected/70 text-primary border border-primary/25'
  if (role === 'Branch Manager') return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
  if (role === 'Sales Person') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  if (role === 'Stockkeeper') return 'bg-teal-50 text-teal-800 border border-teal-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function staffStatusPill(status: StaffStatus): string {
  if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Invited') return 'bg-amber-50 text-amber-800 border border-amber-200/80'
  if (status === 'Expired') return 'bg-orange-50 text-orange-800 border border-orange-200/80'
  return 'bg-rose-50 text-rose-700 border border-rose-200/80'
}

export function staffStatusLabel(status: StaffStatus): string {
  return status === 'Invited' ? 'Pending Invite' : status
}

export function getStaffInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'ST'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}
