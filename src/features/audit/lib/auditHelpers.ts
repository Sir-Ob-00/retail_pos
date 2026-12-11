import type {
  AuditCategory,
  ExceptionItem,
  ExceptionStatus,
} from '../../../app/context/workspaceDataDef'

export type AuditDateRange = 'all' | 'today' | '7days' | '30days'

export const MERCHANT_AUDIT_CATEGORIES: AuditCategory[] = [
  'Catalogue',
  'Stock',
  'Sales',
  'Shifts',
  'Staff',
  'Branches',
  'Subscription',
  'Exceptions',
]

export const ALL_AUDIT_CATEGORIES: AuditCategory[] = [
  ...MERCHANT_AUDIT_CATEGORIES,
  'Platform',
]

export function formatAuditTimestamp(raw?: string): string {
  if (!raw) return 'Time unavailable'
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return 'Time unavailable'
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function isWithinDateWindow(
  raw: string | undefined,
  range: AuditDateRange,
  nowMs = Date.now(),
): boolean {
  if (range === 'all') return true
  if (!raw) return false
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return false
  const now = new Date(nowMs)
  if (range === 'today') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    return parsed >= startOfToday
  }
  const days = range === '7days' ? 7 : 30
  return parsed >= nowMs - days * 86_400_000
}

export function severityPill(sev: ExceptionItem['severity']): string {
  if (sev === 'High') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (sev === 'Medium') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function exceptionStatusPill(status: ExceptionStatus): string {
  if (status === 'Open') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (status === 'Under Review') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  if (status === 'Resolved') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function categoryBadgeClass(category: AuditCategory): string {
  if (category === 'Exceptions') return 'bg-rose-50 text-rose-800 border-rose-200/80'
  if (category === 'Stock' || category === 'Catalogue') {
    return 'bg-sky-50 text-sky-800 border-sky-200/80'
  }
  if (category === 'Sales' || category === 'Shifts') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
  }
  return 'bg-app text-ink border-divider'
}
