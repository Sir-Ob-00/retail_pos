import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LiveStockState = 'untracked' | 'uninitialized' | 'negative' | 'low' | 'ok'
export type LiveStockStateFilter = 'uninitialized' | 'negative' | 'low' | 'ok'
export type LiveMovementType =
  | 'receipt'
  | 'opening'
  | 'count'
  | 'adjustment'
  | 'transfer_out'
  | 'transfer_in'
  | 'sale'
  | 'refund'
export type LiveReceiptStatus = 'draft' | 'posted' | 'cancelled'

export const LIVE_MOVEMENT_TYPES: LiveMovementType[] = [
  'receipt',
  'opening',
  'count',
  'adjustment',
  'transfer_out',
  'transfer_in',
  'sale',
  'refund',
]

export interface LiveStockBalance {
  id: string
  branch: { id: string; name: string }
  product: {
    id: string
    name: string
    sku: string | null
    status: string
    trackStock: boolean
    category: { id: string; name: string } | null
    unitName: string
  }
  onHand: number
  reorderThreshold: number
  initialized: boolean
  revision: number
  stockState: LiveStockState
  updatedAt: string
}

export interface LiveStockMovement {
  id: string
  type: LiveMovementType
  quantity: number
  balanceAfter: number
  revision: number
  branch: { id: string; name: string }
  product: { id: string; name: string; sku: string | null }
  source: {
    type: string
    id: string
    lineId: string | null
  }
  reference: string | null
  unitCostMinor: number | null
  actor: { userId: string; name: string } | null
  occurredAt: string
  postedAt: string
}

export interface LiveStockBalanceDetail extends LiveStockBalance {
  recentMovements: LiveStockMovement[]
}

export interface LiveInventoryAlerts {
  lowStock: LiveStockBalance[]
  negative: LiveStockBalance[]
  counts: {
    lowStock: number
    negative: number
  }
}

export interface LiveGoodsReceiptLine {
  id: string
  lineNumber: number
  productId: string
  productName: string
  sku: string | null
  unitName: string
  quantity: number
  unitCostMinor: number
  lineTotalMinor: number
  movementId: string | null
}

export interface LiveGoodsReceipt {
  id: string
  reference: string
  branch: { id: string; name: string }
  supplierName: string
  supplierReference: string | null
  deliveryReference: string
  receivedAt: string
  note: string | null
  status: LiveReceiptStatus
  totalCostMinor: number
  version: number
  lineCount: number
  createdBy: { userId: string; name: string } | null
  postedBy: { userId: string; name: string } | null
  postedAt: string | null
  cancelledBy: { userId: string; name: string } | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  updatedAt: string
  lines?: LiveGoodsReceiptLine[]
}

export interface GoodsReceiptLineInput {
  productId: string
  quantity: number
  unitCostMinor: number
}

export interface CreateGoodsReceiptPayload {
  branchId: string
  supplierName: string
  supplierReference?: string | null
  deliveryReference?: string | null
  receivedAt: string
  note?: string | null
  lines: GoodsReceiptLineInput[]
}

export interface UpdateGoodsReceiptPayload {
  supplierName?: string
  supplierReference?: string | null
  deliveryReference?: string | null
  receivedAt?: string
  note?: string | null
  lines?: GoodsReceiptLineInput[]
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

export function generateReceiptIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `grn-${crypto.randomUUID()}`
  }
  return `grn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function invPath(businessId: string, subPath: string): string {
  return `/businesses/${encodeURIComponent(businessId)}/inventory${subPath}`
}

function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// ── Stock Balances (2) ──────────────────────────────────────────────────────

export async function listInventoryBalances(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    productId?: string
    categoryId?: string
    search?: string
    initialized?: boolean
    state?: LiveStockStateFilter
    productStatus?: 'active' | 'retired' | 'all'
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ balances: LiveStockBalance[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.productId?.trim()) query.set('productId', params.productId.trim())
  if (params.categoryId?.trim()) query.set('categoryId', params.categoryId.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (typeof params.initialized === 'boolean') query.set('initialized', String(params.initialized))
  if (params.state) query.set('state', params.state)
  if (params.productStatus) query.set('productStatus', params.productStatus)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveStockBalance>>(
    invPath(businessId, `/balances${qs ? `?${qs}` : ''}`),
    { method: 'GET', token, signal: params.signal },
  )
  return {
    balances: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getInventoryBalance(
  token: string,
  businessId: string,
  balanceId: string,
  signal?: AbortSignal,
): Promise<LiveStockBalanceDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockBalanceDetail>>(
    invPath(businessId, `/balances/${encodeURIComponent(balanceId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── Alerts (1) ──────────────────────────────────────────────────────────────

export async function getInventoryAlerts(
  token: string,
  businessId: string,
  branchId?: string,
  signal?: AbortSignal,
): Promise<LiveInventoryAlerts> {
  const qs = branchId?.trim() ? `?branchId=${encodeURIComponent(branchId.trim())}` : ''
  const res = await apiRequest<ApiSuccessEnvelope<LiveInventoryAlerts>>(
    invPath(businessId, `/alerts${qs}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── Movements (2) ───────────────────────────────────────────────────────────

export async function listInventoryMovements(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    productId?: string
    type?: LiveMovementType
    sourceType?: string
    sourceId?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ movements: LiveStockMovement[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.productId?.trim()) query.set('productId', params.productId.trim())
  if (params.type) query.set('type', params.type)
  if (params.sourceType?.trim()) query.set('sourceType', params.sourceType.trim())
  if (params.sourceId?.trim()) query.set('sourceId', params.sourceId.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveStockMovement>>(
    invPath(businessId, `/movements${qs ? `?${qs}` : ''}`),
    { method: 'GET', token, signal: params.signal },
  )
  return {
    movements: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getInventoryMovement(
  token: string,
  businessId: string,
  movementId: string,
  signal?: AbortSignal,
): Promise<LiveStockMovement> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockMovement>>(
    invPath(businessId, `/movements/${encodeURIComponent(movementId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── Goods Received / GRNs (6) ───────────────────────────────────────────────

export async function listGoodsReceipts(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    status?: LiveReceiptStatus
    search?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ receipts: LiveGoodsReceipt[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.status) query.set('status', params.status)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, `/receipts${qs ? `?${qs}` : ''}`),
    { method: 'GET', token, signal: params.signal },
  )
  return {
    receipts: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createGoodsReceipt(
  token: string,
  businessId: string,
  payload: CreateGoodsReceiptPayload,
): Promise<LiveGoodsReceipt> {
  const body: Record<string, unknown> = {
    branchId: payload.branchId,
    supplierName: payload.supplierName.trim(),
    receivedAt: payload.receivedAt,
    lines: payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
      unitCostMinor: Math.trunc(l.unitCostMinor),
    })),
  }
  const supRef = nullableTrim(payload.supplierReference)
  if (supRef !== undefined) body.supplierReference = supRef
  const delRef = nullableTrim(payload.deliveryReference)
  if (delRef !== undefined) body.deliveryReference = delRef
  const note = nullableTrim(payload.note)
  if (note !== undefined) body.note = note

  const res = await apiRequest<ApiSuccessEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, '/receipts'),
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

export async function getGoodsReceipt(
  token: string,
  businessId: string,
  receiptId: string,
  signal?: AbortSignal,
): Promise<LiveGoodsReceipt> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, `/receipts/${encodeURIComponent(receiptId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateGoodsReceipt(
  token: string,
  businessId: string,
  receiptId: string,
  version: number,
  payload: UpdateGoodsReceiptPayload,
): Promise<LiveGoodsReceipt> {
  const body: Record<string, unknown> = {}
  if (payload.supplierName !== undefined) body.supplierName = payload.supplierName.trim()
  if (payload.supplierReference !== undefined) {
    body.supplierReference = nullableTrim(payload.supplierReference) ?? null
  }
  if (payload.deliveryReference !== undefined) {
    body.deliveryReference = nullableTrim(payload.deliveryReference) ?? null
  }
  if (payload.receivedAt !== undefined) body.receivedAt = payload.receivedAt
  if (payload.note !== undefined) body.note = nullableTrim(payload.note) ?? null
  if (payload.lines !== undefined) {
    body.lines = payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
      unitCostMinor: Math.trunc(l.unitCostMinor),
    }))
  }

  const res = await apiRequest<ApiSuccessEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, `/receipts/${encodeURIComponent(receiptId)}`),
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

export async function postGoodsReceipt(
  token: string,
  businessId: string,
  receiptId: string,
  version: number,
  idempotencyKey: string,
): Promise<LiveGoodsReceipt> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, `/receipts/${encodeURIComponent(receiptId)}/post`),
    {
      method: 'POST',
      token,
      ifMatch: version,
      idempotencyKey,
      body: {},
    },
  )
  return unwrapEnvelope(res)
}

export async function cancelGoodsReceipt(
  token: string,
  businessId: string,
  receiptId: string,
  reason: string,
): Promise<LiveGoodsReceipt> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveGoodsReceipt>>(
    invPath(businessId, `/receipts/${encodeURIComponent(receiptId)}/cancel`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}
