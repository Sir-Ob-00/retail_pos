import {
  ApiError,
  apiRequest,
  getApiBaseUrl,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'
import type {
  BillingCycle,
  InvoiceStatus,
  LivePlatformInvoice,
  LivePlatformPlan,
  SubscriptionStatus,
} from '../../platform/api/platformBillingApi'

export type BusinessChangePaymentMethod = 'mobile_money' | 'card' | 'bank_transfer'

export interface LiveBusinessSubscription {
  id: string
  plan: LivePlatformPlan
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

export interface LiveBusinessEntitlements {
  plan: {
    id: string
    code: string
    name: string
  }
  status: SubscriptionStatus
  limits: {
    branches: number
    staff: number
    tills: number
  }
  usage: {
    branches: number
    staff: number
    tills: number
  }
  capacityPercent: {
    branches: number
    staff: number
    tills: number
  }
  access: {
    readOnly: boolean
    canGrow: boolean
    canSell: boolean
  }
}

export interface LivePlanChangeBlocker {
  limit: 'branches' | 'staff' | 'tills' | string
  max: number
  used: number
}

export interface LivePlanChangeQuote {
  plan: LivePlatformPlan
  billingCycle: BillingCycle
  currency: string
  monthlyEquivalentMinor: number
  billedMinor: number
  annualSavingsMinor: number
  startsAt: string
  nextRenewalAt: string
  blockers: LivePlanChangeBlocker[]
  unchanged: boolean
  heldByPlatform: boolean
  canChange: boolean
}

export interface BusinessInvoicesPage {
  invoices: LivePlatformInvoice[]
  nextCursor: string | null
  hasMore: boolean
}

interface CursorListEnvelope<T> {
  data: T[]
  meta?: {
    requestId?: string
    nextCursor?: string | null
    hasMore?: boolean
  }
}

export function createBillingIdempotencyKey(prefix = 'sub'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${rand}`.slice(0, 120)
}

export function formatMinorMoney(amountMinor: number, currency = 'GHS'): string {
  const safe = Number.isFinite(amountMinor) ? amountMinor : 0
  return `${currency} ${(safe / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * 1. GET /businesses/{businessId}/subscription
 */
export async function getBusinessSubscription(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LiveBusinessSubscription> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSubscription>>(
    `/businesses/${encodeURIComponent(businessId)}/subscription`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 2. GET /businesses/{businessId}/entitlements
 */
export async function getBusinessEntitlements(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LiveBusinessEntitlements> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessEntitlements>>(
    `/businesses/${encodeURIComponent(businessId)}/entitlements`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 3. POST /businesses/{businessId}/subscription/change-quote
 */
export async function quoteBusinessPlanChange(
  token: string,
  businessId: string,
  payload: {
    planId: string
    billingCycle: BillingCycle
  },
  signal?: AbortSignal,
): Promise<LivePlanChangeQuote> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlanChangeQuote>>(
    `/businesses/${encodeURIComponent(businessId)}/subscription/change-quote`,
    {
      method: 'POST',
      token,
      signal,
      body: {
        planId: payload.planId,
        billingCycle: payload.billingCycle,
      },
    },
  )
  return unwrapEnvelope(res)
}

/**
 * 4. POST /businesses/{businessId}/subscription/change
 */
export async function changeBusinessSubscriptionPlan(
  token: string,
  businessId: string,
  payload: {
    planId: string
    billingCycle: BillingCycle
    paymentMethod: BusinessChangePaymentMethod
    paymentReference?: string | null
  },
  idempotencyKey = createBillingIdempotencyKey('plan_change'),
): Promise<LiveBusinessSubscription> {
  const body: Record<string, unknown> = {
    planId: payload.planId,
    billingCycle: payload.billingCycle,
    paymentMethod: payload.paymentMethod,
  }
  if (payload.paymentReference?.trim()) {
    body.paymentReference = payload.paymentReference.trim()
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSubscription>>(
    `/businesses/${encodeURIComponent(businessId)}/subscription/change`,
    {
      method: 'POST',
      token,
      idempotencyKey,
      body,
    },
  )
  return unwrapEnvelope(res)
}

/**
 * 5. POST /businesses/{businessId}/subscription/cancel
 */
export async function cancelBusinessSubscription(
  token: string,
  businessId: string,
  payload: {
    reason: string
    currentPassword: string
  },
): Promise<LiveBusinessSubscription> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSubscription>>(
    `/businesses/${encodeURIComponent(businessId)}/subscription/cancel`,
    {
      method: 'POST',
      token,
      body: {
        reason: payload.reason.trim(),
        currentPassword: payload.currentPassword,
      },
    },
  )
  return unwrapEnvelope(res)
}

/**
 * 6. POST /businesses/{businessId}/subscription/resume
 */
export async function resumeBusinessSubscription(
  token: string,
  businessId: string,
): Promise<LiveBusinessSubscription> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBusinessSubscription>>(
    `/businesses/${encodeURIComponent(businessId)}/subscription/resume`,
    {
      method: 'POST',
      token,
      body: {},
    },
  )
  return unwrapEnvelope(res)
}

/**
 * 7. GET /businesses/{businessId}/invoices
 */
export async function listBusinessInvoices(
  token: string,
  businessId: string,
  params: {
    status?: InvoiceStatus | ''
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<BusinessInvoicesPage> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (params.limit) query.set('limit', String(params.limit))
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LivePlatformInvoice>>(
    `/businesses/${encodeURIComponent(businessId)}/invoices${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    invoices: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

/**
 * 8. GET /businesses/{businessId}/invoices/{invoiceId}
 */
export async function getBusinessInvoice(
  token: string,
  businessId: string,
  invoiceId: string,
  signal?: AbortSignal,
): Promise<LivePlatformInvoice> {
  const res = await apiRequest<ApiSuccessEnvelope<LivePlatformInvoice>>(
    `/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 9. GET /businesses/{businessId}/invoices/{invoiceId}/download?format=pdf|html
 */
export async function downloadBusinessInvoice(
  token: string,
  businessId: string,
  invoiceId: string,
  format: 'pdf' | 'html' = 'pdf',
  fallbackFileName?: string,
): Promise<void> {
  const url = `${getApiBaseUrl()}/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}/download?format=${format}`
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: format === 'html' ? 'text/html' : 'application/pdf',
    },
  })

  if (!response.ok) {
    let message = `Could not download invoice (${response.status}).`
    let code = 'DOWNLOAD_FAILED'
    try {
      const json = (await response.json()) as {
        error?: { code?: string; message?: string }
      }
      if (json?.error?.message) message = json.error.message
      if (json?.error?.code) code = json.error.code
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(message, response.status, code)
  }

  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') || ''
  const nameMatch = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i)
  const fileName =
    (nameMatch?.[1] ? decodeURIComponent(nameMatch[1].replace(/"/g, '')) : null) ||
    `${fallbackFileName || invoiceId}.${format}`

  const objectUrl = URL.createObjectURL(blob)
  if (format === 'html') {
    window.open(objectUrl, '_blank', 'noopener,noreferrer')
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000)
    return
  }

  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2_000)
}
