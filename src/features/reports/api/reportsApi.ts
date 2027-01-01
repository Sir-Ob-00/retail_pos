import {
  ApiError,
  apiRequest,
  getApiBaseUrl,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'
import type {
  DashboardAppliedMeta,
  DashboardRangePreset,
  LiveBranchPerformanceResponse,
  LiveExpenseVsSalesResponse,
  LiveTenderSummaryResponse,
} from '../../home/api/dashboardApi'

export type ReportExportType =
  | 'dashboard_summary'
  | 'sales'
  | 'payments'
  | 'refunds'
  | 'shifts'
  | 'expenses'
  | 'suppliers'
  | 'customers'
  | 'staff'
  | 'invoices'
  | 'stock_balances'
  | 'stock_movements'
  | 'category_mix'
  | 'audit_events'
  | 'goods_receipts'
  | 'business_archive'

export type ReportExportStatus = 'queued' | 'running' | 'completed' | 'failed' | string

export interface ReportDateQuery {
  branchId?: string
  range?: DashboardRangePreset
  dateFrom?: string
  dateTo?: string
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface LiveSalesSummaryReport {
  applied: DashboardAppliedMeta
  rows: Array<{
    businessDate: string
    branchId: string
    grossSalesMinor: number
    discountMinor: number
    refundsMinor: number
    netSalesMinor: number
    taxMinor: number
    orders: number
    operatingExpensesMinor: number | null
    netOperatingResultMinor: number | null
  }>
  totals: {
    grossSalesMinor: number
    discountMinor: number
    refundsMinor: number
    netSalesMinor: number
    taxMinor: number
    orders: number
    operatingExpensesMinor?: number | null
    netOperatingResultMinor?: number | null
  }
}

export interface LiveCategoryMixReport {
  applied: DashboardAppliedMeta
  categories: Array<{
    categoryId: string | null
    name: string
    unitsSold: number
    unitsReturned: number
    netUnits: number
    netRevenueMinor: number
    revenueSharePercent: number
  }>
}

export interface LiveRefundsReport {
  applied: DashboardAppliedMeta
  nextCursor: string | null
  hasMore: boolean
  items: Array<{
    id: string
    number: string
    branch: { id: string; name: string } | null
    sale: { id: string; receiptNumber?: string } | null
    refundedBy: { userId?: string; name?: string } | null
    method: string
    disposition: string
    reasonCode: string
    note: string | null
    amountMinor: number
    taxMinor: number
    businessDate: string
    postedAt: string
  }>
}

export interface LiveCashReconciliationReport {
  applied: DashboardAppliedMeta
  nextCursor: string | null
  hasMore: boolean
  items: Array<{
    shiftId: string
    branch: { id: string; name: string } | null
    till: { id: string; name: string } | null
    cashier: { userId?: string; name?: string } | null
    status: string
    businessDate: string
    openedAt: string
    closedAt: string | null
    openingFloatMinor: number
    cashSalesMinor: number
    cashRefundsMinor: number
    expectedCashMinor: number
    countedCashMinor: number | null
    varianceMinor: number | null
    closingNote: string | null
    syncComplete: boolean
  }>
}

export interface LiveStockPositionReport {
  applied: {
    asOf: string
    branchIds: string[]
    basis: string
    definitionsVersion: number
  }
  summary: {
    lowStockAlerts: number
    negativeStockAlerts: number
    valueMinor: number
    valueComplete: boolean
    valuationBasis: string
  }
  nextCursor: string | null
  hasMore: boolean
  items: Array<{
    id: string
    branch: { id: string; name: string }
    product: {
      id: string
      name: string
      sku: string | null
      status?: string
      unitName?: string
      category?: { id: string; name: string } | null
    }
    onHand: number
    reorderThreshold: number
    initialized: boolean
    revision: number
    stockState: string
    updatedAt: string
  }>
}

export interface LiveStockMovementsReport {
  applied: DashboardAppliedMeta
  totalsByType: Array<{
    type: string
    movements: number
    quantity: number
  }>
  nextCursor: string | null
  hasMore: boolean
  items: Array<{
    id: string
    type: string
    quantity: number
    balanceAfter?: number
    branch?: { id: string; name: string } | null
    product?: { id: string; name: string; sku: string | null } | null
    actor?: { userId?: string; name?: string } | null
    reference?: string | null
    businessDate?: string
    createdAt: string
  }>
}

export interface LiveSyncHealthReport {
  asOf: string
  summary: {
    devices: number
    offline: number
    reportedQueued: number
    openExceptions: number
  }
  devices: Array<{
    deviceId: string
    till: { id: string; name: string; status: string } | null
    branch: { id: string; name: string } | null
    connection: string
    lastSeenAt: string | null
    lastPushAt: string | null
    lastAckedSequence: number | null
    reported?: {
      queuedEvents?: number
      appVersion?: string
      [key: string]: unknown
    } | null
    openExceptions: number
    pendingCommands: number
  }>
}

export interface LiveExportJob {
  id: string
  type: ReportExportType
  format: 'csv' | string
  status: ReportExportStatus
  filters: Record<string, unknown>
  columns: string[] | null
  rowCount: number | null
  fileName: string | null
  sizeBytes: number | null
  failureCode: string | null
  requestedByUserId: string
  createdAt: string
  completedAt: string | null
  expiresAt: string | null
  downloadPath: string | null
}

function buildReportQs(
  params: ReportDateQuery & {
    state?: string
    search?: string
    productId?: string
    type?: string
  },
): string {
  const q = new URLSearchParams()
  if (params.branchId && params.branchId !== 'all') q.set('branchId', params.branchId)
  if (params.range) q.set('range', params.range)
  if (params.range === 'custom') {
    if (params.dateFrom) q.set('dateFrom', params.dateFrom)
    if (params.dateTo) q.set('dateTo', params.dateTo)
  }
  if (params.state) q.set('state', params.state)
  if (params.search?.trim()) q.set('search', params.search.trim())
  if (params.productId) q.set('productId', params.productId)
  if (params.type) q.set('type', params.type)
  if (params.cursor) q.set('cursor', params.cursor)
  if (params.limit) q.set('limit', String(params.limit))
  const qs = q.toString()
  return qs ? `?${qs}` : ''
}

// ── REPORTS (10) ────────────────────────────────────────────────────────────

export async function getSalesSummaryReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveSalesSummaryReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveSalesSummaryReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/sales-summary${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getBranchPerformanceReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveBranchPerformanceResponse> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveBranchPerformanceResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/branch-performance${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getExpenseVsSalesReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveExpenseVsSalesResponse> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveExpenseVsSalesResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/expense-vs-sales${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getCategoryMixReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveCategoryMixReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveCategoryMixReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/category-mix${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getPaymentsReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveTenderSummaryResponse> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveTenderSummaryResponse>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/payments${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getRefundsReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveRefundsReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveRefundsReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/refunds${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getCashReconciliationReport(
  token: string,
  businessId: string,
  params: ReportDateQuery = {},
): Promise<LiveCashReconciliationReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveCashReconciliationReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/cash-reconciliation${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getStockPositionReport(
  token: string,
  businessId: string,
  params: {
    branchId?: string
    state?: string
    search?: string
    cursor?: string | null
    limit?: number
    signal?: AbortSignal
  } = {},
): Promise<LiveStockPositionReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockPositionReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/stock-position${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getStockMovementsReport(
  token: string,
  businessId: string,
  params: ReportDateQuery & { productId?: string; type?: string } = {},
): Promise<LiveStockMovementsReport> {
  const qs = buildReportQs(params)
  const res = await apiRequest<ApiSuccessEnvelope<LiveStockMovementsReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/stock-movements${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

export async function getSyncHealthReport(
  token: string,
  businessId: string,
  params: { branchId?: string; signal?: AbortSignal } = {},
): Promise<LiveSyncHealthReport> {
  const qs = buildReportQs({ branchId: params.branchId })
  const res = await apiRequest<ApiSuccessEnvelope<LiveSyncHealthReport>>(
    `/businesses/${encodeURIComponent(businessId)}/reports/sync-health${qs}`,
    { method: 'GET', token, signal: params.signal },
  )
  return unwrapEnvelope(res)
}

// ── ASYNC EXPORTS (4) ───────────────────────────────────────────────────────

export async function createBusinessExport(
  token: string,
  businessId: string,
  payload: {
    type: ReportExportType
    format?: 'csv'
    filters?: {
      branchId?: string
      range?: DashboardRangePreset
      dateFrom?: string
      dateTo?: string
    }
    columns?: string[]
  },
): Promise<LiveExportJob> {
  const body: Record<string, unknown> = {
    type: payload.type,
    format: payload.format || 'csv',
  }
  if (payload.filters) {
    const cleanFilters: Record<string, string> = {}
    if (payload.filters.branchId && payload.filters.branchId !== 'all') {
      cleanFilters.branchId = payload.filters.branchId
    }
    if (payload.filters.range) cleanFilters.range = payload.filters.range
    if (payload.filters.range === 'custom') {
      if (payload.filters.dateFrom) cleanFilters.dateFrom = payload.filters.dateFrom
      if (payload.filters.dateTo) cleanFilters.dateTo = payload.filters.dateTo
    }
    if (Object.keys(cleanFilters).length > 0) body.filters = cleanFilters
  }
  if (payload.columns && payload.columns.length > 0) body.columns = payload.columns
  const res = await apiRequest<ApiSuccessEnvelope<LiveExportJob>>(
    `/businesses/${encodeURIComponent(businessId)}/exports`,
    { method: 'POST', token, body },
  )
  return unwrapEnvelope(res)
}

export async function getBusinessExport(
  token: string,
  businessId: string,
  exportId: string,
  signal?: AbortSignal,
): Promise<LiveExportJob> {
  const res = await apiRequest<ApiSuccessEnvelope<LiveExportJob>>(
    `/businesses/${encodeURIComponent(businessId)}/exports/${encodeURIComponent(exportId)}`,
    { method: 'GET', token, signal },
  )
  return unwrapEnvelope(res)
}

export async function deleteBusinessExport(
  token: string,
  businessId: string,
  exportId: string,
): Promise<void> {
  await apiRequest<unknown>(
    `/businesses/${encodeURIComponent(businessId)}/exports/${encodeURIComponent(exportId)}`,
    { method: 'DELETE', token },
  )
}

export async function downloadBusinessExport(
  token: string,
  businessId: string,
  exportId: string,
  fallbackFileName?: string | null,
): Promise<void> {
  const url = `${getApiBaseUrl()}/businesses/${encodeURIComponent(businessId)}/exports/${encodeURIComponent(exportId)}/download`
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/csv',
    },
  })
  if (!response.ok) {
    let message = `Could not download export (${response.status}).`
    let code = 'EXPORT_DOWNLOAD_FAILED'
    try {
      const json = (await response.json()) as {
        error?: { code?: string; message?: string }
      }
      if (json?.error?.message) message = json.error.message
      if (json?.error?.code) code = json.error.code
    } catch {
      // ignore non-JSON
    }
    throw new ApiError(message, response.status, code)
  }

  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') || ''
  const nameMatch = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i)
  const fileName =
    (nameMatch?.[1] ? decodeURIComponent(nameMatch[1].replace(/"/g, '')) : null) ||
    fallbackFileName ||
    `export_${exportId}.csv`

  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2_000)
}
