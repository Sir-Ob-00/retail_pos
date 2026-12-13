import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type SupportSessionStatus = 'active' | 'ended'
export type SupportSessionEndedBy = 'operator' | 'owner' | 'sign_out' | 'expiry'

export interface SupportSessionOperator {
  id: string
  fullName: string
  email: string
}

export interface SupportSession {
  id: string
  reason: string
  startedAt: string
  expiresAt: string
  status: SupportSessionStatus
  endedAt: string | null
  endedBy: SupportSessionEndedBy | null
  endReason: string | null
  requestCount: number
  businessId: string
  businessName: string
  operator: SupportSessionOperator
}

export interface ListSupportSessionsParams {
  status?: SupportSessionStatus
  businessId?: string
  mine?: boolean
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListSupportSessionsResult {
  sessions: SupportSession[]
  nextCursor: string | null
  hasMore: boolean
}

export interface StartSupportSessionPayload {
  reason: string
  durationMinutes?: number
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

export async function listSupportSessions(
  token: string,
  params: ListSupportSessionsParams = {},
): Promise<ListSupportSessionsResult> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.businessId && params.businessId.trim()) {
    query.set('businessId', params.businessId.trim())
  }
  if (params.mine) query.set('mine', 'true')
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }

  const qs = query.toString()
  const path = qs ? `/superadmin/support-sessions?${qs}` : '/superadmin/support-sessions'
  const response = await apiRequest<CursorListEnvelope<SupportSession>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })

  return {
    sessions: Array.isArray(response?.data) ? response.data : [],
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}

export async function startSupportSession(
  token: string,
  businessId: string,
  payload: StartSupportSessionPayload,
): Promise<SupportSession> {
  const body: Record<string, unknown> = {
    reason: payload.reason.trim(),
  }
  if (typeof payload.durationMinutes === 'number' && Number.isFinite(payload.durationMinutes)) {
    body.durationMinutes = Math.trunc(payload.durationMinutes)
  }

  const response = await apiRequest<ApiSuccessEnvelope<SupportSession>>(
    `/superadmin/businesses/${encodeURIComponent(businessId.trim())}/support-sessions`,
    {
      method: 'POST',
      token,
      body,
    },
  )

  return unwrapEnvelope(response)
}

export async function revokeSupportSession(
  token: string,
  supportSessionId: string,
  reason?: string,
): Promise<SupportSession> {
  const trimmed = reason?.trim()
  const body = trimmed ? { reason: trimmed } : {}

  const response = await apiRequest<ApiSuccessEnvelope<SupportSession>>(
    `/superadmin/support-sessions/${encodeURIComponent(supportSessionId)}/revoke`,
    {
      method: 'POST',
      token,
      body,
    },
  )

  return unwrapEnvelope(response)
}
