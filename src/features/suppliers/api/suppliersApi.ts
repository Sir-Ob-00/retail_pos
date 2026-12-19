import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import {
  buildQuery,
  businessPath,
  compact,
  generateIdempotencyKey,
  nullableTrim,
  toCursorPage,
  type CursorListEnvelope,
  type CursorPage,
  type CursorParams,
  type Envelope,
} from '../../../shared/api/apiHelpers'

export type SupplierPaymentMethod = 'bank_transfer' | 'mobile_money' | 'cash' | 'cheque'

export interface LiveSupplier {
  id: string
  name: string
  contactName: string | null
  phone: string | null
  email: string | null
  paymentTerms: string
  notes: string | null
  openingBalanceMinor: number
  outstandingBalanceMinor: number
  deliveryCount: number
  paymentCount: number
  version: number
  createdAt: string
  updatedAt: string
}

export interface LiveSupplierPayment {
  id: string
  amountMinor: number
  method: SupplierPaymentMethod
  reference: string | null
  balanceAfterMinor: number
  paidAt: string
  recordedBy?: { userId: string; name: string }
}

export interface LiveSupplierDelivery {
  id: string
  reference: string
  deliveryReference?: string
  branch?: { id: string; name: string }
  status: string
  totalCostMinor: number
  receivedAt: string
}

export interface LiveSupplierDetail extends LiveSupplier {
  payments?: LiveSupplierPayment[]
  deliveries?: LiveSupplierDelivery[]
}

export interface SupplierPayload {
  name: string
  contactName?: string | null
  phone?: string | null
  email?: string | null
  paymentTerms: string
  notes?: string | null
  /** Opening balance owed; create only. */
  outstandingBalanceMinor?: number
}

export const SUPPLIER_PAYMENT_METHOD_LABELS: Record<SupplierPaymentMethod, string> = {
  bank_transfer: 'Bank transfer',
  mobile_money: 'Mobile money',
  cash: 'Cash',
  cheque: 'Cheque',
}

const path = (businessId: string, sub = '') => businessPath(businessId, `/suppliers${sub}`)
const idPath = (businessId: string, id: string, sub = '') =>
  path(businessId, `/${encodeURIComponent(id)}${sub}`)

// GET /suppliers
export async function listSuppliers(
  token: string,
  businessId: string,
  params: CursorParams & { search?: string; owing?: boolean } = {},
): Promise<CursorPage<LiveSupplier>> {
  const qs = buildQuery({
    search: params.search,
    owing: params.owing === undefined ? undefined : String(params.owing),
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<LiveSupplier>>(path(businessId, qs), {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

// POST /suppliers
export async function createSupplier(token: string, businessId: string, payload: SupplierPayload) {
  const res = await apiRequest<Envelope<LiveSupplier>>(path(businessId), {
    method: 'POST',
    token,
    body: compact({
      name: payload.name.trim(),
      contactName: nullableTrim(payload.contactName),
      phone: nullableTrim(payload.phone),
      email: nullableTrim(payload.email),
      paymentTerms: payload.paymentTerms,
      notes: nullableTrim(payload.notes),
      outstandingBalanceMinor:
        typeof payload.outstandingBalanceMinor === 'number'
          ? Math.max(0, Math.round(payload.outstandingBalanceMinor))
          : undefined,
    }),
  })
  return unwrapEnvelope(res)
}

// GET /suppliers/{id}
export async function getSupplier(token: string, businessId: string, id: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<LiveSupplierDetail>>(idPath(businessId, id), { token, signal })
  return unwrapEnvelope(res)
}

// PATCH /suppliers/{id}
export async function updateSupplier(
  token: string,
  businessId: string,
  id: string,
  version: number,
  payload: Partial<Omit<SupplierPayload, 'outstandingBalanceMinor'>>,
) {
  const res = await apiRequest<Envelope<LiveSupplierDetail>>(idPath(businessId, id), {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: compact({
      name: payload.name?.trim(),
      contactName: nullableTrim(payload.contactName),
      phone: nullableTrim(payload.phone),
      email: nullableTrim(payload.email),
      paymentTerms: payload.paymentTerms,
      notes: nullableTrim(payload.notes),
    }),
  })
  return unwrapEnvelope(res)
}

// DELETE /suppliers/{id}
export async function deleteSupplier(token: string, businessId: string, id: string): Promise<void> {
  await apiRequest<unknown>(idPath(businessId, id), { method: 'DELETE', token })
}

// POST /suppliers/{id}/payments
export async function recordSupplierPayment(
  token: string,
  businessId: string,
  id: string,
  payload: { amountMinor: number; method: SupplierPaymentMethod; reference?: string | null },
  idempotencyKey = generateIdempotencyKey('spay'),
) {
  const res = await apiRequest<Envelope<LiveSupplierDetail>>(idPath(businessId, id, '/payments'), {
    method: 'POST',
    token,
    idempotencyKey,
    body: compact({
      amountMinor: Math.round(payload.amountMinor),
      method: payload.method,
      reference: nullableTrim(payload.reference),
    }),
  })
  return unwrapEnvelope(res)
}
