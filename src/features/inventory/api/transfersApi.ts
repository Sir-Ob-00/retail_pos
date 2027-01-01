import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LiveTransferStatus =
  | 'draft'
  | 'dispatched'
  | 'shortfall'
  | 'received'
  | 'cancelled'

export type LiveShortfallResolution =
  | 'additional_receipt'
  | 'return_to_source'
  | 'write_off'

export interface TransferActor {
  userId: string
  name: string
}

export interface LiveTransferLine {
  id: string
  productId: string
  productName: string
  sku: string | null
  unitName: string
  quantity: number
  dispatchedQuantity: number
  acceptedQuantity: number
  returnedQuantity: number
  writtenOffQuantity: number
  outstandingQuantity: number
}

export interface LiveTransferEventLine {
  productId: string
  quantity: number
  movementId: string | null
}

export interface LiveTransferEvent {
  id: string
  type: string
  reference: string | null
  reason: string | null
  occurredAt: string
  createdAt: string
  actor: TransferActor | null
  lines: LiveTransferEventLine[]
}

export interface LiveTransferActivity {
  id: string
  action: string
  actor: TransferActor | null
  at: string
}

export interface LiveTransfer {
  id: string
  number: string
  reference: string
  fromBranch: { id: string; name: string }
  toBranch: { id: string; name: string }
  status: LiveTransferStatus
  version: number
  lineCount: number
  createdBy: TransferActor | null
  dispatchedBy: TransferActor | null
  dispatchedAt: string | null
  settledAt: string | null
  cancelledBy: TransferActor | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  updatedAt: string
  lines?: LiveTransferLine[]
  events?: LiveTransferEvent[]
  activity?: LiveTransferActivity[]
}

export interface TransferLineInput {
  productId: string
  quantity: number
}

export interface CreateTransferPayload {
  fromBranchId: string
  toBranchId: string
  reference?: string | null
  lines: TransferLineInput[]
}

export interface UpdateTransferPayload {
  reference?: string | null
  lines?: TransferLineInput[]
}

export interface ReceiveTransferPayload {
  receivedAt: string
  reference?: string | null
  lines: Array<{ productId: string; acceptedQuantity: number }>
}

export interface ResolveShortfallPayload {
  resolution: LiveShortfallResolution
  reason: string
  reference?: string | null
  lines: Array<{ productId: string; quantity: number }>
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

export function generateTransferIdempotencyKey(prefix = 'trf'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function trfPath(businessId: string, subPath = ''): string {
  return `/businesses/${encodeURIComponent(businessId)}/transfers${subPath}`
}

function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// 1. GET /transfers
export async function listTransfers(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    fromBranchId?: string
    toBranchId?: string
    status?: LiveTransferStatus
    productId?: string
    search?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ transfers: LiveTransfer[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.fromBranchId?.trim()) query.set('fromBranchId', params.fromBranchId.trim())
  if (params.toBranchId?.trim()) query.set('toBranchId', params.toBranchId.trim())
  if (params.status) query.set('status', params.status)
  if (params.productId?.trim()) query.set('productId', params.productId.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveTransfer>>(
    trfPath(businessId, qs ? `?${qs}` : ''),
    { method: 'GET', token, signal: params.signal },
  )
  return {
    transfers: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

// 2. POST /transfers
export async function createTransfer(
  token: string,
  businessId: string,
  payload: CreateTransferPayload,
): Promise<LiveTransfer> {
  const body: Record<string, unknown> = {
    fromBranchId: payload.fromBranchId,
    toBranchId: payload.toBranchId,
    lines: payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
    })),
  }
  const ref = nullableTrim(payload.reference)
  if (ref !== undefined) body.reference = ref

  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(trfPath(businessId), {
    method: 'POST',
    token,
    body,
  })
  return unwrapEnvelope(res)
}

// 3. GET /transfers/{transferId}
export async function getTransfer(
  token: string,
  businessId: string,
  transferId: string,
  signal?: AbortSignal,
): Promise<LiveTransfer> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// 4. PATCH /transfers/{transferId}
export async function updateTransfer(
  token: string,
  businessId: string,
  transferId: string,
  version: number,
  payload: UpdateTransferPayload,
): Promise<LiveTransfer> {
  const body: Record<string, unknown> = {}
  if (payload.reference !== undefined) body.reference = nullableTrim(payload.reference) ?? null
  if (payload.lines !== undefined) {
    body.lines = payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
    }))
  }

  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}`),
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

// 5. POST /transfers/{transferId}/dispatch
export async function dispatchTransfer(
  token: string,
  businessId: string,
  transferId: string,
  version: number,
  idempotencyKey: string,
): Promise<LiveTransfer> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}/dispatch`),
    { method: 'POST', token, ifMatch: version, idempotencyKey, body: {} },
  )
  return unwrapEnvelope(res)
}

// 6. POST /transfers/{transferId}/receipts
export async function receiveTransferDelivery(
  token: string,
  businessId: string,
  transferId: string,
  version: number,
  idempotencyKey: string,
  payload: ReceiveTransferPayload,
): Promise<LiveTransfer> {
  const body: Record<string, unknown> = {
    receivedAt: payload.receivedAt,
    lines: payload.lines.map((l) => ({
      productId: l.productId,
      acceptedQuantity: Math.trunc(l.acceptedQuantity),
    })),
  }
  const ref = nullableTrim(payload.reference)
  if (ref !== undefined) body.reference = ref

  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}/receipts`),
    { method: 'POST', token, ifMatch: version, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

// 7. POST /transfers/{transferId}/resolve-shortfall
export async function resolveTransferShortfall(
  token: string,
  businessId: string,
  transferId: string,
  version: number,
  idempotencyKey: string,
  payload: ResolveShortfallPayload,
): Promise<LiveTransfer> {
  const body: Record<string, unknown> = {
    resolution: payload.resolution,
    reason: payload.reason.trim(),
    lines: payload.lines.map((l) => ({
      productId: l.productId,
      quantity: Math.trunc(l.quantity),
    })),
  }
  const ref = nullableTrim(payload.reference)
  if (ref !== undefined) body.reference = ref

  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}/resolve-shortfall`),
    { method: 'POST', token, ifMatch: version, idempotencyKey, body },
  )
  return unwrapEnvelope(res)
}

// 8. POST /transfers/{transferId}/cancel
export async function cancelTransfer(
  token: string,
  businessId: string,
  transferId: string,
  reason: string,
): Promise<LiveTransfer> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveTransfer>>(
    trfPath(businessId, `/${encodeURIComponent(transferId)}/cancel`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}
