import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type DashboardRangePreset = 'today' | 'yesterday' | '7days' | '30days' | 'mtd' | 'custom'

export interface DashboardQueryParams {
  branchId?: string
  range?: DashboardRangePreset
  dateFrom?: string
  dateTo?: string
  signal?: AbortSignal
}

export interface DashboardAppliedMeta {
  asOf: string
  branchIds: string[]
  range: DashboardRangePreset | string
  dateFrom: string
  dateTo: string
  timezone: string
  dateBasis: string
  provisional: boolean
  definitionsVersion: number
}

export interface LiveWorkspaceSummary {
  role: string
  branches: Array<{
    id: string
    name: string
  }>
  openShift: {
    id: string
    branchId: string
    tillId: string
    openedAt: string
    businessDate: string
  } | null
  stockAlerts: Array<{
    branchId: string
    lowStockAlerts: number
    negativeStockAlerts: number
  }>
  quickLinks: string[]
}

export interface DashboardPeriodFigures {
  grossSalesMinor: number
  discountMinor: number
  refundsMinor: number
  netSalesMinor: number
  taxMinor: number
  transactions: number
  refundCount: number
  averageSaleMinor: number
  costOfGoodsMinor: number | null
  grossProfitMinor: number | null
  costComplete: boolean
  operatingExpensesMinor: number | null
  netProfitMinor: number | null
}

export interface LiveDashboardOverview {
  applied: DashboardAppliedMeta
  figures: DashboardPeriodFigures
  previous: DashboardPeriodFigures
  changePercent: {
    grossSalesMinor: number | null
    netSalesMinor: number | null
    refundsMinor: number | null
    transactions: number | null
    grossProfitMinor: number | null
  }
  stock: {
    valueMinor: number
    valueComplete: boolean
    lowStockAlerts: number
    negativeStockAlerts: number
    basis: string
  }
  attention: {
    openExceptions: number
    lowStockAlerts: number
  }
  expensesTracked: boolean
}

export interface LiveSalesTrendResponse {
  applied: DashboardAppliedMeta
  buckets: Array<{
    bucket: string
    netSalesMinor: number
    orders: number
  }>
}

export interface LiveTenderSummaryResponse {
  applied: DashboardAppliedMeta
  grossCollectionsMinor: number
  methods: Array<{
    method: string
    receipts: number
    grossCollectedMinor: number
    sharePercent: number
    tenderedMinor: number
    changeMinor: number
    refundCount: number
    refundedMinor: number
    netCollectedMinor: number
  }>
}

export interface LiveTopProductsResponse {
  applied: DashboardAppliedMeta
  products: Array<{
    productId: string
    sku: string | null
    name: string
    unitsSold: number
    unitsReturned: number
    netUnits: number
    netRevenueMinor: number
  }>
}

export interface LiveBranchPerformanceResponse {
  applied: DashboardAppliedMeta
  totalNetSalesMinor: number
  branches: Array<{
    id: string
    name: string
    timezone: string
    salesMinor: number
    refundsMinor: number
    netSalesMinor: number
    orders: number
    revenueSharePercent: number
    operatingExpensesMinor: number | null
    netOperatingResultMinor: number | null
  }>
  expensesTracked: boolean
}

export interface LiveExpenseVsSalesResponse {
  applied: DashboardAppliedMeta
  days: Array<{
    date: string
    netSalesMinor: number
    operatingExpensesMinor: number | null
    netResultMinor: number | null
  }>
  expensesTracked: boolean
}

export interface LiveCustomerInsightsResponse {
  applied: DashboardAppliedMeta
  customersTracked: boolean
  topCustomers: Array<{
    id?: string
    name?: string
    netSalesMinor?: number
    receipts?: number
  }>
  revenueMix: Array<{
    segment: string
    netSalesMinor: number
    receipts: number
    sharePercent: number
  }>
}

function buildDashboardQuery(
  params: DashboardQueryParams & { sortBy?: 'revenue' | 'units'; limit?: number },
): string {
  const q = new URLSearchParams()
  if (params.branchId && params.branchId !== 'all') q.set('branchId', params.branchId)
  if (params.range) q.set('range', params.range)
  if (params.range === 'custom') {
    if (params.dateFrom) q.set('dateFrom', params.dateFrom)
    if (params.dateTo) q.set('dateTo', params.dateTo)
  }
  if (params.sortBy) q.set('sortBy', params.sortBy)
  if (params.limit) q.set('limit', String(params.limit))
  const qs = q.toString()
  return qs ? `?${qs}` : ''
}

export function formatMinorCurrency(amountMinor: number | null | undefined, currency = 'GHS'): string {
  if (amountMinor === null || amountMinor === undefined || !Number.isFinite(amountMinor)) {
    return '—'
  }
  return `${currency} ${(amountMinor / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * 1. GET /businesses/{businessId}/workspace
 */
export async function getBusinessWorkspace(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<LiveWorkspaceSummary> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveWorkspaceSummary>>(
    `/businesses/${encodeURIComponent(businessId)}/workspace`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 2. GET /businesses/{businessId}/dashboard
 */
export async function getBusinessDashboardOverview(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveDashboardOverview> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveDashboardOverview>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 3. GET /businesses/{businessId}/dashboard/sales-trend
 */
export async function getBusinessSalesTrend(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveSalesTrendResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveSalesTrendResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/sales-trend${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 4. GET /businesses/{businessId}/dashboard/tender-summary
 */
export async function getBusinessTenderSummary(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveTenderSummaryResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveTenderSummaryResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/tender-summary${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 5. GET /businesses/{businessId}/dashboard/top-products
 */
export async function getBusinessTopProducts(
  token: string,
  businessId: string,
  params: DashboardQueryParams & { sortBy?: 'revenue' | 'units'; limit?: number } = {},
): Promise<LiveTopProductsResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveTopProductsResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/top-products${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 6. GET /businesses/{businessId}/dashboard/branch-performance
 */
export async function getBusinessBranchPerformance(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveBranchPerformanceResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveBranchPerformanceResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/branch-performance${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 7. GET /businesses/{businessId}/dashboard/expense-vs-sales
 */
export async function getBusinessExpenseVsSales(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveExpenseVsSalesResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveExpenseVsSalesResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/expense-vs-sales${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/**
 * 8. GET /businesses/{businessId}/dashboard/customer-insights
 */
export async function getBusinessCustomerInsights(
  token: string,
  businessId: string,
  params: DashboardQueryParams = {},
): Promise<LiveCustomerInsightsResponse> {
  const qs = buildDashboardQuery(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveCustomerInsightsResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/dashboard/customer-insights${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

/* ------------------------------------------------------------------ */
/* GET /businesses/{businessId}/dashboard/activity                     */
/* ------------------------------------------------------------------ */

export type DashboardActivityTab = 'sales' | 'low_stock' | 'movements' | 'shifts' | 'customers'

/**
 * Each tab returns items shaped like its own list endpoint:
 * sales → GET /sales, low_stock → /inventory/balances, movements → /inventory/movements,
 * shifts → /shifts, customers → /customers.
 */
export type DashboardActivityItem = Record<string, unknown> & { id: string }

export interface DashboardActivityPage {
  items: DashboardActivityItem[]
  nextCursor: string | null
  hasMore: boolean
}

export async function getBusinessDashboardActivity(
  token: string,
  businessId: string,
  params: {
    tab?: DashboardActivityTab
    branchId?: string
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<DashboardActivityPage> {
  const query = new URLSearchParams()
  if (params.tab) query.set('tab', params.tab)
  if (params.branchId?.trim()) query.set('branchId', params.branchId.trim())
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  const qs = query.toString()
  const res = await apiRequest<{
    data: DashboardActivityItem[]
    meta?: { nextCursor?: string | null; hasMore?: boolean }
  }>(`/businesses/${encodeURIComponent(businessId)}/dashboard/activity${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    token,
    signal: params.signal,
  })
  return {
    items: Array.isArray(res?.data) ? res.data : [],
    nextCursor: res?.meta?.nextCursor ?? null,
    hasMore: Boolean(res?.meta?.hasMore),
  }
}
