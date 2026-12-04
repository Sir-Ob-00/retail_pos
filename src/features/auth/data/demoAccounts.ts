import type { User, UserRole } from '../types'

export const DEMO_BRANCHES = [
  { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
  { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' },
]

export const ROLE_DEMOS: { email: string; role: UserRole; name: string; description: string }[] = [
  {
    email: 'superadmin@retailpos.gh',
    role: 'platform_operator',
    name: 'Nii Armah (Super Admin)',
    description: 'Platform-wide: onboard companies, manage SaaS plans & MRR, monitor fleet health, and grant timed support access.',
  },
  {
    email: 'owner@retailpos.gh',
    role: 'business_owner',
    name: 'Kwame Mensah',
    description: 'Full company admin: P&L dashboard, expenses, branches, staff, tills, plan upgrades, suppliers, approvals, and POS.',
  },
  {
    email: 'sales@retailpos.gh',
    role: 'sales_person',
    name: 'Ama Boateng',
    description: 'Floor & B2B sales: POS checkout, full customer management, catalogue & stock viewing, receiving goods, and transfers.',
  },
  {
    email: 'cashier@retailpos.gh',
    role: 'cashier',
    name: 'Kofi Mensah',
    description: 'Till checkout only: open/close own shift, ring up sales, reprint own receipts, offline sync, and approval requests.',
  },
]

export const STAFF_DEMO_USERS: Record<string, User> = {
  'superadmin@retailpos.gh': {
    id: 'usr_super_01',
    email: 'superadmin@retailpos.gh',
    fullName: 'Nii Armah',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'platform_operator',
        branches: DEMO_BRANCHES,
      },
    ],
  },
  'sales@retailpos.gh': {
    id: 'usr_sales_01',
    email: 'sales@retailpos.gh',
    fullName: 'Ama Boateng',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'sales_person',
        branches: DEMO_BRANCHES,
      },
    ],
  },
  'cashier@retailpos.gh': {
    id: 'usr_cashier_01',
    email: 'cashier@retailpos.gh',
    fullName: 'Kofi Mensah',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'cashier',
        branches: [DEMO_BRANCHES[0]],
      },
    ],
  },
  'stockkeeper@retailpos.gh': {
    id: 'usr_stock_01',
    email: 'stockkeeper@retailpos.gh',
    fullName: 'Ama Boateng',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'stockkeeper',
        branches: DEMO_BRANCHES,
      },
    ],
  },
}
