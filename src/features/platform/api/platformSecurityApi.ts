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

export type SecurityAlertSeverity = 'low' | 'medium' | 'high'
export type SecurityAlertStatus = 'open' | 'investigating' | 'resolved' | 'dismissed'

export interface SecurityAlertHistoryEntry {
  from: string
  to: string
  note: string | null
  byUserId: string
  byName: string
  at: string
}

export interface PlatformSecurityAlert {
  id: string
  kind: string
  title: string
  severity: SecurityAlertSeverity
  status: SecurityAlertStatus
  business: { id: string; name: string } | null
  user: { id: string; fullName: string; email: string; status: string } | null
  deviceId: string | null
  ipAddress: string | null
  details?: Record<string, unknown>
  occurrences: number
  history?: SecurityAlertHistoryEntry[]
  firstSeenAt: string
  lastSeenAt: string
  closedAt: string | null
  version: number
}

export interface ListSecurityAlertsParams extends CursorParams {
  status?: SecurityAlertStatus
  severity?: SecurityAlertSeverity
  kind?: string
  businessId?: string
}

const BASE = '/superadmin/security/alerts'

export async function listSecurityAlerts(
  token: string,
  params: ListSecurityAlertsParams = {},
): Promise<CursorPage<PlatformSecurityAlert>> {
  const qs = buildQuery({
    status: params.status,
    severity: params.severity,
    kind: params.kind,
    businessId: params.businessId,
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<PlatformSecurityAlert>>(`${BASE}${qs}`, {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

export async function getSecurityAlert(token: string, id: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<PlatformSecurityAlert>>(`${BASE}/${encodeURIComponent(id)}`, {
    token,
    signal,
  })
  return unwrapEnvelope(res)
}

export async function updateSecurityAlert(
  token: string,
  id: string,
  version: number,
  payload: { status: Exclude<SecurityAlertStatus, 'open'>; note?: string },
) {
  const res = await apiRequest<Envelope<PlatformSecurityAlert>>(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: compact({ status: payload.status, note: payload.note?.trim() || undefined }),
  })
  return unwrapEnvelope(res)
}
