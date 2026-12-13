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
