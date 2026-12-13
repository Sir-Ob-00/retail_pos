import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LiveTillDeviceType = 'web' | 'windows_electron'
export type LiveTillStatus = 'active' | 'revoked'
export type LiveShiftStatus = 'open' | 'closed'
export type LiveShiftBalanceFilter = 'balanced' | 'variance'

export interface PosActor {
  userId: string
  name: string
}

export interface LiveTill {
  id: string
  name: string
  branch: { id: string; name: string }
  deviceType: LiveTillDeviceType | string
  receiptPrefix: string
  lastReceiptNumber: number
  status: LiveTillStatus
  revokedAt: string | null
  revokedReason: string | null
  openShift: {
    id: string
    openedAt: string
    cashier: PosActor
  } | null
  version: number
  createdAt: string
}

export interface LiveShiftTotals {
  count: number
  cashMinor: number
  mobileMoneyMinor: number
  cardMinor: number
}

export interface LiveShiftReconciliation {
  id: string
  countedCashMinor: number
  varianceMinor: number
  reason: string
  evidenceReferences: string[]
  reviewedBy: PosActor | null
  createdAt: string
}

export interface LiveShiftActivity {
  id: string
  action: string
  actor: PosActor | null
  at: string
}

export interface LiveShift {
  id: string
  branch: { id: string; name: string }
  till: { id: string; name: string }
  cashier: PosActor
  status: LiveShiftStatus
  currency: string
  currencyExponent: number
  timezone: string
  businessDate: string
  openedAt: string
  openingFloatMinor: number
  sales: LiveShiftTotals
  refunds: LiveShiftTotals
  expectedCashMinor: number
  countedCashMinor: number | null
  varianceMinor: number | null
  closingNote: string | null
  closedAt: string | null
  closedBy: PosActor | null
  provisional: boolean
  version: number
  reconciliations?: LiveShiftReconciliation[]
  activity?: LiveShiftActivity[]
}

export interface LiveShiftSummary extends LiveShift {
  netSalesMinor: number
  latestReconciliation: LiveShiftReconciliation | null
  frozen: boolean
  syncComplete: boolean
}

interface CursorListMeta {
  requestId?: string
  nextCursor?: string | null
  hasMore?: boolean
}

interface CursorListEnvelope<T> {
  data: T[]
  meta?: CursorListMeta
}

export function generatePosIdempotencyKey(prefix = 'pos'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// ── TILLS (6) ───────────────────────────────────────────────────────────────

export async function listTills(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    status?: LiveTillStatus
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ tills: LiveTill[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    tills: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createTill(
  token: string,
  businessId: string,
  payload: { branchId: string; name: string; deviceType: LiveTillDeviceType },
  idempotencyKey: string,
): Promise<LiveTill> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills`,
    {
      method: 'POST',
      token,
      idempotencyKey,
      body: {
        branchId: payload.branchId,
        name: payload.name.trim(),
        deviceType: payload.deviceType,
      },
    },
  )
  return unwrapEnvelope(res)
}

export async function getTill(
  token: string,
  businessId: string,
  tillId: string,
  signal?: AbortSignal,
): Promise<LiveTill> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function renameTill(
  token: string,
  businessId: string,
  tillId: string,
  version: number,
  name: string,
): Promise<LiveTill> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body: { name: name.trim() },
    },
  )
  return unwrapEnvelope(res)
}

export async function revokeTill(
  token: string,
  businessId: string,
  tillId: string,
  reason: string,
): Promise<LiveTill> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}/revoke`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function reauthorizeTill(
  token: string,
  businessId: string,
  tillId: string,
  reason: string,
): Promise<LiveTill> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTill>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}/reauthorize`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// ── SHIFTS (7) ──────────────────────────────────────────────────────────────

export async function getCurrentShift(
  token: string,
  businessId: string,
  branchId: string,
  tillId: string,
  signal?: AbortSignal,
): Promise<LiveShift | null> {
  const qs = new URLSearchParams({ branchId, tillId }).toString()
  const res = await apiRequest<ApiSuccessEnvelope<LiveShift | null>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts/current?${qs}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function listShifts(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    tillId?: string
    cashierUserId?: string
    status?: LiveShiftStatus
    balance?: LiveShiftBalanceFilter
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ shifts: LiveShift[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.tillId?.trim()) query.set('tillId', params.tillId.trim())
  if (params.cashierUserId?.trim()) query.set('cashierUserId', params.cashierUserId.trim())
  if (params.status) query.set('status', params.status)
  if (params.balance) query.set('balance', params.balance)
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveShift>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    shifts: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function openShift(
  token: string,
  businessId: string,
  payload: { branchId: string; tillId: string; openingFloatMinor?: number },
  idempotencyKey: string,
): Promise<LiveShift> {
  const body: Record<string, unknown> = {
    branchId: payload.branchId,
    tillId: payload.tillId,
  }
  if (typeof payload.openingFloatMinor === 'number') {
    body.openingFloatMinor = Math.trunc(payload.openingFloatMinor)
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveShift>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export async function getShift(
  token: string,
  businessId: string,
  shiftId: string,
  signal?: AbortSignal,
): Promise<LiveShift> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveShift>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts/${encodeURIComponent(shiftId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function getShiftSummary(
  token: string,
  businessId: string,
  shiftId: string,
  signal?: AbortSignal,
): Promise<LiveShiftSummary> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveShiftSummary>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts/${encodeURIComponent(shiftId)}/summary`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function closeShift(
  token: string,
  businessId: string,
  shiftId: string,
  payload: { countedCashMinor: number; closingNote?: string | null },
  idempotencyKey: string,
): Promise<LiveShift> {
  const body: Record<string, unknown> = {
    countedCashMinor: Math.trunc(payload.countedCashMinor),
  }
  if (payload.closingNote?.trim()) {
    body.closingNote = payload.closingNote.trim()
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveShift>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts/${encodeURIComponent(shiftId)}/close`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export async function reconcileShift(
  token: string,
  businessId: string,
  shiftId: string,
  payload: {
    countedCashMinor: number
    reason: string
    evidenceReferences?: string[]
  },
  idempotencyKey: string,
): Promise<LiveShift> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveShift>>(
    `/businesses/${encodeURIComponent(businessId)}/shifts/${encodeURIComponent(shiftId)}/reconciliation`,
    {
      method: 'POST',
      token,
      idempotencyKey,
      body: {
        countedCashMinor: Math.trunc(payload.countedCashMinor),
        reason: payload.reason.trim(),
        evidenceReferences: payload.evidenceReferences ?? [],
      },
    },
  )
  return unwrapEnvelope(res)
}

// ── TILL ENROLMENT & SYNC REQUESTS (3) ──────────────────────────────────────

export interface LiveTillEnrollmentCode {
  tillId: string
  enrollmentCode: string
  expiresAt: string
}

export interface LiveTillSyncRequest {
  requestId: string
  deviceId: string
  status: 'queued' | 'delivered' | 'acknowledged' | 'failed' | 'expired' | string
  observed?: {
    lastPushAt: string | null
    lastAckedSequence: number | null
    reportedQueueDepth: number | null
    uploadedSinceRequest: boolean
  }
}

export async function createTillEnrollmentCode(
  token: string,
  businessId: string,
  tillId: string,
): Promise<LiveTillEnrollmentCode> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTillEnrollmentCode>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}/enrollment-codes`,
    { method: 'POST', token, body: {} },
  )
  return unwrapEnvelope(res)
}

export async function createTillSyncRequest(
  token: string,
  businessId: string,
  tillId: string,
  reason?: string,
): Promise<LiveTillSyncRequest> {
  const body = reason?.trim() ? { reason: reason.trim() } : {}
  const res = await apiRequest<ApiSuccessEnvelope<LiveTillSyncRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}/sync-requests`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

export async function getTillSyncRequest(
  token: string,
  businessId: string,
  tillId: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<LiveTillSyncRequest> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTillSyncRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/tills/${encodeURIComponent(tillId)}/sync-requests/${encodeURIComponent(requestId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── OFFLINE SELLING: SYNC EXCEPTIONS (3) ────────────────────────────────────

export type SyncExceptionKind =
  | 'sale_review'
  | 'shift_review'
  | 'negative_stock'
  | 'event_conflict'
  | string

export type SyncExceptionStatus = 'open' | 'investigating' | 'accepted' | string

export interface LiveSyncException {
  id: string
  branchId: string
  deviceId: string
  saleId: string | null
  shiftId: string | null
  kind: SyncExceptionKind
  status: SyncExceptionStatus
  findings: Record<string, unknown>
  decisions: Array<{
    decision: 'accept' | 'investigate' | string
    reason: string
    byUserId: string
    at: string
  }>
  resolvedByUserId: string | null
  resolvedAt: string | null
  version: number
  createdAt: string
  event: {
    eventId: string
    sequence: number
    type: string
    outcome: string
    occurredAt: string
    receivedAt: string
    payload?: Record<string, unknown>
  } | null
}

export async function listSyncExceptions(
  token: string,
  businessId: string,
  params: {
    status?: SyncExceptionStatus
    branchId?: string
    kind?: SyncExceptionKind
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ exceptions: LiveSyncException[]; nextCursor: string | null; hasMore: boolean }> {
  const q = new URLSearchParams()
  if (params.status) q.set('status', params.status)
  if (params.branchId) q.set('branchId', params.branchId)
  if (params.kind) q.set('kind', params.kind)
  if (params.cursor) q.set('cursor', params.cursor)
  if (params.limit) q.set('limit', String(params.limit))
  const qs = q.toString()
  const res = await apiRequest<CursorListEnvelope<LiveSyncException>>(
    `/businesses/${encodeURIComponent(businessId)}/sync-exceptions${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    exceptions: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getSyncException(
  token: string,
  businessId: string,
  exceptionId: string,
  signal?: AbortSignal,
): Promise<LiveSyncException> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveSyncException>>(
    `/businesses/${encodeURIComponent(businessId)}/sync-exceptions/${encodeURIComponent(exceptionId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function resolveSyncException(
  token: string,
  businessId: string,
  exceptionId: string,
  payload: {
    decision: 'accept' | 'investigate'
    reason: string
  },
): Promise<LiveSyncException> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveSyncException>>(
    `/businesses/${encodeURIComponent(businessId)}/sync-exceptions/${encodeURIComponent(exceptionId)}/resolve`,
    {
      method: 'POST',
      token,
      body: {
        decision: payload.decision,
        reason: payload.reason.trim(),
      },
    },
  )
  return unwrapEnvelope(res)
}
