import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export interface BusinessContextData {
  business: {
    id: string
    name: string
    status: 'active' | 'suspended' | 'closed' | string
    currency: string
    currencyExponent: number
    timezone: string
  }
  membership: {
    id: string | null
    role: string
    capabilities: string[]
  }
  supportSession: {
    id: string
    expiresAt: string
  } | null
  branches: Array<{
    id: string
    name: string
    code: string
    timezone: string
    isHeadquarters: boolean
  }>
  activeBranchId: string | null
  subscription: {
    status: string
    restricted: boolean
    plan?: {
      code: string
      name: string
    }
    trialEndsAt?: string | null
    currentPeriodEndsAt?: string | null
    limits?: {
      branches: number
      staff: number
      tills: number
    }
    usage?: {
      branches: number
      staff: number
    }
  }
}

export interface BusinessProfileData {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  country: string | null
  currency: string
  currencyExponent: number
  timezone: string
  status: 'active' | 'suspended' | 'closed' | string
  legalName?: string | null
  registrationNumber?: string | null
  taxId?: string | null
  version?: number
  createdAt?: string
  updatedAt?: string
}

export interface UpdateBusinessProfilePayload {
  name?: string
  legalName?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  registrationNumber?: string | null
  taxId?: string | null
}

export type LiveBranchStatus = 'active' | 'archived'
export type BranchListStatusFilter = 'active' | 'archived' | 'all'

export interface LiveBranchManager {
  membershipId: string
  fullName: string
  role: string
}

export interface LiveBranchSummary {
  staffCount: number
  assignedStaff: Array<{
    membershipId: string
    fullName: string
    role: string
  }>
}

export interface LiveBranch {
  id: string
  name: string
  code: string
  address: string | null
  city: string | null
  timezone: string
  isHeadquarters: boolean
  manager: LiveBranchManager | null
  summary?: LiveBranchSummary
  status: LiveBranchStatus
  archivedAt?: string | null
  archivedReason?: string | null
  version?: number
  createdAt?: string
  updatedAt?: string
}

export interface ListBranchesParams {
  status?: BranchListStatusFilter
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListBranchesResult {
  branches: LiveBranch[]
  nextCursor: string | null
  hasMore: boolean
}

export interface CreateBranchPayload {
  name: string
  code: string
  address?: string | null
  city?: string | null
  timezone?: string
  isHeadquarters?: boolean
  managerMembershipId?: string
}

export interface UpdateBranchPayload {
  name?: string
  code?: string
  address?: string | null
  city?: string | null
  timezone?: string
  isHeadquarters?: true
  managerMembershipId?: string | null
}

export interface LiveBranchArchiveBlocker {
  kind: string
  detail: string
  referenceIds: string[]
  count: number
  links: string[]
}

export interface BranchArchiveReadiness {
  branchId: string
  ready: boolean
  blockers: LiveBranchArchiveBlocker[]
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

function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export async function getBusinessContext(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<BusinessContextData> {
  const response = await apiRequest<ApiSuccessEnvelope<BusinessContextData>>(
    `/businesses/${encodeURIComponent(businessId)}/context`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(response)
}

export async function getBusinessProfile(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<BusinessProfileData> {
  const response = await apiRequest<ApiSuccessEnvelope<BusinessProfileData>>(
    `/businesses/${encodeURIComponent(businessId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(response)
}

export async function updateBusinessProfile(
  token: string,
  businessId: string,
  version: number,
  payload: UpdateBusinessProfilePayload,
): Promise<BusinessProfileData> {
  const body: Record<string, string | null> = {}
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.legalName !== undefined) body.legalName = nullableTrim(payload.legalName) ?? null
  if (payload.email !== undefined) body.email = nullableTrim(payload.email) ?? null
  if (payload.phone !== undefined) body.phone = nullableTrim(payload.phone) ?? null
  if (payload.address !== undefined) body.address = nullableTrim(payload.address) ?? null
  if (payload.city !== undefined) body.city = nullableTrim(payload.city) ?? null
  if (payload.country !== undefined) body.country = nullableTrim(payload.country) ?? null
  if (payload.registrationNumber !== undefined) {
    body.registrationNumber = nullableTrim(payload.registrationNumber) ?? null
  }
  if (payload.taxId !== undefined) body.taxId = nullableTrim(payload.taxId) ?? null

  const response = await apiRequest<ApiSuccessEnvelope<BusinessProfileData>>(
    `/businesses/${encodeURIComponent(businessId)}`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function listBranches(
  token: string,
  businessId: string,
  params: ListBranchesParams = {},
): Promise<ListBranchesResult> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const base = `/businesses/${encodeURIComponent(businessId)}/branches`
  const response = await apiRequest<CursorListEnvelope<LiveBranch>>(qs ? `${base}?${qs}` : base, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    branches: Array.isArray(response?.data) ? response.data : [],
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}

export async function createBranch(
  token: string,
  businessId: string,
  payload: CreateBranchPayload,
): Promise<LiveBranch> {
  const body: Record<string, unknown> = {
    name: payload.name.trim(),
    code: payload.code.trim().toUpperCase(),
  }
  const address = nullableTrim(payload.address)
  if (address !== undefined) body.address = address
  const city = nullableTrim(payload.city)
  if (city !== undefined) body.city = city
  if (payload.timezone?.trim()) body.timezone = payload.timezone.trim()
  if (payload.isHeadquarters === true) body.isHeadquarters = true
  if (payload.managerMembershipId?.trim()) {
    body.managerMembershipId = payload.managerMembershipId.trim()
  }

  const response = await apiRequest<ApiSuccessEnvelope<LiveBranch>>(
    `/businesses/${encodeURIComponent(businessId)}/branches`,
    {
      method: 'POST',
      token,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function getBranch(
  token: string,
  businessId: string,
  branchId: string,
  signal?: AbortSignal,
): Promise<LiveBranch> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveBranch>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(response)
}

export async function updateBranch(
  token: string,
  businessId: string,
  branchId: string,
  version: number,
  payload: UpdateBranchPayload,
): Promise<LiveBranch> {
  const body: Record<string, unknown> = {}
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.code !== undefined) body.code = payload.code.trim().toUpperCase()
  if (payload.address !== undefined) body.address = nullableTrim(payload.address) ?? null
  if (payload.city !== undefined) body.city = nullableTrim(payload.city) ?? null
  if (payload.timezone?.trim()) body.timezone = payload.timezone.trim()
  // Backend only allows isHeadquarters: true (moves HQ here; never sends false).
  if (payload.isHeadquarters === true) body.isHeadquarters = true
  if (payload.managerMembershipId !== undefined) {
    body.managerMembershipId = nullableTrim(payload.managerMembershipId) ?? null
  }

  const response = await apiRequest<ApiSuccessEnvelope<LiveBranch>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function getBranchArchiveReadiness(
  token: string,
  businessId: string,
  branchId: string,
  signal?: AbortSignal,
): Promise<BranchArchiveReadiness> {
  const response = await apiRequest<ApiSuccessEnvelope<BranchArchiveReadiness>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}/archive-readiness`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(response)
}

export async function archiveBranch(
  token: string,
  businessId: string,
  branchId: string,
  reason: string,
): Promise<LiveBranch> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveBranch>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}/archive`,
    {
      method: 'POST',
      token,
      body: { reason: reason.trim() },
    },
  )
  return unwrapEnvelope(response)
}

export async function reactivateBranch(
  token: string,
  businessId: string,
  branchId: string,
  reason: string,
): Promise<LiveBranch> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveBranch>>(
    `/businesses/${encodeURIComponent(businessId)}/branches/${encodeURIComponent(branchId)}/reactivate`,
    {
      method: 'POST',
      token,
      body: { reason: reason.trim() },
    },
  )
  return unwrapEnvelope(response)
}
