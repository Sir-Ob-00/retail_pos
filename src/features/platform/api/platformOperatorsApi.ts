import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type PlatformOperatorStatus = 'active' | 'suspended'

export interface PlatformOperator {
  id: string
  email: string
  fullName: string
  phone: string | null
  jobTitle: string | null
  status: PlatformOperatorStatus
  emailVerified: boolean
  passwordChangeRequired: boolean
  mfaEnabled: boolean
  lastLoginAt: string | null
  createdAt: string
  version?: number
}

export interface ListPlatformOperatorsParams {
  status?: PlatformOperatorStatus
  search?: string
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListPlatformOperatorsResult {
  operators: PlatformOperator[]
  nextCursor: string | null
  hasMore: boolean
}

export interface CreatePlatformOperatorPayload {
  fullName: string
  email: string
  password: string
  phone?: string
  jobTitle?: string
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

export async function listPlatformOperators(
  token: string,
  params: ListPlatformOperatorsParams = {},
): Promise<ListPlatformOperatorsResult> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.search && params.search.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }

  const qs = query.toString()
  const path = qs ? `/superadmin/admins?${qs}` : '/superadmin/admins'
  const response = await apiRequest<CursorListEnvelope<PlatformOperator>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })

  const operators = Array.isArray(response?.data) ? response.data : []
  return {
    operators,
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}

export async function createPlatformOperator(
  token: string,
  payload: CreatePlatformOperatorPayload,
): Promise<PlatformOperator> {
  const body: Record<string, string> = {
    fullName: payload.fullName.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  }
  const phone = payload.phone?.trim()
  if (phone) body.phone = phone
  const jobTitle = payload.jobTitle?.trim()
  if (jobTitle) body.jobTitle = jobTitle

  const response = await apiRequest<ApiSuccessEnvelope<PlatformOperator>>('/superadmin/admins', {
    method: 'POST',
    token,
    body,
  })
  return unwrapEnvelope(response)
}

export async function togglePlatformOperatorStatus(
  token: string,
  userId: string,
  reason: string,
): Promise<PlatformOperator> {
  const response = await apiRequest<ApiSuccessEnvelope<PlatformOperator>>(
    `/superadmin/admins/${encodeURIComponent(userId)}/toggle-status`,
    {
      method: 'POST',
      token,
      body: { reason: reason.trim() },
    },
  )
  return unwrapEnvelope(response)
}

export interface UpdatePlatformOperatorPayload {
  fullName?: string
  phone?: string | null
  jobTitle?: string | null
}

// PATCH /superadmin/admins/{userId}
export async function updatePlatformOperator(
  token: string,
  userId: string,
  version: number | undefined,
  payload: UpdatePlatformOperatorPayload,
): Promise<PlatformOperator> {
  const body: Record<string, string | null> = {}
  if (payload.fullName !== undefined) body.fullName = payload.fullName.trim()
  if (payload.phone !== undefined) body.phone = payload.phone?.trim() || null
  if (payload.jobTitle !== undefined) body.jobTitle = payload.jobTitle?.trim() || null
  const response = await apiRequest<ApiSuccessEnvelope<PlatformOperator>>(
    `/superadmin/admins/${encodeURIComponent(userId)}`,
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(response)
}
