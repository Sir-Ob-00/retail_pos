import { ApiError, apiRequest, getApiBaseUrl, unwrapEnvelope } from '../../../shared/api/httpClient'
import { buildQuery, compact, type Envelope } from '../../../shared/api/apiHelpers'
import type { PlatformAuditEvent } from './platformAuditApi'

// ---------- Overview ----------

export interface PlatformDashboard {
  asOf: string
  currency: string
  businesses: { total: number; active: number; suspended: number; closed: number; newThisMonth: number }
  /** Counts per subscription state plus `trialsEndingSoon`. */
  subscriptions: Record<string, number>
  revenue: { mrrMinor: number; arrMinor: number }
  invoices: { unpaid: number; unpaidMinor: number; overdue: number; overdueMinor: number }
  securityAlerts: { open: number; high: number; medium: number; low: number }
  terminals: { active: number; online: number; offline: number; silentOver24Hours: number }
  recentActivity: PlatformAuditEvent[]
}

export interface PlatformReportMonth {
  month: string
  businessesAtStart: number
  joined: number
  left: number
  businessesAtEnd: number
  churnPercent: number
  payments: number
  receivedMinor: number
}

export interface PlatformReport {
  asOf: string
  currency: string
  timezone: string
  monthFrom: string
  monthTo: string
  now: {
    activeBusinesses: number
    payingBusinesses: number
    mrrMinor: number
    arrMinor: number
    averageMrrPerPayingMinor: number
  }
  months: PlatformReportMonth[]
  plans: Array<{
    plan: { id: string; code: string; name: string } | null
    businesses: number
    sharePercent: number
    mrrMinor: number
  }>
  subscriptionStates: Partial<
    Record<'trialing' | 'active' | 'past_due' | 'grace_period' | 'suspended' | 'cancelled', number>
  >
  countries: Array<{ country: string | null; businesses: number; sharePercent: number; mrrMinor: number }>
}

export async function getPlatformDashboard(token: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<PlatformDashboard>>('/superadmin/dashboard', { token, signal })
  return unwrapEnvelope(res)
}

export async function getPlatformReport(token: string, months = 12, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<PlatformReport>>(
    `/superadmin/reports${buildQuery({ months: Math.min(36, Math.max(1, Math.trunc(months))) })}`,
    { token, signal },
  )
  return unwrapEnvelope(res)
}

/** Downloads the platform report as CSV (format=csv) and saves it in the browser. */
export async function downloadPlatformReportCsv(token: string, months = 12): Promise<void> {
  const url = `${getApiBaseUrl()}/superadmin/reports${buildQuery({ months, format: 'csv' })}`
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/csv' },
      credentials: 'include',
    })
  } catch {
    throw new ApiError('Unable to download the report. Check your connection.', 0, 'NETWORK_ERROR', {
      retryable: true,
    })
  }
  if (!response.ok) {
    throw new ApiError(`Could not download the report (${response.status}).`, response.status)
  }
  const blob = await response.blob()
  const href = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = `platform-report-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(href)
}

// ---------- System ----------

export interface ServiceHealth {
  status: 'ok' | 'degraded'
  asOf: string
  service: { environment: string; uptimeSeconds: number; memoryMb: number; nodeVersion: string }
  database: { status: 'ok' | 'down'; latencyMs: number | null }
  jobs: Array<{ name: string; status: 'ok' | 'failed'; lastRunAt: string; rows: number | null }>
  integrations: { email: boolean; push: boolean; imageUploads: boolean }
  tillUploadsLastHour: { accepted: number; reviewRequired: number; rejected: number } | null
}

export interface PlatformSettings {
  graceDays: number
  minimumTillVersion: string | null
  latestTillVersion: string | null
  minimumWebVersion: string | null
  maintenanceMessage: string | null
  version: number
}

export interface GlobalPosConfig {
  receipt: {
    footer: string | null
    taxLabel: string
    showBranchAddress: boolean
    showCashierName: boolean
    showBarcode: boolean
    autoPrintOnComplete: boolean
  }
  posCheckout: {
    allowCashierDiscounts: boolean
    maxCashierDiscountPercent: number
    requireManagerVoidApproval: boolean
    requireOpeningFloat: boolean
    idleLockMinutes: number
  }
  version: number
}

export async function getServiceHealth(token: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<ServiceHealth>>('/superadmin/service-health', { token, signal })
  return unwrapEnvelope(res)
}

export async function getPlatformSettings(token: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<{ settings: PlatformSettings; globalPosConfig: GlobalPosConfig }>>(
    '/superadmin/settings',
    { token, signal },
  )
  return unwrapEnvelope(res)
}

export async function updatePlatformSettings(
  token: string,
  version: number,
  payload: Partial<Omit<PlatformSettings, 'version'>> & { reason: string },
) {
  const res = await apiRequest<Envelope<PlatformSettings>>('/superadmin/settings', {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: compact({ ...payload, reason: payload.reason.trim() }),
  })
  return unwrapEnvelope(res)
}

export async function updateGlobalPosConfig(
  token: string,
  version: number,
  payload: {
    reason: string
    receipt?: Partial<GlobalPosConfig['receipt']>
    posCheckout?: Partial<GlobalPosConfig['posCheckout']>
  },
) {
  const res = await apiRequest<Envelope<GlobalPosConfig>>('/superadmin/global-pos-config', {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: compact({ reason: payload.reason.trim(), receipt: payload.receipt, posCheckout: payload.posCheckout }),
  })
  return unwrapEnvelope(res)
}
