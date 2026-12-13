import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type StaffMemberRole =
  | 'business_owner'
  | 'branch_manager'
  | 'sales_person'
  | 'stockkeeper'
  | 'cashier'

export type StaffMembershipStatus = 'active' | 'revoked'
export type StaffAccountStatus = 'active' | 'suspended' | 'deleted'

export interface StaffRecentActivityItem {
  action: string
  createdAt: string
}

export interface LiveStaffMember {
  membershipId: string
  fullName: string
  email: string
  avatarUrl: string | null
  role: StaffMemberRole
  allBranches: boolean
  branchIds: string[]
  status: StaffMembershipStatus
  accountStatus: StaffAccountStatus | string
  mfaEnabled: boolean
  mfa?: {
    enabled: boolean
    methods: string[]
  }
  lastLoginAt: string | null
  joinedAt: string
  revokedAt: string | null
  revokedReason: string | null
  version: number
  accountCreated?: boolean
  recentActivity?: StaffRecentActivityItem[]
}

export const STAFF_ROLE_LABELS: Record<StaffMemberRole, string> = {
  business_owner: 'Business Owner',
  branch_manager: 'Branch Manager',
  sales_person: 'Sales Person',
  stockkeeper: 'Stockkeeper',
  cashier: 'Cashier',
}

export const STAFF_ROLES: StaffMemberRole[] = [
  'business_owner',
  'branch_manager',
  'sales_person',
  'stockkeeper',
  'cashier',
]

export interface ListStaffParams {
  status?: StaffMembershipStatus
  role?: StaffMemberRole
  branchId?: string
  search?: string
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListStaffResult {
  members: LiveStaffMember[]
  nextCursor: string | null
  hasMore: boolean
}

export interface AddStaffPayload {
  fullName: string
  email: string
  password: string
  role: StaffMemberRole
  branchIds?: string[]
  currentPassword?: string
  mfaEnabled?: true
}

export interface UpdateStaffPayload {
  role: StaffMemberRole
  branchIds?: string[]
  currentPassword?: string
  fullName?: string
  mfaEnabled?: true
}

export interface RestoreStaffPayload {
  reason: string
  role?: StaffMemberRole
  branchIds?: string[]
  currentPassword?: string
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

export async function listStaff(
  token: string,
  businessId: string,
  params: ListStaffParams = {},
): Promise<ListStaffResult> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.role) query.set('role', params.role)
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const base = `/businesses/${encodeURIComponent(businessId)}/staff`
  const response = await apiRequest<CursorListEnvelope<LiveStaffMember>>(
    qs ? `${base}?${qs}` : base,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    members: Array.isArray(response?.data) ? response.data : [],
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}

export async function addStaffMember(
  token: string,
  businessId: string,
  payload: AddStaffPayload,
): Promise<LiveStaffMember> {
  const body: Record<string, unknown> = {
    fullName: payload.fullName.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    role: payload.role,
    mfaEnabled: true,
  }
  if (payload.role !== 'business_owner' && Array.isArray(payload.branchIds)) {
    body.branchIds = payload.branchIds
  }
  if (payload.role === 'business_owner' && payload.currentPassword) {
    body.currentPassword = payload.currentPassword
  }

  const response = await apiRequest<ApiSuccessEnvelope<LiveStaffMember>>(
    `/businesses/${encodeURIComponent(businessId)}/staff`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(response)
}

export async function getStaffMember(
  token: string,
  businessId: string,
  membershipId: string,
  signal?: AbortSignal,
): Promise<LiveStaffMember> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveStaffMember>>(
    `/businesses/${encodeURIComponent(businessId)}/staff/${encodeURIComponent(membershipId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(response)
}

export async function updateStaffMember(
  token: string,
  businessId: string,
  membershipId: string,
  version: number,
  payload: UpdateStaffPayload,
): Promise<LiveStaffMember> {
  const body: Record<string, unknown> = {
    role: payload.role,
    mfaEnabled: true,
  }
  if (payload.role !== 'business_owner' && Array.isArray(payload.branchIds)) {
    body.branchIds = payload.branchIds
  }
  if (payload.currentPassword) {
    body.currentPassword = payload.currentPassword
  }
  if (payload.fullName !== undefined && payload.fullName.trim()) {
    body.fullName = payload.fullName.trim()
  }

  const response = await apiRequest<ApiSuccessEnvelope<LiveStaffMember>>(
    `/businesses/${encodeURIComponent(businessId)}/staff/${encodeURIComponent(membershipId)}`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function revokeStaffMember(
  token: string,
  businessId: string,
  membershipId: string,
  reason: string,
): Promise<LiveStaffMember> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveStaffMember>>(
    `/businesses/${encodeURIComponent(businessId)}/staff/${encodeURIComponent(membershipId)}/revoke`,
    {
      method: 'POST',
      token,
      body: { reason: reason.trim() },
    },
  )
  return unwrapEnvelope(response)
}

export async function restoreStaffMember(
  token: string,
  businessId: string,
  membershipId: string,
  payload: RestoreStaffPayload,
): Promise<LiveStaffMember> {
  const body: Record<string, unknown> = {
    reason: payload.reason.trim(),
  }
  if (payload.role) body.role = payload.role
  if (payload.role !== 'business_owner' && Array.isArray(payload.branchIds) && payload.branchIds.length > 0) {
    body.branchIds = payload.branchIds
  }
  if (payload.role === 'business_owner' && payload.currentPassword) {
    body.currentPassword = payload.currentPassword
  }

  const response = await apiRequest<ApiSuccessEnvelope<LiveStaffMember>>(
    `/businesses/${encodeURIComponent(businessId)}/staff/${encodeURIComponent(membershipId)}/restore`,
    {
      method: 'POST',
      token,
      body,
    },
  )
  return unwrapEnvelope(response)
}
