import {
  apiRequest,
  ApiError,
  getApiBaseUrl,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type ProductImportMode = 'create_only' | 'update_by_sku'
export type ProductImportStatus = 'previewed' | 'expired' | 'committed'
export type ProductImportRowDecision = 'create' | 'update' | 'error'
export type ProductImportRowOutcome = 'created' | 'updated' | 'skipped'

export interface ProductImportRowError {
  field: string
  message: string
}

export interface ProductImportRowValues {
  name?: string
  sku?: string
  barcode?: string | null
  categoryId?: string | null
  categoryName?: string | null
  unitId?: string
  unitName?: string
  defaultPriceMinor?: number
  reorderThreshold?: number
  openingStock?: number
}

export interface ProductImportRow {
  id: string
  rowNumber: number
  decision: ProductImportRowDecision
  errors: ProductImportRowError[]
  values: ProductImportRowValues | null
  current: Record<string, unknown> | null
  productId: string | null
  openingStock: number | null
  outcome: ProductImportRowOutcome | null
  outcomeReason: string | null
}

export interface ProductImportRecord {
  id: string
  mode: ProductImportMode
  status: ProductImportStatus
  version: number
  fileName: string | null
  counts: {
    total: number
    create: number
    update: number
    error: number
  }
  result: {
    created: number
    updated: number
    skipped: number
    openingStockPending: number
  } | null
  expiresAt: string
  committedAt: string | null
  createdAt: string
  errorRowsShown: ProductImportRow[]
  ignoredColumns?: string[]
}

export interface ProductImportCommitOutcome {
  rowId: string
  outcome: ProductImportRowOutcome
  reason: string | null
  productId: string | null
}

export interface CommittedProductImport extends ProductImportRecord {
  rowOutcomes?: ProductImportCommitOutcome[]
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

export function generateImportIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `imp-${crypto.randomUUID()}`
  }
  return `imp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function basePath(businessId: string, subPath: string): string {
  return `/businesses/${encodeURIComponent(businessId)}/product-imports${subPath}`
}

export async function previewProductImport(
  token: string,
  businessId: string,
  file: File,
  mode: ProductImportMode,
): Promise<ProductImportRecord> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('mode', mode)

  const res = await apiRequest<ApiSuccessEnvelope<ProductImportRecord>>(
    basePath(businessId, '/preview'),
    {
      method: 'POST',
      token,
      body: formData,
    },
  )
  return unwrapEnvelope(res)
}

export async function getProductImport(
  token: string,
  businessId: string,
  importId: string,
  signal?: AbortSignal,
): Promise<ProductImportRecord> {
  const res = await apiRequest<ApiSuccessEnvelope<ProductImportRecord>>(
    basePath(businessId, `/${encodeURIComponent(importId)}`),
    {
      method: 'GET',
      token,
      signal,
    },
  )
  return unwrapEnvelope(res)
}

export async function listProductImportRows(
  token: string,
  businessId: string,
  importId: string,
  params: {
    decision?: ProductImportRowDecision
    outcome?: ProductImportRowOutcome
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<{ rows: ProductImportRow[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.decision) query.set('decision', params.decision)
  if (params.outcome) query.set('outcome', params.outcome)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const path = basePath(
    businessId,
    `/${encodeURIComponent(importId)}/rows${qs ? `?${qs}` : ''}`,
  )
  const res = await apiRequest<CursorListEnvelope<ProductImportRow>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    rows: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function commitProductImport(
  token: string,
  businessId: string,
  importId: string,
  payload: {
    acceptedRowIds: string[]
    expectedPreviewVersion: number
  },
  idempotencyKey: string,
): Promise<CommittedProductImport> {
  const res = await apiRequest<ApiSuccessEnvelope<CommittedProductImport>>(
    basePath(businessId, `/${encodeURIComponent(importId)}/commit`),
    {
      method: 'POST',
      token,
      idempotencyKey,
      body: payload,
    },
  )
  return unwrapEnvelope(res)
}

export async function downloadProductImportErrorsCsv(
  token: string,
  businessId: string,
  importId: string,
): Promise<string> {
  const url = `${getApiBaseUrl()}${basePath(businessId, `/${encodeURIComponent(importId)}/errors`)}`
  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/csv',
        Authorization: `Bearer ${token}`,
      },
      credentials: 'include',
    })
  } catch {
    throw new ApiError('Unable to download errors CSV. Check your connection.', 0, 'NETWORK_ERROR', {
      retryable: true,
    })
  }

  if (!response.ok) {
    let message = `Could not download errors CSV (${response.status}).`
    try {
      const json = (await response.json()) as { error?: { message?: string } }
      if (json?.error?.message) message = json.error.message
    } catch {
      // Ignore parse error
    }
    throw new ApiError(message, response.status, `HTTP_${response.status}`)
  }

  return response.text()
}
