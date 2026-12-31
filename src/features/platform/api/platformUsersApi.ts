import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import {
  buildQuery,
  toCursorPage,
  type CursorListEnvelope,
  type CursorPage,
  type CursorParams,
  type Envelope,
} from '../../../shared/api/apiHelpers'

export type PlatformUserStatus = 'active' | 'suspended'

export interface PlatformUserMembership {
  id: string
  role: string
  status: string
  business: { id: string; name: string; status: string }
}

export interface PlatformUser {
  id: string
  email: string
  fullName: string
  phone: string | null
  jobTitle: string | null
  status: PlatformUserStatus
  emailVerified: boolean
  passwordChangeRequired: boolean
  mfaEnabled: boolean
  lastLoginAt: string | null
  createdAt: string
  memberships: PlatformUserMembership[]
}

export async function listPlatformUsers(
  token: string,
  params: CursorParams & { status?: PlatformUserStatus; role?: string; businessId?: string; search?: string } = {},
): Promise<CursorPage<PlatformUser>> {
  const qs = buildQuery({
    status: params.status,
    role: params.role,
    businessId: params.businessId,
    search: params.search,
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<PlatformUser>>(`/superadmin/users${qs}`, {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

export async function togglePlatformUserStatus(token: string, userId: string, reason: string) {
  const res = await apiRequest<Envelope<PlatformUser>>(
    `/superadmin/users/${encodeURIComponent(userId)}/toggle-status`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}
