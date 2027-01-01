import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type LiveAdjustmentReasonCode =
  | 'damage'
  | 'loss'
  | 'count_variance'
  | 'correction'

export const LIVE_ADJUSTMENT_REASON_CODES: Array<{
  value: LiveAdjustmentReasonCode
  label: string
}> = [
  { value: 'damage', label: 'Damage' },
  { value: 'loss', label: 'Loss / Shrinkage' },
  { value: 'count_variance', label: 'Count Variance' },
  { value: 'correction', label: 'Correction' },
]

export type LiveApprovalKind =
  | 'stock_adjustment'
  | 'discount'
  | 'basket_void'
  | 'refund'

export type LiveApprovalStatus =
  | 'pending'
  | 'approved'
  | 'used'
  | 'rejected'
  | 'cancelled'
  | 'expired'

export interface ApprovalActor {
  userId: string
  name: string
}

export interface LiveStockAdjustment {
  id: string
  number: string
  branch: { id: string; name: string }
  product: { id: string; name: string; sku: string | null }
  quantity: number
  balanceAfter: number
  reasonCode: LiveAdjustmentReasonCode
  reason: string
  reviewNote: string
  requestedBy: ApprovalActor | null
  approvedBy: ApprovalActor | null
  approvalRequestId: string
  movementId: string
  postedAt: string
}

export interface LiveApprovalActivity {
  id: string
  action: string
  actor: ApprovalActor | null
  at: string
}

export interface LiveApprovalRequest {
  id: string
  kind: LiveApprovalKind
  status: LiveApprovalStatus
  branch: { id: string; name: string }
  reason: string
  target: Record<string, unknown>
  version: number
  requestedBy: ApprovalActor | null
  reviewedBy: ApprovalActor | null
  reviewedAt: string | null
  reviewNote: string | null
  expiresAt: string | null
  usedAt: string | null
  cancelledBy: ApprovalActor | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  adjustment: {
    id: string
    number: string
    movementId: string
    postedAt: string
  } | null
  currentOnHand?: number
  stale?: boolean
  activity?: LiveApprovalActivity[]
}

export interface CreateApprovalRequestPayload {
  branchId: string
  kind: LiveApprovalKind
  reason: string
  target: Record<string, unknown>
  expectedVersion: number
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

export function generateApprovalIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `apprv-${crypto.randomUUID()}`
  }
  return `apprv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// ── Stock Adjustments (2) ───────────────────────────────────────────────────

export async function listStockAdjustments(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    productId?: string
    reasonCode?: LiveAdjustmentReasonCode
    approvalRequestId?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ adjustments: LiveStockAdjustment[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.productId?.trim()) query.set('productId', params.productId.trim())
  if (params.reasonCode) query.set('reasonCode', params.reasonCode)
  if (params.approvalRequestId?.trim()) {
    query.set('approvalRequestId', params.approvalRequestId.trim())
  }
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveStockAdjustment>>(
    `/businesses/${encodeURIComponent(businessId)}/inventory/adjustments${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    adjustments: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function getStockAdjustment(
  token: string,
  businessId: string,
  adjustmentId: string,
  signal?: AbortSignal,
): Promise<LiveStockAdjustment> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockAdjustment>>(
    `/businesses/${encodeURIComponent(businessId)}/inventory/adjustments/${encodeURIComponent(adjustmentId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

// ── Approval Requests (5) ───────────────────────────────────────────────────

export async function listApprovalRequests(
  token: string,
  businessId: string,
  params: {
    kind?: LiveApprovalKind
    status?: LiveApprovalStatus
    branchId?: string
    requestedByUserId?: string
    dateFrom?: string
    dateTo?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ requests: LiveApprovalRequest[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.kind) query.set('kind', params.kind)
  if (params.status) query.set('status', params.status)
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.requestedByUserId?.trim()) {
    query.set('requestedByUserId', params.requestedByUserId.trim())
  }
  if (params.dateFrom?.trim()) query.set('dateFrom', params.dateFrom.trim())
  if (params.dateTo?.trim()) query.set('dateTo', params.dateTo.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const res = await apiRequest<CursorListEnvelope<LiveApprovalRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/approval-requests${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    requests: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createApprovalRequest(
  token: string,
  businessId: string,
  payload: CreateApprovalRequestPayload,
): Promise<LiveApprovalRequest> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveApprovalRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/approval-requests`,
    {
      method: 'POST',
      token,
      body: {
        branchId: payload.branchId,
        kind: payload.kind,
        reason: payload.reason.trim(),
        target: payload.target,
        expectedVersion: Math.trunc(payload.expectedVersion),
      },
    },
  )
  return unwrapEnvelope(res)
}

export async function getApprovalRequest(
  token: string,
  businessId: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<LiveApprovalRequest> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveApprovalRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/approval-requests/${encodeURIComponent(requestId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function reviewApprovalRequest(
  token: string,
  businessId: string,
  requestId: string,
  decision: 'approve' | 'reject',
  note: string,
  idempotencyKey: string,
): Promise<LiveApprovalRequest> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveApprovalRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/approval-requests/${encodeURIComponent(requestId)}/review`,
    {
      method: 'POST',
      token,
      idempotencyKey,
      body: {
        decision,
        note: note.trim(),
      },
    },
  )
  return unwrapEnvelope(res)
}

export async function cancelApprovalRequest(
  token: string,
  businessId: string,
  requestId: string,
  reason: string,
): Promise<LiveApprovalRequest> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveApprovalRequest>>(
    `/businesses/${encodeURIComponent(businessId)}/approval-requests/${encodeURIComponent(requestId)}/cancel`,
    {
      method: 'POST',
      token,
      body: { reason: reason.trim() },
    },
  )
  return unwrapEnvelope(res)
}
