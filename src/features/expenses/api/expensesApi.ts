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

export type ExpenseCategory =
  | 'rent'
  | 'utilities_internet'
  | 'staff_salaries'
  | 'delivery_logistics'
  | 'marketing'
  | 'shop_maintenance'
  | 'other'
export type ExpenseStatus = 'paid' | 'unpaid' | 'recurring'
export type ExpensePaymentMethod = 'cash' | 'mobile_money' | 'card' | 'bank_transfer' | 'cheque'

export interface LiveExpense {
  id: string
  branch: { id: string; name: string }
  title: string
  category: ExpenseCategory
  vendor: string | null
  amountMinor: number
  date: string
  status: ExpenseStatus
  paymentMethod: ExpensePaymentMethod | null
  reference: string | null
  notes: string | null
  paidAt: string | null
  paidBy: { userId: string; name: string } | null
  createdBy?: { userId: string; name: string }
  version: number
  createdAt: string
  updatedAt: string
}

export interface ExpensePayload {
  title: string
  category: ExpenseCategory
  vendor?: string | null
  amountMinor: number
  date: string
  status: ExpenseStatus
  paymentMethod?: ExpensePaymentMethod | null
  reference?: string | null
  notes?: string | null
  branchId: string
}

export interface ListExpensesParams extends CursorParams {
  branchId?: string
  category?: ExpenseCategory
  status?: ExpenseStatus
  paymentMethod?: ExpensePaymentMethod
  search?: string
  dateFrom?: string
  dateTo?: string
}

const path = (businessId: string, sub = '') => businessPath(businessId, `/expenses${sub}`)
const idPath = (businessId: string, id: string, sub = '') =>
  path(businessId, `/${encodeURIComponent(id)}${sub}`)

function toBody(payload: Partial<ExpensePayload>) {
  return compact({
    title: payload.title?.trim(),
    category: payload.category,
    vendor: nullableTrim(payload.vendor),
    amountMinor: typeof payload.amountMinor === 'number' ? Math.round(payload.amountMinor) : undefined,
    date: payload.date,
    status: payload.status,
    paymentMethod: payload.paymentMethod,
    reference: nullableTrim(payload.reference),
    notes: nullableTrim(payload.notes),
    branchId: payload.branchId,
  })
}

// GET /expenses
export async function listExpenses(
  token: string,
  businessId: string,
  params: ListExpensesParams = {},
): Promise<CursorPage<LiveExpense>> {
  const qs = buildQuery({
    branchId: params.branchId,
    category: params.category,
    status: params.status,
    paymentMethod: params.paymentMethod,
    search: params.search,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    cursor: params.cursor,
    limit: params.limit,
  })
  const res = await apiRequest<CursorListEnvelope<LiveExpense>>(path(businessId, qs), {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

// POST /expenses
export async function createExpense(token: string, businessId: string, payload: ExpensePayload) {
  const res = await apiRequest<Envelope<LiveExpense>>(path(businessId), {
    method: 'POST',
    token,
    body: toBody(payload),
  })
  return unwrapEnvelope(res)
}

// GET /expenses/{id}
export async function getExpense(token: string, businessId: string, id: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<LiveExpense>>(idPath(businessId, id), { token, signal })
  return unwrapEnvelope(res)
}

// PATCH /expenses/{id}
export async function updateExpense(
  token: string,
  businessId: string,
  id: string,
  version: number,
  payload: Partial<ExpensePayload>,
) {
  const res = await apiRequest<Envelope<LiveExpense>>(idPath(businessId, id), {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: toBody(payload),
  })
  return unwrapEnvelope(res)
}

// DELETE /expenses/{id}?reason=
export async function deleteExpense(token: string, businessId: string, id: string, reason?: string) {
  await apiRequest<unknown>(idPath(businessId, id, buildQuery({ reason })), { method: 'DELETE', token })
}

// POST /expenses/{id}/mark-paid
export async function markExpensePaid(
  token: string,
  businessId: string,
  id: string,
  payload: { paymentMethod?: ExpensePaymentMethod; reference?: string | null } = {},
) {
  const res = await apiRequest<Envelope<LiveExpense>>(idPath(businessId, id, '/mark-paid'), {
    method: 'POST',
    token,
    body: compact({ paymentMethod: payload.paymentMethod, reference: nullableTrim(payload.reference) }),
  })
  return unwrapEnvelope(res)
}
