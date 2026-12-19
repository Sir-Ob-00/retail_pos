/**
 * Device (enrolled till) authentication and offline synchronisation.
 *
 * These endpoints authenticate with a DEVICE token (issued by /device-auth/enroll),
 * not the signed-in user's token. The web dashboard does not run an offline till
 * yet, so nothing in the UI calls this module; it is the typed client a till
 * shell can build on.
 */
import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import { buildQuery, type Envelope } from '../../../shared/api/apiHelpers'

export interface DeviceCapabilities {
  checkout: boolean
  upload: boolean
  download: boolean
  blockedBy: string[]
}

export interface SyncLimits {
  schemaVersions: number[]
  eventTypes: string[]
  maxEventsPerPush: number
  pageSize: { default: number; max: number }
  permitHours: number
  offlinePayment: string[]
}

export interface DeviceSession {
  device: { id: string; status: string; receiptPrefix: string; installationId: string }
  business: { id: string; name: string; currency: string; currencyExponent: number; timezone: string }
  branch: { id: string; name: string; timezone: string }
  till: { id: string; name: string }
  capabilities: DeviceCapabilities
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  refreshTokenExpiresAt: string
  sync?: Partial<SyncLimits>
}

export interface OfflinePermit {
  authorizationId: string
  cashier: { userId: string; name: string }
  businessId: string
  branchId: string
  tillId: string
  issuedAt: string
  expiresAt: string
  settingsVersion: number
  receipt?: Record<string, unknown>
  policy?: Record<string, unknown>
}

export interface SyncConfiguration {
  business?: Record<string, unknown>
  branch?: Record<string, unknown>
  till?: Record<string, unknown>
  receipt?: Record<string, unknown>
  posCheckout?: Record<string, unknown>
  permits?: Array<{
    authorizationId: string
    cashier: { userId: string; name: string }
    issuedAt: string
    expiresAt: string
  }>
  capabilities?: Record<string, unknown>
}

export interface SyncChange {
  type: 'category' | 'unit' | 'product' | 'customer'
  op: 'upsert' | 'delete'
  id: string
  data?: Record<string, unknown>
}

export interface SyncIncludedSequences {
  through: number
  also: number[]
}

export interface SyncBootstrap {
  snapshotId: string
  createdAt: string
  expiresAt: string
  sync: SyncLimits
  configuration: SyncConfiguration
  counts: { categories: number; units: number; products: number; customers: number }
  firstPage: string
  pullCursor: string
}

export interface SyncChangesPage {
  changes: SyncChange[]
  includedSequences?: SyncIncludedSequences
  hasMore: boolean
  nextCursor: string | null
}

export interface SyncPullPage extends SyncChangesPage {
  configuration?: SyncConfiguration | null
  serverTime: string
}

export interface SyncEvent {
  eventId: string
  sequence: number
  type: string
  occurredAt: string
  authorizationId?: string
  payload: Record<string, unknown>
}

export interface SyncEventOutcome {
  eventId: string
  sequence: number
  status: string
  saleId?: string
  shiftId?: string
  code?: string | null
  originalStatus?: string | null
  serverReceivedAt: string
}

export interface SyncPushResult {
  results: SyncEventOutcome[]
  lastContiguousAcknowledgedSequence: number
  pullRequired: boolean
}

export interface DeviceCommand {
  id: string
  kind: string
  reason: string | null
  status: string
  createdAt: string
  deliveredAt: string | null
  acknowledgedAt: string | null
  expiresAt: string
  outcome: Record<string, unknown> | null
}

export interface HeartbeatPayload {
  appVersion: string
  reportedQueueDepth: number
  oldestQueuedAt?: string
  lastAppliedCursor?: string
  lastAckedSequence?: number
  clockTime?: string
}

export interface HeartbeatResult {
  serverTime: string
  lastAckedSequence: number
  capabilities: DeviceCapabilities
  commands: DeviceCommand[]
}

// ---------- /device-auth ----------

/** POST /device-auth/enroll — public; exchanges a one-time enrolment code for device tokens. */
export async function enrollDevice(payload: {
  enrollmentCode: string
  installationId: string
  platform: string
  appVersion: string
  publicKey?: string | null
}) {
  const res = await apiRequest<Envelope<DeviceSession>>('/device-auth/enroll', {
    method: 'POST',
    body: { ...payload, enrollmentCode: payload.enrollmentCode.trim() },
  })
  return unwrapEnvelope(res)
}

/** POST /device-auth/refresh — rotates the device token pair. */
export async function refreshDeviceTokens(refreshToken: string) {
  const res = await apiRequest<Envelope<DeviceSession>>('/device-auth/refresh', {
    method: 'POST',
    body: { refreshToken },
  })
  return unwrapEnvelope(res)
}

/** POST /device-auth/logout — ends this device session. */
export async function logoutDevice(deviceToken: string): Promise<void> {
  await apiRequest<unknown>('/device-auth/logout', { method: 'POST', token: deviceToken })
}

/** POST /device-auth/offline-authorizations — 8-hour offline selling permit for the signed-in cashier. */
export async function requestOfflinePermit(deviceToken: string, staffSessionProof: string) {
  const res = await apiRequest<Envelope<OfflinePermit>>('/device-auth/offline-authorizations', {
    method: 'POST',
    token: deviceToken,
    body: { staffSessionProof },
  })
  return unwrapEnvelope(res)
}

// ---------- /sync ----------

export async function startSyncBootstrap(deviceToken: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<SyncBootstrap>>('/sync/bootstrap', { token: deviceToken, signal })
  return unwrapEnvelope(res)
}

export async function getSyncBootstrapPage(
  deviceToken: string,
  snapshotId: string,
  params: { cursor?: string | null; limit?: number; signal?: AbortSignal } = {},
) {
  const res = await apiRequest<Envelope<SyncChangesPage>>(
    `/sync/bootstrap/${encodeURIComponent(snapshotId)}/pages${buildQuery({ cursor: params.cursor, limit: params.limit })}`,
    { token: deviceToken, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function pullSyncChanges(
  deviceToken: string,
  params: { cursor?: string | null; limit?: number; signal?: AbortSignal } = {},
) {
  const res = await apiRequest<Envelope<SyncPullPage>>(
    `/sync/pull${buildQuery({ cursor: params.cursor, limit: params.limit })}`,
    { token: deviceToken, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function pushSyncEvents(
  deviceToken: string,
  payload: { schemaVersion: number; batchId?: string; events: SyncEvent[] },
) {
  const res = await apiRequest<Envelope<SyncPushResult>>('/sync/push', {
    method: 'POST',
    token: deviceToken,
    body: payload,
  })
  return unwrapEnvelope(res)
}

export async function getSyncEventOutcome(deviceToken: string, eventId: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<SyncEventOutcome>>(`/sync/events/${encodeURIComponent(eventId)}`, {
    token: deviceToken,
    signal,
  })
  return unwrapEnvelope(res)
}

export async function sendSyncHeartbeat(deviceToken: string, payload: HeartbeatPayload) {
  const res = await apiRequest<Envelope<HeartbeatResult>>('/sync/heartbeat', {
    method: 'POST',
    token: deviceToken,
    body: payload,
  })
  return unwrapEnvelope(res)
}

export async function listDeviceCommands(deviceToken: string, signal?: AbortSignal) {
  const res = await apiRequest<{ data: DeviceCommand[] }>('/sync/commands', { token: deviceToken, signal })
  return Array.isArray(res?.data) ? res.data : []
}

export async function acknowledgeDeviceCommand(
  deviceToken: string,
  commandId: string,
  payload: { outcome: string; details?: string | null },
) {
  const res = await apiRequest<Envelope<DeviceCommand>>(
    `/sync/commands/${encodeURIComponent(commandId)}/acknowledge`,
    { method: 'POST', token: deviceToken, body: payload },
  )
  return unwrapEnvelope(res)
}
