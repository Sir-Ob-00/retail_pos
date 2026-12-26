import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type CatalogueStatusFilter = 'active' | 'archived' | 'all'
export type ProductStatusFilter = 'active' | 'retired' | 'all'
export type ProductStockState = 'uninitialized' | 'negative' | 'low' | 'ok' | 'untracked'
export type ProductStockStateFilter = 'uninitialized' | 'negative' | 'low' | 'ok'
export type ProductSortOption = 'name' | '-updatedAt'

export interface LiveCategory {
  id: string
  name: string
  code: string | null
  description?: string | null
  color: string | null
  imageUrl?: string | null
  thumbnailUrl?: string | null
  sortOrder: number
  status?: 'active' | 'archived'
  archivedAt?: string | null
  archivedReason?: string | null
  productCount: number
  version?: number
  createdAt?: string
  updatedAt?: string
}

export interface LiveCategoryProductItem {
  id: string
  name: string
  sku: string
  defaultPriceMinor: number
  status: string
}

export interface LiveCategoryDetail extends LiveCategory {
  products: LiveCategoryProductItem[]
}

export interface LiveUnit {
  id: string
  name: string
  status?: 'active' | 'archived'
  archivedAt?: string | null
  archivedReason?: string | null
  productCount?: number
  version?: number
  createdAt?: string
  updatedAt?: string
}

export interface LiveProductImage {
  id: string
  url: string
  thumbnailUrl: string
  width?: number | null
  height?: number | null
  bytes?: number
  createdAt?: string
}

export interface LiveProductBranchRow {
  branchId: string
  priceOverrideMinor?: number | null
  priceMinor: number
  reorderThreshold?: number
  thresholdOverridden?: boolean
  available?: boolean
  onHand?: number
  initialized?: boolean
  revision?: number
  stockState?: ProductStockState
  version?: number
}

export interface LiveProduct {
  id: string
  name: string
  sku: string
  /** Item description (being added to the backend). */
  description?: string | null
  barcode: string | null
  category: { id: string; name: string; status?: string } | null
  unit: { id: string; name: string; status?: string }
  defaultPriceMinor?: number
  costPriceMinor?: number | null
  currency: string
  taxable: boolean
  trackStock: boolean
  reorderThreshold?: number
  image: LiveProductImage | null
  status?: 'active' | 'retired'
  retiredAt?: string | null
  retiredReason?: string | null
  version?: number
  createdAt?: string
  updatedAt?: string
  branches: LiveProductBranchRow[]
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

export function toMinorUnits(majorValue: string | number, exponent = 2): number | null {
  const raw = typeof majorValue === 'number' ? majorValue : Number(String(majorValue).trim())
  if (!Number.isFinite(raw) || raw < 0) return null
  const factor = 10 ** exponent
  return Math.round(raw * factor)
}

export function fromMinorUnits(minorValue: number | null | undefined, exponent = 2): string {
  if (typeof minorValue !== 'number' || !Number.isFinite(minorValue)) return ''
  const factor = 10 ** exponent
  return (minorValue / factor).toFixed(exponent)
}

export function formatMinorMoney(
  minorValue: number | null | undefined,
  currency = 'GHS',
  exponent = 2,
): string {
  if (typeof minorValue !== 'number' || !Number.isFinite(minorValue)) return '—'
  const major = minorValue / 10 ** exponent
  const symbol = currency === 'GHS' ? 'GH₵' : `${currency} `
  return `${symbol}${major.toLocaleString('en-GH', {
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  })}`
}

function bizPath(businessId: string, subPath: string): string {
  return `/businesses/${encodeURIComponent(businessId)}${subPath}`
}

function nullableTrim(value?: string | null): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// ── Categories (6) ──────────────────────────────────────────────────────────

export async function listCategories(
  token: string,
  businessId: string,
  params: { status?: CatalogueStatusFilter; cursor?: string | null; limit?: number; signal?: AbortSignal } = {},
): Promise<{ categories: LiveCategory[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const path = bizPath(businessId, qs ? `/categories?${qs}` : '/categories')
  const res = await apiRequest<CursorListEnvelope<LiveCategory>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    categories: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createCategory(
  token: string,
  businessId: string,
  payload: {
    name: string
    code?: string
    description?: string
    color?: string
    sortOrder?: number
  },
): Promise<LiveCategory> {
  const body: Record<string, unknown> = { name: payload.name.trim() }
  if (payload.code?.trim()) body.code = payload.code.trim().toUpperCase()
  if (payload.description?.trim()) body.description = payload.description.trim()
  if (payload.color?.trim()) body.color = payload.color.trim()
  if (typeof payload.sortOrder === 'number' && Number.isFinite(payload.sortOrder)) {
    body.sortOrder = Math.trunc(payload.sortOrder)
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(bizPath(businessId, '/categories'), {
    method: 'POST',
    token,
    body,
  })
  return unwrapEnvelope(res)
}

export async function getCategory(
  token: string,
  businessId: string,
  categoryId: string,
  signal?: AbortSignal,
): Promise<LiveCategoryDetail> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategoryDetail>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateCategory(
  token: string,
  businessId: string,
  categoryId: string,
  version: number,
  payload: {
    name?: string
    code?: string | null
    description?: string | null
    color?: string | null
    sortOrder?: number
  },
): Promise<LiveCategory> {
  const body: Record<string, unknown> = {}
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.code !== undefined) {
    const c = nullableTrim(payload.code)
    body.code = c ? c.toUpperCase() : null
  }
  if (payload.description !== undefined) body.description = nullableTrim(payload.description) ?? null
  if (payload.color !== undefined) body.color = nullableTrim(payload.color) ?? null
  if (typeof payload.sortOrder === 'number' && Number.isFinite(payload.sortOrder)) {
    body.sortOrder = Math.trunc(payload.sortOrder)
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}`),
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

export async function archiveCategory(
  token: string,
  businessId: string,
  categoryId: string,
  payload: { reason: string; reassignToCategoryId?: string },
): Promise<LiveCategory> {
  const body: Record<string, string> = { reason: payload.reason.trim() }
  if (payload.reassignToCategoryId?.trim()) {
    body.reassignToCategoryId = payload.reassignToCategoryId.trim()
  }
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}/archive`),
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

export async function reactivateCategory(
  token: string,
  businessId: string,
  categoryId: string,
  reason: string,
): Promise<LiveCategory> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}/reactivate`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// POST /categories/{categoryId}/image (multipart)
export async function setCategoryImage(
  token: string,
  businessId: string,
  categoryId: string,
  file: File,
): Promise<LiveCategory> {
  const formData = new FormData()
  formData.append('image', file)
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}/image`),
    { method: 'POST', token, body: formData },
  )
  return unwrapEnvelope(res)
}

// DELETE /categories/{categoryId}/image
export async function removeCategoryImage(
  token: string,
  businessId: string,
  categoryId: string,
): Promise<LiveCategory> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategory>>(
    bizPath(businessId, `/categories/${encodeURIComponent(categoryId)}/image`),
    { method: 'DELETE', token },
  )
  return unwrapEnvelope(res)
}

// ── Selling Units (5) ───────────────────────────────────────────────────────

export async function listUnits(
  token: string,
  businessId: string,
  params: { status?: CatalogueStatusFilter; cursor?: string | null; limit?: number; signal?: AbortSignal } = {},
): Promise<{ units: LiveUnit[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const path = bizPath(businessId, qs ? `/units?${qs}` : '/units')
  const res = await apiRequest<CursorListEnvelope<LiveUnit>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    units: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export async function createUnit(
  token: string,
  businessId: string,
  name: string,
): Promise<LiveUnit> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveUnit>>(bizPath(businessId, '/units'), {
    method: 'POST',
    token,
    body: { name: name.trim() },
  })
  return unwrapEnvelope(res)
}

export async function renameUnit(
  token: string,
  businessId: string,
  unitId: string,
  version: number,
  name: string,
): Promise<LiveUnit> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveUnit>>(
    bizPath(businessId, `/units/${encodeURIComponent(unitId)}`),
    { method: 'PATCH', token, ifMatch: version, body: { name: name.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function archiveUnit(
  token: string,
  businessId: string,
  unitId: string,
  reason: string,
): Promise<LiveUnit> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveUnit>>(
    bizPath(businessId, `/units/${encodeURIComponent(unitId)}/archive`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function reactivateUnit(
  token: string,
  businessId: string,
  unitId: string,
  reason: string,
): Promise<LiveUnit> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveUnit>>(
    bizPath(businessId, `/units/${encodeURIComponent(unitId)}/reactivate`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

// ── Products & Branch Settings (7) ──────────────────────────────────────────

export interface ListProductsParams {
  search?: string
  barcode?: string
  categoryId?: string
  status?: ProductStatusFilter
  branchId?: string
  stockState?: ProductStockStateFilter
  sort?: ProductSortOption
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export async function listProducts(
  token: string,
  businessId: string,
  params: ListProductsParams = {},
): Promise<{ products: LiveProduct[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.barcode?.trim()) query.set('barcode', params.barcode.trim())
  if (params.categoryId?.trim()) query.set('categoryId', params.categoryId.trim())
  if (params.status) query.set('status', params.status)
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.stockState) query.set('stockState', params.stockState)
  if (params.sort) query.set('sort', params.sort)
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }
  const qs = query.toString()
  const path = bizPath(businessId, qs ? `/products?${qs}` : '/products')
  const res = await apiRequest<CursorListEnvelope<LiveProduct>>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    products: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}

export interface ProductWritePayload {
  name: string
  /** No longer entered by users; generated on create until the backend drops the requirement. */
  sku?: string
  description?: string | null
  barcode?: string | null
  categoryId?: string | null
  unitId?: string
  defaultPriceMinor: number
  costPriceMinor?: number | null
  taxable?: boolean
  trackStock?: boolean
  reorderThreshold?: number
  imageId?: string | null
}

/** Unique-enough SKU (letters, digits, -) for products created without one. */
function generateSku(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `P-${Date.now().toString(36)}-${rand}`.toUpperCase()
}

export async function createProduct(
  token: string,
  businessId: string,
  payload: ProductWritePayload,
): Promise<LiveProduct> {
  const body: Record<string, unknown> = {
    name: payload.name.trim(),
    // TEMPORARY: the backend still requires a SKU. Remove once it no longer does.
    sku: payload.sku?.trim() || generateSku(),
    defaultPriceMinor: Math.trunc(payload.defaultPriceMinor),
  }
  if (payload.description?.trim()) body.description = payload.description.trim()
  if (payload.barcode !== undefined) body.barcode = nullableTrim(payload.barcode) ?? null
  if (payload.categoryId !== undefined) body.categoryId = nullableTrim(payload.categoryId) ?? null
  if (payload.unitId?.trim()) body.unitId = payload.unitId.trim()
  if (payload.costPriceMinor !== undefined) {
    body.costPriceMinor =
      payload.costPriceMinor === null ? null : Math.trunc(payload.costPriceMinor)
  }
  if (typeof payload.taxable === 'boolean') body.taxable = payload.taxable
  if (typeof payload.trackStock === 'boolean') body.trackStock = payload.trackStock
  if (typeof payload.reorderThreshold === 'number' && Number.isFinite(payload.reorderThreshold)) {
    body.reorderThreshold = Math.max(0, Math.trunc(payload.reorderThreshold))
  }
  if (payload.imageId !== undefined) body.imageId = nullableTrim(payload.imageId) ?? null

  const res = await apiRequest<ApiSuccessEnvelope<LiveProduct>>(bizPath(businessId, '/products'), {
    method: 'POST',
    token,
    body,
  })
  return unwrapEnvelope(res)
}

export async function getProduct(
  token: string,
  businessId: string,
  productId: string,
  signal?: AbortSignal,
): Promise<LiveProduct> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveProduct>>(
    bizPath(businessId, `/products/${encodeURIComponent(productId)}`),
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updateProduct(
  token: string,
  businessId: string,
  productId: string,
  version: number,
  payload: Partial<ProductWritePayload>,
): Promise<LiveProduct> {
  const body: Record<string, unknown> = {}
  if (payload.name !== undefined) body.name = payload.name.trim()
  if (payload.sku !== undefined) body.sku = payload.sku.trim()
  if (payload.description !== undefined) body.description = nullableTrim(payload.description) ?? null
  if (payload.barcode !== undefined) body.barcode = nullableTrim(payload.barcode) ?? null
  if (payload.categoryId !== undefined) body.categoryId = nullableTrim(payload.categoryId) ?? null
  if (payload.unitId !== undefined && payload.unitId.trim()) body.unitId = payload.unitId.trim()
  if (typeof payload.defaultPriceMinor === 'number') {
    body.defaultPriceMinor = Math.trunc(payload.defaultPriceMinor)
  }
  if (payload.costPriceMinor !== undefined) {
    body.costPriceMinor =
      payload.costPriceMinor === null ? null : Math.trunc(payload.costPriceMinor)
  }
  if (typeof payload.taxable === 'boolean') body.taxable = payload.taxable
  if (typeof payload.trackStock === 'boolean') body.trackStock = payload.trackStock
  if (typeof payload.reorderThreshold === 'number' && Number.isFinite(payload.reorderThreshold)) {
    body.reorderThreshold = Math.max(0, Math.trunc(payload.reorderThreshold))
  }
  if (payload.imageId !== undefined) body.imageId = nullableTrim(payload.imageId) ?? null

  const res = await apiRequest<ApiSuccessEnvelope<LiveProduct>>(
    bizPath(businessId, `/products/${encodeURIComponent(productId)}`),
    { method: 'PATCH', token, ifMatch: version, body },
  )
  return unwrapEnvelope(res)
}

export async function retireProduct(
  token: string,
  businessId: string,
  productId: string,
  reason: string,
): Promise<LiveProduct> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveProduct>>(
    bizPath(businessId, `/products/${encodeURIComponent(productId)}/retire`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function reactivateProduct(
  token: string,
  businessId: string,
  productId: string,
  reason: string,
): Promise<LiveProduct> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveProduct>>(
    bizPath(businessId, `/products/${encodeURIComponent(productId)}/reactivate`),
    { method: 'POST', token, body: { reason: reason.trim() } },
  )
  return unwrapEnvelope(res)
}

export async function updateProductBranchSettings(
  token: string,
  businessId: string,
  productId: string,
  branchId: string,
  branchRowVersion: number,
  payload: {
    priceOverrideMinor: number | null
    reorderThreshold: number | null
    available: boolean
  },
): Promise<LiveProductBranchRow & { productId?: string }> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveProductBranchRow & { productId?: string }>>(
    bizPath(
      businessId,
      `/products/${encodeURIComponent(productId)}/branches/${encodeURIComponent(branchId)}`,
    ),
    {
      method: 'PUT',
      token,
      ifMatch: branchRowVersion,
      body: {
        priceOverrideMinor:
          payload.priceOverrideMinor === null ? null : Math.trunc(payload.priceOverrideMinor),
        reorderThreshold:
          payload.reorderThreshold === null ? null : Math.max(0, Math.trunc(payload.reorderThreshold)),
        available: payload.available,
      },
    },
  )
  return unwrapEnvelope(res)
}

// ── Product Images (2) ──────────────────────────────────────────────────────

export async function uploadProductImage(
  token: string,
  businessId: string,
  file: File,
): Promise<LiveProductImage> {
  const formData = new FormData()
  formData.append('image', file)
  const res = await apiRequest<ApiSuccessEnvelope<LiveProductImage>>(
    bizPath(businessId, '/product-images'),
    { method: 'POST', token, body: formData },
  )
  return unwrapEnvelope(res)
}

export async function deleteProductImage(
  token: string,
  businessId: string,
  imageId: string,
): Promise<void> {
  await apiRequest<void>(bizPath(businessId, `/product-images/${encodeURIComponent(imageId)}`), {
    method: 'DELETE',
    token,
  })
}
