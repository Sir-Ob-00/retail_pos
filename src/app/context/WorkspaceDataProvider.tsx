import { useEffect, useState, type ReactNode } from 'react'
import {
  INITIAL_BACKUPS,
  INITIAL_COUPONS,
  type PlatformBackupSnapshot,
  type PlatformCoupon,
} from '../../features/platform/data/platformAdvanced'
import {
  WorkspaceDataContext,
  type LocalPlatformPolicies,
  type WorkspaceDataContextValue,
} from './workspaceDataDef'

const STORAGE_KEY = 'rp_platform_local_v1'
const BACKUP_RETENTION_DAYS = 90

interface LocalState {
  platformSettings: LocalPlatformPolicies
  coupons: PlatformCoupon[]
  backups: PlatformBackupSnapshot[]
}

function initialState(): LocalState {
  return {
    platformSettings: { allowSelfServeSignups: true, enforceOwnerMfa: true },
    coupons: INITIAL_COUPONS,
    backups: INITIAL_BACKUPS,
  }
}

function loadState(): LocalState {
  const base = initialState()
  if (typeof window === 'undefined') return base
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return base
    const parsed = JSON.parse(raw) as Partial<LocalState>
    return {
      platformSettings: { ...base.platformSettings, ...(parsed.platformSettings ?? {}) },
      coupons: parsed.coupons ?? base.coupons,
      backups: parsed.backups ?? base.backups,
    }
  } catch {
    return base
  }
}

export function WorkspaceDataProvider({ children }: { children: ReactNode }) {
  const [ws, setWs] = useState<LocalState>(loadState)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ws))
    } catch {
      // Storage may be full or unavailable; the screens keep working in memory.
    }
  }, [ws])

  const updatePlatformSettings: WorkspaceDataContextValue['updatePlatformSettings'] = (patch) => {
    setWs((prev) => ({ ...prev, platformSettings: { ...prev.platformSettings, ...patch } }))
  }

  const createCoupon: WorkspaceDataContextValue['createCoupon'] = (input) => {
    const created: PlatformCoupon = {
      ...input,
      id: `cpn_${Date.now()}`,
      code: input.code.trim().toUpperCase(),
      description: input.description.trim(),
      usedCount: 0,
    }
    setWs((prev) => ({ ...prev, coupons: [created, ...prev.coupons] }))
    return created
  }

  const toggleCouponActive: WorkspaceDataContextValue['toggleCouponActive'] = (id) => {
    setWs((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
    }))
  }

  const triggerManualBackup: WorkspaceDataContextValue['triggerManualBackup'] = (label) => {
    const now = new Date()
    const created: PlatformBackupSnapshot = {
      id: `BKP-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(ws.backups.length + 1).padStart(2, '0')}`,
      label: label?.trim() || 'On-Demand Encrypted Snapshot',
      type: 'Manual Snapshot',
      sizeMb: 432,
      status: 'Verified',
      createdAt: `${now.toISOString().slice(0, 10)} ${now.toISOString().slice(11, 16)} UTC`,
      retentionDays: BACKUP_RETENTION_DAYS,
    }
    setWs((prev) => ({ ...prev, backups: [created, ...prev.backups] }))
    return created
  }

  return (
    <WorkspaceDataContext.Provider
      value={{
        ...ws,
        updatePlatformSettings,
        createCoupon,
        toggleCouponActive,
        triggerManualBackup,
      }}
    >
      {children}
    </WorkspaceDataContext.Provider>
  )
}
