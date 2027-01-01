import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LiveStockDocumentKind = 'count' | 'opening'
export type LiveStockDocumentStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'posted'
  | 'cancelled'

export interface StockDocumentActor {
  userId: string
  name: string
}

export interface LiveStockDocumentLine {
  id: string
  productId: string
  productName: string
  sku: string | null
  unitName: string
  balanceId: string
  expectedQuantity: number
  expectedBalanceRevision: number
  countedQuantity: number | null
  varianceQuantity: number | null
  stale: boolean
  movementId: string | null
}

export interface LiveStockDocumentSummary {
  lines: number
  counted: number
  matched: number
  overQuantity: number
  shortQuantity: number
  stale: number
}

export interface LiveStockDocumentActivity {
  id: string
  action: string
  actor: StockDocumentActor | null
  at: string
}

export interface LiveStockDocument {
  id: string
  kind: LiveStockDocumentKind
  number: string
  reference: string
  branch: { id: string; name: string }
  note: string | null
  status: LiveStockDocumentStatus
  version: number
  countCutoffAt: string
  importId: string | null
  approvalHash: string | null
  lineCount: number
  createdBy: StockDocumentActor | null
  submittedBy: StockDocumentActor | null
  submittedAt: string | null
  approvedBy: StockDocumentActor | null
  approvedAt: string | null
  postedBy: StockDocumentActor | null
  postedAt: string | null
  cancelledBy: StockDocumentActor | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  updatedAt: string
  lines?: LiveStockDocumentLine[]
  summary?: LiveStockDocumentSummary
  importRowsRemaining?: number
  activity?: LiveStockDocumentActivity[]
}

export interface CreateStockDocumentPayload {
  kind: LiveStockDocumentKind
  branchId: string
  reference?: string | null
  note?: string | null
  productIds?: string[]
  importId?: string
}

export interface UpdateStockDocumentPayload {
  reference?: string | null
  note?: string | null
  lines?: Array<{ productId: string; countedQuantity: number | null }>
  addProductIds?: string[]
  removeProductIds?: string[]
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

export function generateStockDocIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `stkdoc-${crypto.randomUUID()}`
  }
  return `stkdoc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function docsPath(businessId: string, subPath = ''): string {
  return `/businesses/${encodeURIComponent(businessId)}/inventory/stock-documents${subPath}`
}

function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// 1. GET /stock-documents
export async function listStockDocuments(
  token: string,
  businessId: string,
  params: {
    kind?: LiveStockDocumentKind
    branchId?: string
    status?: LiveStockDocumentStatus
    createdByUserId?: string
    search?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ documents: LiveStockDocument[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.kind) query.set('kind', params.kind)
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.status) query.set('status', params.status)
  if (params.createdByUserId?.trim()) query.set('createdByUserId', params.createdByUserId.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveStockDocument>>(
    docsPath(businessId, qs ? `?${qs}` : ''),
    { method: 'GET', token, signal: params.signal },
  )
  return {
    documents: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

// 2. POST /stock-documents
export async function createStockDocument(
  token: string,
  businessId: string,
  payload: CreateStockDocumentPayload,
): Promise<LiveStockDocument> {
  const body: Record<string, unknown> = {
    kind: payload.kind,
    branchId: payload.branchId,
  }
  const ref = nullableTrim(payload.reference)
  if (ref !== undefined) body.reference = ref
  const note = nullableTrim(payload.note)
  if (note !== undefined) body.note = note
  if (payload.importId?.trim()) {
    body.importId = payload.importId.trim()
  } else if (payload.productIds) {
    body.productIds = payload.productIds
  }

  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(docsPath(businessId), {
    method: 'POST',
    token,
    body,
  })
  return unwrapEnvelope(res)
}

// 3. GET /stock-documents/{documentId}
export async function getStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  signal?: AbortSignal,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// 4. PATCH /stock-documents/{documentId}
export async function updateStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
  payload: UpdateStockDocumentPayload,
): Promise<LiveStockDocument> {
  const body: Record<string, unknown> = {}
  if (payload.reference !== undefined) body.reference = nullableTrim(payload.reference) ?? null
  if (payload.note !== undefined) body.note = nullableTrim(payload.note) ?? null
  if (payload.lines && payload.lines.length > 0) body.lines = payload.lines
  if (payload.addProductIds && payload.addProductIds.length > 0) {
    body.addProductIds = payload.addProductIds
  }
  if (payload.removeProductIds && payload.removeProductIds.length > 0) {
    body.removeProductIds = payload.removeProductIds
  }

  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}`),
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

// 5. POST /stock-documents/{documentId}/submit
export async function submitStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/submit`),
    { method: 'POST', token, ifMatch: version, body: {} },
  )
  return unwrapEnvelope(res)
}

// 6. POST /stock-documents/{documentId}/approve
export async function approveStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/approve`),
    { method: 'POST', token, ifMatch: version, body: {} },
  )
  return unwrapEnvelope(res)
}

// 7. POST /stock-documents/{documentId}/post
export async function postStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
  idempotencyKey: string,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/post`),
    { method: 'POST', token, ifMatch: version, idempotencyKey, body: {} },
  )
  return unwrapEnvelope(res)
}

// 8. POST /stock-documents/{documentId}/reopen
export async function reopenStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/reopen`),
    { method: 'POST', token, ifMatch: version, body: {} },
  )
  return unwrapEnvelope(res)
}

// 9. POST /stock-documents/{documentId}/refresh-lines
export async function refreshStockDocumentLines(
  token: string,
  businessId: string,
  documentId: string,
  version: number,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/refresh-lines`),
    { method: 'POST', token, ifMatch: version, body: {} },
  )
  return unwrapEnvelope(res)
}

// 10. POST /stock-documents/{documentId}/cancel
export async function cancelStockDocument(
  token: string,
  businessId: string,
  documentId: string,
  reason: string,
): Promise<LiveStockDocument> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockDocument>>(
    docsPath(businessId, `/${encodeURIComponent(documentId)}/cancel`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}
