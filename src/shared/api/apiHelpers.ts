import type { ApiSuccessEnvelope } from './httpClient'

/** Meta block returned by every cursor-paginated list endpoint. */
export interface CursorListMeta {
  requestId?: string
  nextCursor?: string | null
  hasMore?: boolean
  [key: string]: unknown
}

export interface CursorListEnvelope<T> {
  data: T[]
  meta?: CursorListMeta
}

export interface CursorPage<T> {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
}

export interface CursorParams {
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export type QueryValue = string | number | boolean | null | undefined

/** Builds `?a=1&b=2` from defined, non-empty values; returns '' when nothing is set. */
export function buildQuery(params: Record<string, QueryValue>): string {
  const query = new URLSearchParams()
  for (const [key, raw] of Object.entries(params)) {
    if (raw === undefined || raw === null) continue
    if (key === 'limit' && typeof raw === 'number') {
      query.set('limit', String(Math.min(100, Math.max(1, Math.trunc(raw)))))
      continue
    }
    const value = typeof raw === 'string' ? raw.trim() : String(raw)
    if (value === '') continue
    query.set(key, value)
  }
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export function toCursorPage<T>(res: CursorListEnvelope<T> | null | undefined): CursorPage<T> {
  return {
    items: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export function businessPath(businessId: string, subPath = ''): string {
  return `/businesses/${encodeURIComponent(businessId)}${subPath}`
}

export function generateIdempotencyKey(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** Trims a string; empty → null; undefined stays undefined (field omitted). */
export function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/** Removes keys whose value is undefined so PATCH bodies only carry changed fields. */
export function compact<T extends Record<string, unknown>>(body: T): Partial<T> {
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Partial<T>
}

export type Envelope<T> = ApiSuccessEnvelope<T>
