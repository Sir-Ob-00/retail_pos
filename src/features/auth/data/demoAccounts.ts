import type { User, UserRole } from '../types'

export const DEMO_BRANCHES = [
  { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
  { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' },
]
export const ROLE_DEMOS: { email: string; role: UserRole; name: string; description: string }[] = [
  { email: 'cashier@retailpos.gh', role: 'cashier', name: 'Kofi Mensah', description: 'Osu checkout, own receipts and manager approval requests.' },
  { email: 'stockkeeper@retailpos.gh', role: 'stockkeeper', name: 'Ama Boateng', description: 'Both shops: receive stock, prepare counts and transfer goods. Manager approval for adjustments and posting counts.' },
  { email: 'manager@retailpos.gh', role: 'branch_manager', name: 'Abena Osei', description: 'Osu only: shop reports, returns, counts and staff approval requests.' },
  { email: 'owner@retailpos.gh', role: 'business_owner', name: 'Kwame Mensah', description: 'Both shops: all retail operations, catalogue pricing, staff, shops, billing and settings.' },
]
export const STAFF_DEMO_USERS: Record<string, User> = {
  'cashier@retailpos.gh': { id: 'usr_cashier_01', email: 'cashier@retailpos.gh', fullName: 'Kofi Mensah', mfaEnabled: false, memberships: [{ businessId: 'biz_apex_01', businessName: 'Apex Retailers Ghana', currency: 'GHS', timezone: 'Africa/Accra', role: 'cashier', branches: [DEMO_BRANCHES[0]] }] },
  'stockkeeper@retailpos.gh': { id: 'usr_stock_01', email: 'stockkeeper@retailpos.gh', fullName: 'Ama Boateng', mfaEnabled: false, memberships: [{ businessId: 'biz_apex_01', businessName: 'Apex Retailers Ghana', currency: 'GHS', timezone: 'Africa/Accra', role: 'stockkeeper', branches: DEMO_BRANCHES }] },
}
