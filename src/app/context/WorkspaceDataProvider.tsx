import { useEffect, useState, type ReactNode } from 'react'
import {
  INITIAL_API_KEYS,
  INITIAL_BACKUPS,
  INITIAL_COUPONS,
  INITIAL_INTEGRATIONS,
  INITIAL_WEBHOOK_LOGS,
  type PlatformApiKey,
  type PlatformBackupSnapshot,
  type PlatformCoupon,
  type PlatformIntegrationRecord,
  type WebhookLogRecord,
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
  apiKeys: PlatformApiKey[]
  webhookLogs: WebhookLogRecord[]
  integrations: PlatformIntegrationRecord[]
  coupons: PlatformCoupon[]
  backups: PlatformBackupSnapshot[]
}

function initialState(): LocalState {
  return {
    platformSettings: { allowSelfServeSignups: true, enforceOwnerMfa: true },
    apiKeys: INITIAL_API_KEYS,
    webhookLogs: INITIAL_WEBHOOK_LOGS,
    integrations: INITIAL_INTEGRATIONS,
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
      apiKeys: parsed.apiKeys ?? base.apiKeys,
      webhookLogs: parsed.webhookLogs ?? base.webhookLogs,
      integrations: parsed.integrations ?? base.integrations,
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

  const createApiKey: WorkspaceDataContextValue['createApiKey'] = (input) => {
    const bytes = new Uint8Array(12)
    crypto.getRandomValues(bytes)
    const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    const fullSecret = `pk_live_${rand}`
    const keyRecord: PlatformApiKey = {
      id: `key_${Date.now()}`,
      name: input.name.trim(),
      prefix: `${fullSecret.slice(0, 12)}...${fullSecret.slice(-4)}`,
      businessId: input.businessId,
      businessName: input.businessName || 'Platform Global',
      scopes: input.scopes.length ? input.scopes : ['read:sales'],
      rateLimitPerMin: Math.max(10, input.rateLimitPerMin || 120),
      requestsToday: 0,
      status: 'Active',
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsedAt: 'Never',
    }
    setWs((prev) => ({ ...prev, apiKeys: [keyRecord, ...prev.apiKeys] }))
    return { keyRecord, fullSecret }
  }

  const revokeApiKey: WorkspaceDataContextValue['revokeApiKey'] = (id) => {
    setWs((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) => (k.id === id ? { ...k, status: 'Revoked' } : k)),
    }))
  }

  const retryWebhookDelivery: WorkspaceDataContextValue['retryWebhookDelivery'] = (id) => {
    setWs((prev) => ({
      ...prev,
      webhookLogs: prev.webhookLogs.map((w) =>
        w.id === id ? { ...w, status: 'Delivered', httpStatus: 200, latencyMs: 184, timestamp: 'Just now' } : w,
      ),
    }))
  }

  const toggleIntegration: WorkspaceDataContextValue['toggleIntegration'] = (id) => {
    setWs((prev) => ({
      ...prev,
      integrations: prev.integrations.map((i) => (i.id === id ? { ...i, enabled: !i.enabled } : i)),
    }))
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
        createApiKey,
        revokeApiKey,
        retryWebhookDelivery,
        toggleIntegration,
        createCoupon,
        toggleCouponActive,
        triggerManualBackup,
      }}
    >
      {children}
    </WorkspaceDataContext.Provider>
  )
}
