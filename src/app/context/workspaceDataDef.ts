import { createContext } from 'react'
import type {
  PlatformApiKey,
  PlatformBackupSnapshot,
  PlatformCoupon,
  PlatformIntegrationRecord,
  WebhookLogRecord,
} from '../../features/platform/data/platformAdvanced'

/**
 * Local-only workspace data. Everything with a backend endpoint is loaded through the
 * feature API modules; this context holds only the Super Admin screens that the backend
 * does not serve yet (API keys, webhooks, integrations, coupons, backups and two policy
 * toggles). Values persist in this browser only.
 */
export interface LocalPlatformPolicies {
  allowSelfServeSignups: boolean
  enforceOwnerMfa: boolean
}

export interface WorkspaceDataContextValue {
  platformSettings: LocalPlatformPolicies
  updatePlatformSettings: (patch: Partial<LocalPlatformPolicies>) => void

  apiKeys: PlatformApiKey[]
  webhookLogs: WebhookLogRecord[]
  integrations: PlatformIntegrationRecord[]
  coupons: PlatformCoupon[]
  backups: PlatformBackupSnapshot[]

  createApiKey: (input: {
    name: string
    businessId: string
    businessName: string
    scopes: string[]
    rateLimitPerMin: number
  }) => { keyRecord: PlatformApiKey; fullSecret: string }
  revokeApiKey: (id: string) => void
  retryWebhookDelivery: (id: string) => void
  toggleIntegration: (id: string) => void
  createCoupon: (input: Omit<PlatformCoupon, 'id' | 'usedCount'>) => PlatformCoupon
  toggleCouponActive: (id: string) => void
  triggerManualBackup: (label?: string) => PlatformBackupSnapshot
}

export const WorkspaceDataContext = createContext<WorkspaceDataContextValue | null>(null)
