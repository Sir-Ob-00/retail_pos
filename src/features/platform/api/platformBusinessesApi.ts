import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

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
