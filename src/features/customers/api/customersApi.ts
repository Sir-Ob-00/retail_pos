import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import {
  buildQuery,
  businessPath,
  compact,
  nullableTrim,
  toCursorPage,
  type CursorListEnvelope,
  type CursorPage,
  type CursorParams,
  type Envelope,
} from '../../../shared/api/apiHelpers'
import type { LiveSale } from '../../sales/api/posSalesApi'

export type CustomerType = 'individual' | 'business'
export type CustomerStatus = 'active' | 'archived'

export interface LiveCustomer {
  id: string
  name: string
  phone: string | null
  email: string | null
  company: string | null
  notes: string | null
  type: CustomerType
  status: CustomerStatus
  archivedAt: string | null
  archivedReason: string | null
  netSpendMinor: number
  orderCount: number
  lastPurchaseAt: string | null
  version: number
  createdAt: string
  updatedAt: string
}

export interface LiveCustomerDetail extends LiveCustomer {
  itemCount?: number
  recentSales?: LiveSale[]
  hasMoreSales?: boolean
}

export interface CustomerPayload {
  name: string
  phone?: string | null
  email?: string | null
  company?: string | null
  notes?: string | null
  allowDuplicate?: boolean
}

const path = (businessId: string, sub = '') => businessPath(businessId, `/customers${sub}`)
const idPath = (businessId: string, id: string, sub = '') =>
  path(businessId, `/${encodeURIComponent(id)}${sub}`)

function toBody(payload: Partial<CustomerPayload>) {
  return compact({
    name: payload.name?.trim(),
    phone: nullableTrim(payload.phone),
    email: nullableTrim(payload.email),
    company: nullableTrim(payload.company),
    notes: nullableTrim(payload.notes),
    allowDuplicate: payload.allowDuplicate,
  })
}

// GET /customers
export async function listCustomers(
  token: string,
  businessId: string,
  params: CursorParams & { search?: string; type?: CustomerType; status?: CustomerStatus | 'all' } = {},
): Promise<CursorPage<LiveCustomer>> {
  const qs = buildQuery({
    search: params.search,
    type: params.type,
    status: params.status,
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<LiveCustomer>>(path(businessId, qs), {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

// POST /customers
export async function createCustomer(token: string, businessId: string, payload: CustomerPayload) {
  const res = await apiRequest<Envelope<LiveCustomer>>(path(businessId), {
    method: 'POST',
    token,
    body: toBody(payload),
  })
  return unwrapEnvelope(res)
}

// GET /customers/{id}
export async function getCustomer(token: string, businessId: string, id: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<LiveCustomerDetail>>(idPath(businessId, id), { token, signal })
  return unwrapEnvelope(res)
}

// PATCH /customers/{id}
export async function updateCustomer(
  token: string,
  businessId: string,
  id: string,
  version: number,
  payload: Partial<CustomerPayload>,
) {
  const res = await apiRequest<Envelope<LiveCustomer>>(idPath(businessId, id), {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: toBody(payload),
  })
  return unwrapEnvelope(res)
}

// POST /customers/{id}/archive
export async function archiveCustomer(token: string, businessId: string, id: string, reason: string) {
  const res = await apiRequest<Envelope<LiveCustomer>>(idPath(businessId, id, '/archive'), {
    method: 'POST',
    token,
    body: { reason: reason.trim() },
  })
  return unwrapEnvelope(res)
}

// POST /customers/{id}/reactivate
export async function reactivateCustomer(token: string, businessId: string, id: string, reason: string) {
  const res = await apiRequest<Envelope<LiveCustomer>>(idPath(businessId, id, '/reactivate'), {
    method: 'POST',
    token,
    body: { reason: reason.trim() },
  })
  return unwrapEnvelope(res)
}
