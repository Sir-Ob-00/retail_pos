import { apiRequest } from '../../../shared/api/httpClient'

export type PlatformAuditActorType = 'platform_operator' | 'user' | 'system'

export interface PlatformAuditActor {
  type: PlatformAuditActorType
  userId: string | null
  fullName: string | null
  email: string | null
}

export interface PlatformAuditEvent {
  id: string
  action: string
  createdAt?: string
  timestamp?: string
  businessId: string | null
  businessName?: string | null
  actor?: PlatformAuditActor | null
  supportSessionId?: string | null
  requestId?: string | null
  entityType?: string | null
  entityId?: string | null
  targetType?: string | null
  targetId?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  details?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  [key: string]: unknown
}

export interface ListPlatformAuditEventsParams {
  businessId?: string
  actorUserId?: string
  action?: string
  supportSessionId?: string
  requestId?: string
  dateFrom?: string
  dateTo?: string
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListPlatformAuditEventsResult {
  events: PlatformAuditEvent[]
  nextCursor: string | null
  hasMore: boolean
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

export async function listPlatformAuditEvents(
  token: string,
  params: ListPlatformAuditEventsParams = {},
): Promise<ListPlatformAuditEventsResult> {
  const query = new URLSearchParams()
  if (params.businessId?.trim()) query.set('businessId', params.businessId.trim())
  if (params.actorUserId?.trim()) query.set('actorUserId', params.actorUserId.trim())
  if (params.action?.trim()) query.set('action', params.action.trim())
  if (params.supportSessionId?.trim()) {
    query.set('supportSessionId', params.supportSessionId.trim())
  }
  if (params.requestId?.trim()) query.set('requestId', params.requestId.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }

  const qs = query.toString()
  const path = qs ? `/superadmin/audit-events?${qs}` : '/superadmin/audit-events'
  const response = await apiRequest<CursorListEnvelope<PlatformAuditEvent>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })

  return {
    events: Array.isArray(response?.data) ? response.data : [],
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}
