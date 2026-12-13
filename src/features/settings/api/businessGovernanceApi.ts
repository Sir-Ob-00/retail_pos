import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export interface LiveReceiptSettings {
  heading: string | null
  tagline: string | null
  footer: string | null
  taxLabel: string
  taxRateBasisPoints: number
  taxIncludedInPrice: boolean
  showBranchAddress: boolean
  showCashierName: boolean
  showBarcode: boolean
  autoPrintOnComplete: boolean
  version: number
}

export interface LivePosCheckoutSettings {
  allowCashierDiscounts: boolean
  maxCashierDiscountPercent: number
  requireManagerVoidApproval: boolean
  requireOpeningFloat: boolean
  idleLockMinutes: number
  version: number
}

export interface LiveBusinessSettings {
  receipt: LiveReceiptSettings
  posCheckout: LivePosCheckoutSettings
}

export interface LiveBranchConfiguration {
  branch: {
    id: string
    name: string
    code: string
    address: string | null
    city: string | null
    timezone: string
  }
  currency: string
  currencyExponent: number
  receipt: LiveReceiptSettings
  posCheckout: LivePosCheckoutSettings
  tills: Array<{
    id: string
    name: string
    deviceType: string
    receiptPrefix: string
  }>
}

export interface LiveBusinessAuditEvent {
  id: string
  occurredAt: string
  action: string
  actor: {
    type?: string
    userId?: string | null
    membershipId?: string | null
    fullName?: string | null
    name?: string | null
    email?: string | null
  } | null
  entity: { type: string; id: string } | null
  branchId: string | null
  supportSessionId: string | null
  requestId: string | null
  ipAddress: string | null
  userAgent: string | null
  details: Record<string, unknown> | null
}

export interface LiveBusinessSupportSession {
  id: string
  reason: string
  startedAt: string
  expiresAt: string
  status: 'active' | 'ended'
  endedAt: string | null
  endedBy: 'operator' | 'owner' | 'sign_out' | 'expiry' | null
  endReason: string | null
  requestCount: number
  operator: { fullName: string }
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

// ── SETTINGS (4) ────────────────────────────────────────────────────────────

export async function getBranchConfiguration(
  token: string,
  businessId: string,
  branchId: string,
  signal?: AbortSignal,
): Promise<LiveBranchConfiguration> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBranchConfiguration>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}/configuration`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function getBusinessSettings(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LiveBusinessSettings> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSettings>>(
    `/businesses/${encodeURIComponent(businessId)}/settings`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateReceiptSettingsApi(
  token: string,
  businessId: string,
  version: number,
  payload: Partial<Omit<LiveReceiptSettings, 'version'>>,
): Promise<LiveReceiptSettings> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveReceiptSettings>>(
    `/businesses/${encodeURIComponent(businessId)}/settings/receipt`,
    { method: 'PATCH', token, ifMatch: version, body: payload },
  )
  return unwrapEnvelope(res)
}

export async function updatePosCheckoutSettingsApi(
  token: string,
  businessId: string,
  version: number,
  payload: Partial<Omit<LivePosCheckoutSettings, 'version'>>,
): Promise<LivePosCheckoutSettings> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePosCheckoutSettings>>(
    `/businesses/${encodeURIComponent(businessId)}/settings/posCheckout`,
    { method: 'PATCH', token, ifMatch: version, body: payload },
  )
  return unwrapEnvelope(res)
}

// ── AUDIT (2) ───────────────────────────────────────────────────────────────

export async function listBusinessAuditEvents(
  token: string,
  businessId: string,
  params: {
    actorMembershipId?: string
    action?: string
    entityType?: string
    entityId?: string
    branchId?: string
    requestId?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ events: LiveBusinessAuditEvent[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.actorMembershipId?.trim()) query.set('actorMembershipId', params.actorMembershipId.trim())
  if (params.action?.trim()) query.set('action', params.action.trim())
  if (params.entityType?.trim()) query.set('entityType', params.entityType.trim())
  if (params.entityId?.trim()) query.set('entityId', params.entityId.trim())
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.requestId?.trim()) query.set('requestId', params.requestId.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveBusinessAuditEvent>>(
    `/businesses/${encodeURIComponent(businessId)}/audit-events${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    events: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getBusinessAuditEvent(
  token: string,
  businessId: string,
  auditEventId: string,
  signal?: AbortSignal,
): Promise<LiveBusinessAuditEvent> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessAuditEvent>>(
    `/businesses/${encodeURIComponent(businessId)}/audit-events/${encodeURIComponent(auditEventId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── SUPPORT (2) ─────────────────────────────────────────────────────────────

export async function listBusinessSupportSessions(
  token: string,
  businessId: string,
  params: {
    status?: 'active' | 'ended'
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{
  sessions: LiveBusinessSupportSession[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveBusinessSupportSession>>(
    `/businesses/${encodeURIComponent(businessId)}/support-sessions${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    sessions: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function revokeBusinessSupportSession(
  token: string,
  businessId: string,
  supportSessionId: string,
  reason?: string,
): Promise<LiveBusinessSupportSession> {
  const body: Record<string, string> = {}
  if (reason?.trim()) body.reason = reason.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSupportSession>>(
    `/businesses/${encodeURIComponent(businessId)}/support-sessions/${encodeURIComponent(supportSessionId)}/revoke`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}
