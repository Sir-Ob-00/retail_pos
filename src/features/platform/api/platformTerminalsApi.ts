import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import {
  buildQuery,
  compact,
  toCursorPage,
  type CursorListEnvelope,
  type CursorPage,
  type CursorParams,
  type Envelope,
} from '../../../shared/api/apiHelpers'

export type TerminalConnection = 'online' | 'offline' | 'revoked'

export interface PlatformTerminal {
  id: string
  connection: TerminalConnection
  business: { id: string; name: string }
  branch: { id: string; name: string }
  till: { id: string; name: string; status: string }
  installationId: string
  platform: string
  appVersion: string
  receiptPrefix: string
  enrolledAt: string
  lastSeenAt: string | null
  lastPushAt: string | null
  lastAckedSequence: number
  reported?: {
    at: string | null
    queueDepth: number | null
    oldestQueuedAt: string | null
    clockSkewSeconds: number | null
  }
  openExceptions: number
  revokedAt: string | null
  revokedReason: string | null
}

export interface TerminalSyncRequest {
  requestId: string
  deviceId: string
  status: string
  observed?: {
    lastPushAt: string | null
    lastAckedSequence: number
    reportedQueueDepth: number | null
    uploadedSinceRequest: boolean
  }
}

export interface DeviceHealth {
  asOf: string
  terminals: { active: number; online: number; offline: number; silentOver24Hours: number }
  uploads: {
    reportedQueued: number
    oldestQueuedAt: string | null
    openExceptions: number
    pendingCommands: number
  }
  versions: {
    minimum: string | null
    belowMinimum: number
    inUse: Array<{ platform: string; appVersion: string; terminals: number }>
  }
}

export async function listTerminals(
  token: string,
  params: CursorParams & { status?: TerminalConnection; businessId?: string; search?: string } = {},
): Promise<CursorPage<PlatformTerminal>> {
  const qs = buildQuery({
    status: params.status,
    businessId: params.businessId,
    search: params.search,
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<PlatformTerminal>>(`/superadmin/terminals${qs}`, {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

export async function requestTerminalSync(token: string, terminalId: string, reason?: string) {
  const res = await apiRequest<Envelope<TerminalSyncRequest>>(
    `/superadmin/terminals/${encodeURIComponent(terminalId)}/sync`,
    { method: 'POST', token, body: compact({ reason: reason?.trim() || undefined }) },
  )
  return unwrapEnvelope(res)
}

export async function revokeTerminal(token: string, terminalId: string, reason: string) {
  const res = await apiRequest<Envelope<PlatformTerminal>>(
    `/superadmin/terminals/${encodeURIComponent(terminalId)}/revoke`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function getDeviceHealth(token: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<DeviceHealth>>('/superadmin/device-health', { token, signal })
  return unwrapEnvelope(res)
}
