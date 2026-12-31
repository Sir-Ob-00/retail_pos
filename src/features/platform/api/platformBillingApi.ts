import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type BillingCycle = 'monthly' | 'annual'
export type PlanStatus = 'draft' | 'published' | 'retired'
export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'suspended'
  | 'cancelled'
export type InvoiceStatus = 'pending' | 'past_due' | 'paid' | 'void'
export type SubscriptionPaymentMethod =
  | 'mobile_money'
  | 'card'
  | 'bank_transfer'
  | 'cash'

export interface LivePlanPriceBreakdown {
  monthlyEquivalentMinor: number
  billedMinor: number
  annualSavingsMinor?: number
}

export interface LivePlatformPlan {
  id: string
  code: string
  name: string
  description: string | null
  status: PlanStatus
  isTrial: boolean
  trialDays: number | null
  currency: string
  monthlyPriceMinor: number
  prices?: {
    monthly: LivePlanPriceBreakdown
    annual: LivePlanPriceBreakdown
  } | null
  features: string[]
  limits: {
    branches: number
    staff: number
    tills: number
  }
  subscriptionCount?: number
  version: number
}

export interface LivePlatformSubscription {
  id: string
  business?: {
    id: string
    name: string
    status?: string
  }
  plan: {
    id: string
    code: string
    name: string
    monthlyPriceMinor?: number
    limits?: { branches: number; staff: number; tills: number }
  }
  status: SubscriptionStatus
  billingCycle: BillingCycle | null
  startedAt: string
  trialEndsAt: string | null
  currentPeriodEndsAt: string | null
  nextBillingAt: string | null
  graceEndsAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  heldByPlatform: boolean
  access: {
    readOnly: boolean
    canGrow: boolean
    canSell: boolean
  }
  outstandingMinor: number
  overdueInvoices: number
  scheduledChange: Record<string, unknown> | null
  version: number
}

export interface LiveInvoicePayment {
  id: string
  amountMinor: number
  currency: string
  method: SubscriptionPaymentMethod
  externalReference: string
  receivedAt: string
}

export interface LivePlatformInvoice {
  id: string
  number: string
  kind: string
  status: InvoiceStatus
  business: {
    id: string
    name: string
    status?: string
  }
  plan: {
    id: string
    code: string
    name: string
  } | null
  billingCycle: BillingCycle | null
  periodStart: string | null
  periodEnd: string | null
  description: string
  lines: Array<{
    description: string
    quantity: number
    amountMinor: number
  }>
  amountMinor: number
  paidMinor: number
  outstandingMinor: number
  currency: string
  dueAt: string
  paidAt: string | null
  paymentMethod: SubscriptionPaymentMethod | null
  paymentReference: string | null
  notes: string | null
  voidedAt: string | null
  voidReason: string | null
  lastRemindedAt: string | null
  payments?: LiveInvoicePayment[]
  version: number
  createdAt: string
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

export function generateBillingIdempotencyKey(prefix = 'bill'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// ── PUBLIC SUBSCRIPTION PLANS (1) ───────────────────────────────────────────

export async function listPublicSubscriptionPlans(
  signal?: AbortSignal,
): Promise<LivePlatformPlan[]> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan[]>>('/subscription-plans', {
    method: 'GET',
    signal,
  })
  const data = unwrapEnvelope(res)
  return Array.isArray(data) ? data : []
}

// ── SUPER ADMIN: PLANS (6) ──────────────────────────────────────────────────

export async function listSuperAdminPlans(
  token: string,
  params: {
    status?: PlanStatus
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ plans: LivePlatformPlan[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformPlan>>(
    `/superadmin/plans${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    plans: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createSuperAdminPlan(
  token: string,
  payload: {
    code: string
    name: string
    description?: string | null
    monthlyPriceMinor: number
    maxBranches: number
    maxStaff: number
    maxTills: number
    features: string[]
    reason: string
  },
): Promise<LivePlatformPlan> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan>>('/superadmin/plans', {
    method: 'POST',
    token,
    body: {
      code: payload.code.trim().toLowerCase(),
      name: payload.name.trim(),
      description: payload.description?.trim() || null,
      monthlyPriceMinor: Math.trunc(payload.monthlyPriceMinor),
      maxBranches: Math.trunc(payload.maxBranches),
      maxStaff: Math.trunc(payload.maxStaff),
      maxTills: Math.trunc(payload.maxTills),
      features: payload.features.map((f) => f.trim()).filter(Boolean),
      reason: payload.reason.trim(),
    },
  })
  return unwrapEnvelope(res)
}

export async function getSuperAdminPlan(
  token: string,
  planId: string,
  signal?: AbortSignal,
): Promise<LivePlatformPlan> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan>>(
    `/superadmin/plans/${encodeURIComponent(planId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateSuperAdminPlan(
  token: string,
  planId: string,
  version: number,
  payload: {
    name?: string
    description?: string | null
    monthlyPriceMinor?: number
    maxBranches?: number
    maxStaff?: number
    maxTills?: number
    features?: string[]
    trialDays?: number
    reason: string
  },
): Promise<LivePlatformPlan> {
  const body: Record<string, unknown> = { reason: payload.reason.trim() }
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.description !== undefined) body.description = payload.description?.trim() || null
  if (payload.monthlyPriceMinor !== undefined) {
    body.monthlyPriceMinor = Math.trunc(payload.monthlyPriceMinor)
  }
  if (payload.maxBranches !== undefined) body.maxBranches = Math.trunc(payload.maxBranches)
  if (payload.maxStaff !== undefined) body.maxStaff = Math.trunc(payload.maxStaff)
  if (payload.maxTills !== undefined) body.maxTills = Math.trunc(payload.maxTills)
  if (payload.features !== undefined) {
    body.features = payload.features.map((f) => f.trim()).filter(Boolean)
  }
  if (payload.trialDays !== undefined) body.trialDays = Math.trunc(payload.trialDays)

  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan>>(
    `/superadmin/plans/${encodeURIComponent(planId)}`,
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

export async function publishSuperAdminPlan(
  token: string,
  planId: string,
  reason: string,
): Promise<LivePlatformPlan> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan>>(
    `/superadmin/plans/${encodeURIComponent(planId)}/publish`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function archiveSuperAdminPlan(
  token: string,
  planId: string,
  reason: string,
): Promise<LivePlatformPlan> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformPlan>>(
    `/superadmin/plans/${encodeURIComponent(planId)}/archive`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// ── SUPER ADMIN: SUBSCRIPTIONS (4) ──────────────────────────────────────────

export async function listSuperAdminSubscriptions(
  token: string,
  params: {
    planId?: string
    status?: SubscriptionStatus
    billingCycle?: BillingCycle
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{
  subscriptions: LivePlatformSubscription[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const query = new URLSearchParams()
  if (params.planId?.trim()) query.set('planId', params.planId.trim())
  if (params.status) query.set('status', params.status)
  if (params.billingCycle) query.set('billingCycle', params.billingCycle)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformSubscription>>(
    `/superadmin/subscriptions${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    subscriptions: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function transitionBusinessSubscription(
  token: string,
  businessId: string,
  payload: {
    state: Exclude<SubscriptionStatus, 'trialing'>
    graceEndsAt?: string | null
    reason: string
  },
): Promise<LivePlatformSubscription> {
  const body: Record<string, unknown> = {
    state: payload.state,
    reason: payload.reason.trim(),
  }
  if (payload.graceEndsAt?.trim()) body.graceEndsAt = payload.graceEndsAt.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformSubscription>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/subscription-transitions`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

export async function changeBusinessPlan(
  token: string,
  businessId: string,
  payload: {
    planId: string
    billingCycle: BillingCycle
    invoice?: boolean
    reason: string
  },
  idempotencyKey: string,
): Promise<LivePlatformSubscription> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformSubscription>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/plan-changes`,
    {
      method: 'POST',
      token,
      idempotencyKey,
      body: {
        planId: payload.planId,
        billingCycle: payload.billingCycle,
        invoice: payload.invoice ?? true,
        reason: payload.reason.trim(),
      },
    },
  )
  return unwrapEnvelope(res)
}

export async function recordBusinessSubscriptionPayment(
  token: string,
  businessId: string,
  payload: {
    invoiceId: string
    amountMinor: number
    currency: string
    method: SubscriptionPaymentMethod
    externalReference: string
    receivedAt?: string | null
  },
  idempotencyKey: string,
): Promise<LivePlatformInvoice> {
  const body: Record<string, unknown> = {
    invoiceId: payload.invoiceId,
    amountMinor: Math.trunc(payload.amountMinor),
    currency: payload.currency,
    method: payload.method,
    externalReference: payload.externalReference.trim(),
  }
  if (payload.receivedAt?.trim()) body.receivedAt = payload.receivedAt.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/subscription-payments`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export interface EntitlementLimits {
  branches?: number | null
  staff?: number | null
  tills?: number | null
}

export interface BusinessEntitlementsResult {
  plan?: { id: string; code: string; name: string }
  status?: string
  limits?: { branches: number; staff: number; tills: number }
  customLimits?: EntitlementLimits
  usage?: { branches: number; staff: number; tills: number }
  capacityPercent?: { branches: number; staff: number; tills: number }
  access?: { readOnly: boolean; canGrow: boolean; canSell: boolean }
}

// POST /superadmin/businesses/{businessId}/entitlement-changes
// A null limit clears the custom value and falls back to the plan limit.
export async function changeBusinessEntitlements(
  token: string,
  businessId: string,
  payload: { limits: EntitlementLimits; reason: string },
): Promise<BusinessEntitlementsResult> {
  const res = await apiRequest<ApiSuccessEnvelope<BusinessEntitlementsResult>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/entitlement-changes`,
    { method: 'POST', token, body: { limits: payload.limits, reason: payload.reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// ── SUPER ADMIN: INVOICES (7) ───────────────────────────────────────────────

export async function listSuperAdminInvoices(
  token: string,
  params: {
    status?: InvoiceStatus
    search?: string
    businessId?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ invoices: LivePlatformInvoice[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.businessId?.trim()) query.set('businessId', params.businessId.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformInvoice>>(
    `/superadmin/invoices${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    invoices: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function listBusinessInvoices(
  token: string,
  businessId: string,
  params: {
    status?: InvoiceStatus
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ invoices: LivePlatformInvoice[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformInvoice>>(
    `/superadmin/businesses/${encodeURIComponent(businessId)}/invoices${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    invoices: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function issueSuperAdminInvoice(
  token: string,
  payload: {
    businessId: string
    planId?: string | null
    billingCycle?: BillingCycle | null
    description: string
    amountMinor: number
    dueAt: string
    notes?: string | null
  },
  idempotencyKey: string,
): Promise<LivePlatformInvoice> {
  const body: Record<string, unknown> = {
    businessId: payload.businessId.trim(),
    description: payload.description.trim(),
    amountMinor: Math.trunc(payload.amountMinor),
    dueAt: payload.dueAt,
  }
  if (payload.planId?.trim()) body.planId = payload.planId.trim()
  if (payload.billingCycle) body.billingCycle = payload.billingCycle
  if (payload.notes?.trim()) body.notes = payload.notes.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>('/superadmin/invoices', {
    method: 'POST',
    token,
    idempotencyKey,
    body,
  })
  return unwrapEnvelope(res)
}

export async function getSuperAdminInvoice(
  token: string,
  invoiceId: string,
  signal?: AbortSignal,
): Promise<LivePlatformInvoice> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>(
    `/superadmin/invoices/${encodeURIComponent(invoiceId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function markSuperAdminInvoicePaid(
  token: string,
  invoiceId: string,
  payload: {
    method: SubscriptionPaymentMethod
    externalReference: string
    receivedAt?: string | null
  },
  idempotencyKey: string,
): Promise<LivePlatformInvoice> {
  const body: Record<string, unknown> = {
    method: payload.method,
    externalReference: payload.externalReference.trim(),
  }
  if (payload.receivedAt?.trim()) body.receivedAt = payload.receivedAt.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>(
    `/superadmin/invoices/${encodeURIComponent(invoiceId)}/mark-paid`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export async function voidSuperAdminInvoice(
  token: string,
  invoiceId: string,
  reason: string,
): Promise<LivePlatformInvoice> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>(
    `/superadmin/invoices/${encodeURIComponent(invoiceId)}/void`,
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function remindSuperAdminInvoice(
  token: string,
  invoiceId: string,
): Promise<Record<string, unknown>> {
  const res = await apiRequest<ApiSuccessEnvelope<Record<string, unknown>>>(
    `/superadmin/invoices/${encodeURIComponent(invoiceId)}/remind`,
    { method: 'POST', token, body: {} },
  )
  return unwrapEnvelope(res)
}
