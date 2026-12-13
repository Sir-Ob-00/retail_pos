import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'
import type {
  BillingCycle,
  LivePlatformSubscription,
  SubscriptionStatus,
} from './platformBillingApi'

export type PlatformBusinessStatus = 'active' | 'suspended' | 'closed'
export type PlatformBusinessHealthStatus = 'healthy' | 'attention' | 'at_risk' | 'closed'
export type PlatformFeatureFlagKey =
  | 'product_imports'
  | 'transfers'
  | 'exports'
  | 'offline_selling'

export interface OnboardBusinessPayload {
  business: {
    name: string
    legalName?: string
    phone?: string
    address?: string
    city?: string
    country?: string
  }
  branch: {
    name: string
    code?: string
    address?: string
    city?: string
    timezone?: string
  }
  owner: {
    fullName: string
    email: string
    phone?: string
    password: string
  }
  planCode?: string
  trialDays?: number
}

export interface OnboardBusinessResponse {
  business: {
    id: string
    name: string
  }
  branch: {
    id: string
    name: string
    code: string
  }
  owner: {
    userId: string
    membershipId: string
    email: string
    accountCreated: boolean
  }
  subscription: {
    plan: string
    status: string
    trialEndsAt: string
  }
}

export interface LivePlatformBusinessListItem {
  id: string
  name: string
  legalName: string | null
  country: string | null
  city: string | null
  currency: string
  status: PlatformBusinessStatus
  mrrMinor: number
  overdueInvoices: number
  health: {
    status: PlatformBusinessHealthStatus
    reasons: string[]
  }
  usage: {
    branches: number
    staff: number
    tills: number
  }
  createdAt: string
  owner: {
    id: string
    fullName: string
    email: string
  } | null
  subscription: {
    plan: { id: string; code: string; name: string }
    status: SubscriptionStatus
    billingCycle: BillingCycle | null
    trialEndsAt: string | null
    currentPeriodEndsAt: string | null
    heldByPlatform: boolean
  } | null
}

export interface LivePlatformBusinessDetail {
  id: string
  name: string
  legalName: string | null
  country: string | null
  city: string | null
  currency: string
  status: PlatformBusinessStatus
  mrrMinor: number
  overdueInvoices: number
  health: {
    status: PlatformBusinessHealthStatus
    reasons: string[]
  }
  usage: {
    branches: number
    staff: number
    tills: number
  }
  createdAt: string
  email: string | null
  phone: string | null
  address: string | null
  registrationNumber: string | null
  taxId: string | null
  timezone: string
  statusReason: string | null
  statusChangedAt: string | null
  owners: Array<{
    membershipId: string
    id: string
    fullName: string
    email: string
  }>
  subscription: LivePlatformSubscription | null
  entitlements?: {
    limits?: { branches: number; staff: number; tills: number }
    [key: string]: unknown
  } | null
  recentInvoices: Array<{
    id: string
    number: string
    kind: string
    status: string
    amountMinor: number
    paidMinor: number
    dueAt: string
    createdAt: string
  }>
  features: Record<PlatformFeatureFlagKey, boolean>
  activeSupportSessions: Array<{
    id: string
    operatorId: string
    startedAt: string
    expiresAt: string
  }>
  version: number
}

export interface LiveFeatureFlagEntry {
  flag: PlatformFeatureFlagKey
  label: string
  enabled: boolean
}

export interface LiveFeatureFlagsData {
  flags: LiveFeatureFlagEntry[]
  version: number
}

export interface UpdatePlatformBusinessPayload {
  reason: string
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

interface CursorListMeta {
  requestId?: string
  nextCursor?: string | null
  hasMore?: boolean
}

interface CursorListEnvelope<T> {
  data: T[]
  meta?: CursorListMeta
}

export function generateBusinessIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `biz-${crypto.randomUUID()}`
  }
  const randomPart = Math.random().toString(36).slice(2, 12)
  return `biz-${Date.now()}-${randomPart}`
}

function cleanOptional(value?: string): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

// 1. POST /superadmin/businesses
export async function onboardBusiness(
  token: string,
  payload: OnboardBusinessPayload,
  idempotencyKey: string,
): Promise<OnboardBusinessResponse> {
  const businessBody: Record<string, string> = {
    name: payload.business.name.trim(),
  }
  const legalName = cleanOptional(payload.business.legalName)
  if (legalName) businessBody.legalName = legalName
  const bizPhone = cleanOptional(payload.business.phone)
  if (bizPhone) businessBody.phone = bizPhone
  const bizAddress = cleanOptional(payload.business.address)
  if (bizAddress) businessBody.address = bizAddress
  const bizCity = cleanOptional(payload.business.city)
  if (bizCity) businessBody.city = bizCity
  const bizCountry = cleanOptional(payload.business.country)
  if (bizCountry) businessBody.country = bizCountry

  const branchBody: Record<string, string> = {
    name: payload.branch.name.trim(),
  }
  const branchCode = cleanOptional(payload.branch.code)?.toUpperCase()
  if (branchCode) branchBody.code = branchCode
  const branchAddress = cleanOptional(payload.branch.address)
  if (branchAddress) branchBody.address = branchAddress
  const branchCity = cleanOptional(payload.branch.city)
  if (branchCity) branchBody.city = branchCity
  const timezone = cleanOptional(payload.branch.timezone)
  if (timezone) branchBody.timezone = timezone

  const ownerBody: Record<string, string> = {
    fullName: payload.owner.fullName.trim(),
    email: payload.owner.email.trim().toLowerCase(),
    password: payload.owner.password,
  }
  const ownerPhone = cleanOptional(payload.owner.phone)
  if (ownerPhone) ownerBody.phone = ownerPhone

  const body: Record<string, unknown> = {
    business: businessBody,
    branch: branchBody,
    owner: ownerBody,
  }

  const planCode = cleanOptional(payload.planCode)
  if (planCode) body.planCode = planCode
  if (typeof payload.trialDays === 'number' && Number.isFinite(payload.trialDays)) {
    body.trialDays = Math.trunc(payload.trialDays)
  }

  const response = await apiRequest<ApiSuccessEnvelope<OnboardBusinessResponse>>(
    '/superadmin/businesses',
    {
      method: 'POST',
      token,
      idempotencyKey,
      body,
    },
  )

  return unwrapEnvelope(response)
}

// 2. GET /superadmin/businesses
export async function listSuperAdminBusinesses(
  token: string,
  params: {
    status?: PlatformBusinessStatus
    subscriptionStatus?: SubscriptionStatus
    planId?: string
    country?: string
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{
  businesses: LivePlatformBusinessListItem[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.subscriptionStatus) query.set('subscriptionStatus', params.subscriptionStatus)
  if (params.planId?.trim()) query.set('planId', params.planId.trim())
  if (params.country?.trim()) query.set('country', params.country.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformBusinessListItem>>(
    `/superadmin/businesses${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    businesses: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

// 3. GET /superadmin/businesses/{businessId}
export async function getSuperAdminBusiness(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LivePlatformBusinessDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// 4. PATCH /superadmin/businesses/{businessId}
export async function updateSuperAdminBusiness(
  token: string,
  businessId: string,
  version: number,
  payload: UpdatePlatformBusinessPayload,
): Promise<LivePlatformBusinessDetail> {
  const body: Record<string, string | null> = {
    reason: payload.reason.trim(),
  }
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.legalName !== undefined) body.legalName = payload.legalName?.trim() || null
  if (payload.email !== undefined) body.email = payload.email?.trim() || null
  if (payload.phone !== undefined) body.phone = payload.phone?.trim() || null
  if (payload.address !== undefined) body.address = payload.address?.trim() || null
  if (payload.city !== undefined) body.city = payload.city?.trim() || null
  if (payload.country !== undefined) body.country = payload.country?.trim() || null
  if (payload.registrationNumber !== undefined) {
    body.registrationNumber = payload.registrationNumber?.trim() || null
  }
  if (payload.taxId !== undefined) body.taxId = payload.taxId?.trim() || null

  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}`,
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

// 5. POST /superadmin/businesses/{businessId}/extend-trial
export async function extendBusinessTrial(
  token: string,
  businessId: string,
  days: number,
  reason: string,
): Promise<LivePlatformBusinessDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/extend-trial`,
    {
      method: 'POST',
      token,
      body: { days: Math.trunc(days), reason: reason.trim() },
    },
  )
  return unwrapEnvelope(res)
}

// 6. POST /superadmin/businesses/{businessId}/suspend
export async function suspendBusiness(
  token: string,
  businessId: string,
  reason: string,
): Promise<LivePlatformBusinessDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/suspend`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// 7. POST /superadmin/businesses/{businessId}/close
export async function closeBusiness(
  token: string,
  businessId: string,
  confirmName: string,
  reason: string,
): Promise<LivePlatformBusinessDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/close`,
    {
      method: 'POST',
      token,
      body: { confirmName: confirmName.trim(), reason: reason.trim() },
    },
  )
  return unwrapEnvelope(res)
}

// 8. POST /superadmin/businesses/{businessId}/reactivate
export async function reactivateBusiness(
  token: string,
  businessId: string,
  reason: string,
): Promise<LivePlatformBusinessDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformBusinessDetail>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/reactivate`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// 9. GET /superadmin/businesses/{businessId}/feature-flags
export async function getBusinessFeatureFlags(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LiveFeatureFlagsData> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveFeatureFlagsData>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/feature-flags`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// 10. PATCH /superadmin/businesses/{businessId}/feature-flags
export async function updateBusinessFeatureFlags(
  token: string,
  businessId: string,
  version: number,
  flags: Partial<Record<PlatformFeatureFlagKey, boolean>>,
  reason: string,
): Promise<LiveFeatureFlagsData> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveFeatureFlagsData>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/feature-flags`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body: { flags, reason: reason.trim() },
    },
  )
  return unwrapEnvelope(res)
}
