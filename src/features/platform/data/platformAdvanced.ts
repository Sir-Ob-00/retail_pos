// Local-only platform data. The backend has no endpoints yet for coupons or backups,
// so these screens keep working from this seed data.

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
