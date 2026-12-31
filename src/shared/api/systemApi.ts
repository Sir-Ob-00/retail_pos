import { apiRequest, unwrapEnvelope } from './httpClient'
import type { Envelope } from './apiHelpers'

export interface ClientConfig {
  apiVersion: string
  serverTime: string
  timezone: string
  apps: {
    till: { minimumVersion: string | null; latestVersion: string | null }
    web: { minimumVersion: string | null }
  }
  maintenanceMessage: string | null
  sync?: Record<string, unknown>
  limits: {
    imageBytes: number
    avatarBytes: number
    imageTypes: string[]
    listPageSize: number
    reportRangeDays: number
    exportRows: number
  }
  features: string[]
}

/** GET /client-config — public app configuration (maintenance banner, upload limits, versions). */
export async function getClientConfig(signal?: AbortSignal): Promise<ClientConfig> {
  const res = await apiRequest<Envelope<ClientConfig>>('/client-config', { signal })
  return unwrapEnvelope(res)
}

/** GET /health/live — liveness probe. */
export async function getHealthLive(signal?: AbortSignal) {
  const res = await apiRequest<
    Envelope<{ status: string; timestamp: string; uptime: number; environment: string }>
  >('/health/live', { signal })
  return unwrapEnvelope(res)
}

/** GET /health/ready — readiness probe (database reachable). */
export async function getHealthReady(signal?: AbortSignal) {
  const res = await apiRequest<Envelope<{ status: string; checks: { database: string } }>>('/health/ready', {
    signal,
  })
  return unwrapEnvelope(res)
}
