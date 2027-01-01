import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LivePaymentMethod = 'cash' | 'mobile_money' | 'card'
export type LiveRefundDisposition = 'sellable' | 'damaged'
export type LiveRefundReasonCode =
  | 'customer_return'
  | 'damaged_item'
  | 'wrong_item'
  | 'pricing_error'
  | 'other'

export const LIVE_REFUND_REASON_CODES: Array<{
  value: LiveRefundReasonCode
  label: string
}> = [
  { value: 'customer_return', label: 'Customer Return' },
  { value: 'damaged_item', label: 'Damaged Item' },
  { value: 'wrong_item', label: 'Wrong Item' },
  { value: 'pricing_error', label: 'Pricing Error' },
  { value: 'other', label: 'Other' },
]

export interface SalesActor {
  userId: string
  name: string
}

export interface LiveBasketLine {
  productId: string
  name: string | null
  sku: string | null
  unitName: string | null
  quantity: number
  unitPriceMinor: number
  taxable: boolean
  grossMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  inStock: boolean
  problem: string | null
}

export interface LiveBasketApproval {
  id: string
  kind: string
  status: string
  expiresAt: string | null
}

export interface LiveBasket {
  id: string
  status: string
  branchId: string
  till: { id: string; name: string }
  currency: string
  currencyExponent: number
  lines: LiveBasketLine[]
  subtotalMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  tax: {
    label: string
    rateBasisPoints: number
    includedInPrice: boolean
  }
  discountApprovalRequired: boolean
  voidApprovalRequired: boolean
  approvals: LiveBasketApproval[]
  quote: {
    id: string
    expiresAt: string
  } | null
  closedAt: string | null
  voidReason: string | null
  createdAt: string
  version: number
  customer?: { id: string; name: string; phone: string | null } | null
  requiredApprovals?: string[]
  stockRevisions?: Array<{ productId: string; revision: number }>
}

export interface LiveSaleLine {
  id: string
  productId: string
  productName: string
  sku: string | null
  barcode: string | null
  categoryId: string | null
  categoryName: string | null
  unitName: string
  quantity: number
  unitPriceMinor: number
  taxable: boolean
  grossMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  refundedQuantity: number
}

export interface LiveSaleRefundBrief {
  id: string
  number: string
  amountMinor: number
  disposition: LiveRefundDisposition
  reasonCode: LiveRefundReasonCode
  postedAt: string
}

export interface LiveSale {
  id: string
  receiptNumber: string
  branch: { id: string; name: string }
  till: { id: string; name: string }
  shiftId: string
  cashier: SalesActor
  completedAt: string
  businessDate: string
  timezone: string
  currency: string
  currencyExponent: number
  subtotalMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  tax: {
    label: string
    rateBasisPoints: number
    includedInPrice: boolean
  }
  payment: {
    method: LivePaymentMethod
    reference: string | null
    amountTenderedMinor: number
    changeMinor: number
  }
  refundedMinor: number
  refundStatus: string
  syncStatus: string
  reprintCount: number
  version: number
  discountApprovalId?: string | null
  lines?: LiveSaleLine[]
  refunds?: LiveSaleRefundBrief[]
}

export interface LiveSaleReceipt {
  business: {
    name: string
    phone: string | null
    email: string | null
    address: string | null
    taxId: string | null
  }
  branch: {
    name: string
    code: string
    address: string | null
    city: string | null
    timezone: string
  }
  settings: {
    heading: string | null
    tagline: string | null
    footer: string | null
    taxLabel: string
    taxRateBasisPoints: number
    taxIncludedInPrice: boolean
    showBranchAddress: boolean
    showCashierName: boolean
    showBarcode: boolean
    autoPrintOnComplete: boolean
    settingsVersion: number
  }
  sale: LiveSale
  refunds: LiveSaleRefundBrief[]
  copyNumber: number
}

export interface LiveRefundEligibilityLine {
  saleLineId: string
  productId: string
  productName: string
  soldQuantity: number
  refundedQuantity: number
  refundableQuantity: number
  refundableMinor: number
}

export interface LiveRefundEligibility {
  saleId: string
  receiptNumber: string
  saleVersion: number
  currency: string
  eligible: boolean
  refundableMinor: number
  method: LivePaymentMethod
  openShiftRequired: boolean
  approvalRequired: boolean
  syncStatus: string
  lines: LiveRefundEligibilityLine[]
}

export interface LiveRefundQuote {
  refundQuoteId: string
  saleId: string
  saleVersion: number
  expiresAt: string
  currency: string
  method: LivePaymentMethod
  disposition: LiveRefundDisposition
  amountMinor: number
  taxMinor: number
  lines: Array<{
    saleLineId: string
    productId: string
    productName: string
    quantity: number
    amountMinor: number
    taxMinor: number
  }>
  openShiftRequired: boolean
  approvalRequired: boolean
}

export interface LiveRefund {
  id: string
  number: string
  branch: { id: string; name: string }
  saleId: string
  receiptNumber: string
  soldBy: SalesActor
  refundedBy: SalesActor
  payingShiftId: string | null
  method: LivePaymentMethod
  reasonCode: LiveRefundReasonCode
  note: string
  disposition: LiveRefundDisposition
  amountMinor: number
  taxMinor: number
  currency: string
  businessDate: string
  approvalRequestId: string | null
  postedAt: string
  lines?: Array<{
    id: string
    saleLineId: string
    productId: string
    productName: string
    sku: string | null
    unitName: string
    quantity: number
    amountMinor: number
    taxMinor: number
  }>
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

export function generateSalesIdempotencyKey(prefix = 'sale'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// ── CHECKOUT BASKETS (6) ────────────────────────────────────────────────────

export async function getCurrentBasket(
  token: string,
  businessId: string,
  branchId: string,
  tillId: string,
  signal?: AbortSignal,
): Promise<LiveBasket | null> {
  const qs = new URLSearchParams({ branchId, tillId }).toString()
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket | null>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets/current?${qs}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function startBasket(
  token: string,
  businessId: string,
  branchId: string,
  tillId: string,
): Promise<LiveBasket> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets`,
    { method: 'POST', token, body: { branchId, tillId } },
  )
  return unwrapEnvelope(res)
}

export async function getBasket(
  token: string,
  businessId: string,
  basketId: string,
  signal?: AbortSignal,
): Promise<LiveBasket> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets/${encodeURIComponent(basketId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateBasket(
  token: string,
  businessId: string,
  basketId: string,
  version: number,
  payload: {
    lines: Array<{ productId: string; quantity: number }>
    discountMinor?: number
    /** Attach (id) or detach (null) the buying customer; omit to leave unchanged. */
    customerId?: string | null
  },
): Promise<LiveBasket> {
  const body: Record<string, unknown> = {
    lines: payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
    })),
  }
  if (typeof payload.discountMinor === 'number') {
    body.discountMinor = Math.max(0, Math.trunc(payload.discountMinor))
  }
  if (payload.customerId !== undefined) body.customerId = payload.customerId
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets/${encodeURIComponent(basketId)}`,
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

export async function quoteBasket(
  token: string,
  businessId: string,
  basketId: string,
): Promise<LiveBasket> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets/${encodeURIComponent(basketId)}/quote`,
    { method: 'POST', token, body: {} },
  )
  return unwrapEnvelope(res)
}

export async function voidBasket(
  token: string,
  businessId: string,
  basketId: string,
  payload: { reason?: string | null; approvalRequestId?: string | null } = {},
): Promise<LiveBasket> {
  const body: Record<string, unknown> = {}
  if (payload.reason?.trim()) body.reason = payload.reason.trim()
  if (payload.approvalRequestId?.trim()) body.approvalRequestId = payload.approvalRequestId.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LiveBasket>>(
    `/businesses/${encodeURIComponent(businessId)}/checkout-baskets/${encodeURIComponent(basketId)}/void`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

// ── SALES (5) ───────────────────────────────────────────────────────────────

export async function listSales(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    tillId?: string
    shiftId?: string
    cashierUserId?: string
    productId?: string
    customerId?: string
    paymentMethod?: LivePaymentMethod
    refundStatus?: string
    search?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ sales: LiveSale[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.tillId?.trim()) query.set('tillId', params.tillId.trim())
  if (params.shiftId?.trim()) query.set('shiftId', params.shiftId.trim())
  if (params.cashierUserId?.trim()) query.set('cashierUserId', params.cashierUserId.trim())
  if (params.productId?.trim()) query.set('productId', params.productId.trim())
  if (params.customerId?.trim()) query.set('customerId', params.customerId.trim())
  if (params.paymentMethod) query.set('paymentMethod', params.paymentMethod)
  if (params.refundStatus?.trim()) query.set('refundStatus', params.refundStatus.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveSale>>(
    `/businesses/${encodeURIComponent(businessId)}/sales${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    sales: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function completeSale(
  token: string,
  businessId: string,
  payload: {
    basketId: string
    basketVersion: number
    quoteId: string
    branchId: string
    tillId: string
    shiftId: string
    approvalRequestId?: string | null
    payment: {
      method: LivePaymentMethod
      amountTenderedMinor: number
      reference?: string | null
    }
  },
  idempotencyKey: string,
): Promise<LiveSale> {
  const body: Record<string, unknown> = {
    basketId: payload.basketId,
    basketVersion: Math.trunc(payload.basketVersion),
    quoteId: payload.quoteId,
    branchId: payload.branchId,
    tillId: payload.tillId,
    shiftId: payload.shiftId,
    payment: {
      method: payload.payment.method,
      amountTenderedMinor: Math.trunc(payload.payment.amountTenderedMinor),
      ...(payload.payment.reference?.trim()
        ? { reference: payload.payment.reference.trim() }
        : {}),
    },
  }
  if (payload.approvalRequestId?.trim()) {
    body.approvalRequestId = payload.approvalRequestId.trim()
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveSale>>(
    `/businesses/${encodeURIComponent(businessId)}/sales`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export async function getSale(
  token: string,
  businessId: string,
  saleId: string,
  signal?: AbortSignal,
): Promise<LiveSale> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveSale>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function getSaleReceipt(
  token: string,
  businessId: string,
  saleId: string,
  signal?: AbortSignal,
): Promise<LiveSaleReceipt> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveSaleReceipt>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}/receipt`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function reprintSaleReceipt(
  token: string,
  businessId: string,
  saleId: string,
  payload: { reason?: string | null; destination?: string | null },
  idempotencyKey: string,
): Promise<LiveSaleReceipt> {
  const body: Record<string, unknown> = {}
  if (payload.reason?.trim()) body.reason = payload.reason.trim()
  if (payload.destination?.trim()) body.destination = payload.destination.trim()
  const res = await apiRequest<ApiSuccessEnvelope<LiveSaleReceipt>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}/reprints`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

// ── REFUNDS (5) ─────────────────────────────────────────────────────────────

export async function getRefundEligibility(
  token: string,
  businessId: string,
  saleId: string,
  signal?: AbortSignal,
): Promise<LiveRefundEligibility> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveRefundEligibility>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}/refund-eligibility`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function quoteRefund(
  token: string,
  businessId: string,
  saleId: string,
  payload: {
    lines: Array<{ saleLineId: string; quantity: number }>
    disposition: LiveRefundDisposition
  },
): Promise<LiveRefundQuote> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveRefundQuote>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}/refund-quote`,
    {
      method: 'POST',
      token,
      body: {
        lines: payload.lines.map((l) => ({
          saleLineId: l.saleLineId,
          quantity: Math.trunc(l.quantity),
        })),
        disposition: payload.disposition,
      },
    },
  )
  return unwrapEnvelope(res)
}

export async function createRefund(
  token: string,
  businessId: string,
  saleId: string,
  payload: {
    lines: Array<{ saleLineId: string; quantity: number }>
    disposition: LiveRefundDisposition
    reasonCode: LiveRefundReasonCode
    note: string
    refundQuoteId: string
    payingShiftId?: string | null
    approvalRequestId?: string | null
  },
  idempotencyKey: string,
): Promise<LiveRefund> {
  const body: Record<string, unknown> = {
    lines: payload.lines.map((l) => ({
      saleLineId: l.saleLineId,
      quantity: Math.trunc(l.quantity),
    })),
    disposition: payload.disposition,
    reasonCode: payload.reasonCode,
    note: payload.note.trim(),
    refundQuoteId: payload.refundQuoteId,
  }
  if (payload.payingShiftId?.trim()) body.payingShiftId = payload.payingShiftId.trim()
  if (payload.approvalRequestId?.trim()) {
    body.approvalRequestId = payload.approvalRequestId.trim()
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveRefund>>(
    `/businesses/${encodeURIComponent(businessId)}/sales/${encodeURIComponent(saleId)}/refunds`,
    { method: 'POST', token, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

export async function listRefunds(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    saleId?: string
    refundedByUserId?: string
    payingShiftId?: string
    disposition?: LiveRefundDisposition
    method?: LivePaymentMethod
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ refunds: LiveRefund[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.saleId?.trim()) query.set('saleId', params.saleId.trim())
  if (params.refundedByUserId?.trim()) query.set('refundedByUserId', params.refundedByUserId.trim())
  if (params.payingShiftId?.trim()) query.set('payingShiftId', params.payingShiftId.trim())
  if (params.disposition) query.set('disposition', params.disposition)
  if (params.method) query.set('method', params.method)
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveRefund>>(
    `/businesses/${encodeURIComponent(businessId)}/refunds${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    refunds: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getRefund(
  token: string,
  businessId: string,
  refundId: string,
  signal?: AbortSignal,
): Promise<LiveRefund> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveRefund>>(
    `/businesses/${encodeURIComponent(businessId)}/refunds/${encodeURIComponent(refundId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}
