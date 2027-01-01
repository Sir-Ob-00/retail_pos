import { createContext } from 'react'
import type {
  PlatformBackupSnapshot,
  PlatformCoupon,
} from '../../features/platform/data/platformAdvanced'

/**
 * Local-only workspace data. Everything with a backend endpoint is loaded through the
 * feature API modules; this context holds only the Super Admin screens that the backend
 * does not serve yet (coupons, backups and two policy
 * toggles). Values persist in this browser only.
 */
export interface LocalPlatformPolicies {
  allowSelfServeSignups: boolean
  enforceOwnerMfa: boolean
}

export interface WorkspaceDataContextValue {
  platformSettings: LocalPlatformPolicies
  updatePlatformSettings: (patch: Partial<LocalPlatformPolicies>) => void

  coupons: PlatformCoupon[]
  backups: PlatformBackupSnapshot[]

  createCoupon: (input: Omit<PlatformCoupon, 'id' | 'usedCount'>) => PlatformCoupon
  toggleCouponActive: (id: string) => void
  triggerManualBackup: (label?: string) => PlatformBackupSnapshot
}

export const WorkspaceDataContext = createContext<WorkspaceDataContextValue | null>(null)
