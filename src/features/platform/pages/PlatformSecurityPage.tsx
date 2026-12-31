import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages } from '../../../shared/hooks/useAllPages'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { formatDateTime } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon, ShieldCheckIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { ROLE_LABELS } from '../../auth/lib/permissions'
import {
  listSecurityAlerts,
  updateSecurityAlert,
  type PlatformSecurityAlert,
  type SecurityAlertSeverity,
  type SecurityAlertStatus,
} from '../api/platformSecurityApi'
import { listPlatformUsers } from '../api/platformUsersApi'
import { listTerminals } from '../api/platformTerminalsApi'
import { PlatformAuditEventsView } from '../components/PlatformAuditEventsView'

const SEVERITY_LABEL: Record<SecurityAlertSeverity, string> = { high: 'High', medium: 'Medium', low: 'Low' }
const STATUS_LABEL: Record<SecurityAlertStatus, string> = {
  open: 'Open',
  investigating: 'Investigating',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}

function kindLabel(kind: string): string {
  const text = kind.replace(/[_.]+/g, ' ').trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Alert'
}

export function PlatformSecurityPage() {
  const { session } = useAuth()
  const token = session?.token || ''

  const [statusFilter, setStatusFilter] = useState<'All' | SecurityAlertStatus>('All')
  const [severityFilter, setSeverityFilter] = useState<'All' | SecurityAlertSeverity>('All')
  const [notice, setNotice] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const alertsState = useAllPages<PlatformSecurityAlert>(
    token ? `alerts:${statusFilter}:${severityFilter}` : null,
    (cursor, signal) =>
      listSecurityAlerts(token, {
        status: statusFilter === 'All' ? undefined : statusFilter,
        severity: severityFilter === 'All' ? undefined : severityFilter,
        cursor,
        limit: 100,
        signal,
      }),
    'Unable to load security alerts.',
    5,
  )
  const filtered = alertsState.items

  const openAlertsState = useAllPages<PlatformSecurityAlert>(
    token ? 'alerts:open-count' : null,
    (cursor, signal) => listSecurityAlerts(token, { status: 'open', cursor, limit: 100, signal }),
    'Unable to count open alerts.',
    3,
  )
  const usersState = useAllPages(
    token ? 'users:mfa' : null,
    (cursor, signal) => listPlatformUsers(token, { cursor, limit: 100, signal }),
    'Unable to load users.',
    5,
  )
  const revokedState = useAllPages(
    token ? 'terminals:revoked' : null,
    (cursor, signal) => listTerminals(token, { status: 'revoked', cursor, limit: 100, signal }),
    'Unable to load terminals.',
    3,
  )

  const platformUsers = usersState.items
  const openCount = openAlertsState.items.length
  const highOpen = openAlertsState.items.filter((a) => a.severity === 'high').length
  const revokedTerminals = revokedState.items.length
  const mfaUsers = platformUsers.filter((u) => u.mfaEnabled).length
  const mfaScore = platformUsers.length ? Math.round((mfaUsers / platformUsers.length) * 100) : 100

  const mfaByRole = useMemo(() => {
    const roles = ['business_owner', 'branch_manager', 'sales_person', 'stockkeeper', 'cashier'] as const
    return roles
      .map((role) => {
        const members = platformUsers.filter((u) => u.memberships?.some((m) => m.role === role))
        const enabled = members.filter((u) => u.mfaEnabled).length
        const pct = members.length ? Math.round((enabled / members.length) * 100) : 100
        return { role: ROLE_LABELS[role] || role, enabled, total: members.length, pct }
      })
      .filter((row) => row.total > 0)
  }, [platformUsers])

  const severityPill = (sev: SecurityAlertSeverity) => {
    if (sev === 'high') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    if (sev === 'medium') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  }

  const statusPill = (st: SecurityAlertStatus) => {
    if (st === 'resolved') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'investigating') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'open') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const moveAlert = async (
    alert: PlatformSecurityAlert,
    status: Exclude<SecurityAlertStatus, 'open'>,
    note: string,
  ) => {
    setBusyId(alert.id)
    try {
      await updateSecurityAlert(token, alert.id, alert.version, { status, note })
      setNotice({ variant: 'success', text: `Marked "${alert.title}" as ${STATUS_LABEL[status]}.` })
      alertsState.reload()
      openAlertsState.reload()
    } catch (cause) {
      setNotice({ variant: 'danger', text: extractErrorMessage(cause, 'Could not update the alert.') })
    } finally {
      setBusyId(null)
    }
  }

  const handleExport = () => {
    downloadCsvFile(`platform_security_incidents_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Kind', 'Severity', 'Status', 'Company', 'User', 'Title', 'Occurrences', 'First Seen', 'Last Seen'],
      ...filtered.map((a) => [
        a.id,
        a.kind,
        SEVERITY_LABEL[a.severity],
        STATUS_LABEL[a.status],
        a.business?.name || '',
        a.user?.fullName || a.user?.email || '',
        a.title,
        a.occurrences,
        a.firstSeenAt,
        a.lastSeenAt,
      ]),
    ])
    setNotice({ variant: 'success', text: `Exported ${filtered.length} security incident records to CSV.` })
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Security &amp; Fraud Center
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Detect abnormal discounts, excessive refunds, login anomalies, and enforce platform MFA compliance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/audit"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            <ShieldCheckIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Full Audit Trail</span>
          </Link>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.text}
        </Alert>
      )}

      {alertsState.error && (
        <Alert variant="danger" className="text-sm">
          <span>{alertsState.error}</span>{' '}
          <button type="button" onClick={alertsState.reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Alerts</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              openCount > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {openCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Open right now</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">High Severity</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${highOpen > 0 ? 'text-rose-700' : 'text-ink'}`}
          >
            {highOpen}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Open high-severity alerts</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">MFA</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {mfaScore}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {mfaUsers} / {platformUsers.length} protected
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Revoked</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {revokedTerminals}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Blocked device certificates</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Alerts Table */}
        <section className="lg:col-span-8 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Fraud &amp; Security Alerts ({filtered.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter alerts by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as 'All' | SecurityAlertSeverity)}
                className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Severities</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                aria-label="Filter alerts by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | SecurityAlertStatus)}
                className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-divider/60">
            {filtered.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">
                {alertsState.loading ? 'Loading alerts…' : 'No alerts match the selected filters.'}
              </p>
            ) : (
              filtered.map((alert) => (
                <div key={alert.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-app/30 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${severityPill(alert.severity)}`}>
                        {SEVERITY_LABEL[alert.severity]}
                      </span>
                      <span className="text-xs font-semibold text-ink">{kindLabel(alert.kind)}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(alert.status)}`}>
                        {STATUS_LABEL[alert.status]}
                      </span>
                      {alert.occurrences > 1 && (
                        <span className="text-[11px] text-ink-muted tabular-nums">×{alert.occurrences}</span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-muted">{formatDateTime(alert.lastSeenAt)}</span>
                  </div>

                  <p className="text-xs sm:text-sm text-ink">{alert.title}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <div className="text-ink-muted">
                      {alert.business ? (
                        <>
                          Company:{' '}
                          <Link
                            to={`/platform/businesses/${alert.business.id}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {alert.business.name}
                          </Link>
                        </>
                      ) : (
                        'Platform-wide'
                      )}
                      {alert.user && (
                        <>
                          {' '}
                          · User: <span className="text-ink">{alert.user.fullName || alert.user.email}</span>
                        </>
                      )}
                      {alert.ipAddress && <> · IP {alert.ipAddress}</>}
                    </div>

                    {(alert.status === 'open' || alert.status === 'investigating') && (
                      <div className="flex items-center gap-2">
                        {alert.status === 'open' && (
                          <button
                            type="button"
                            disabled={busyId === alert.id}
                            onClick={() =>
                              void moveAlert(alert, 'investigating', 'Assigned to Super Admin security review')
                            }
                            className="inline-flex items-center h-7 rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                          >
                            Investigate
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === alert.id}
                          onClick={() => void moveAlert(alert, 'resolved', 'Verified & resolved by Super Admin')}
                          className="inline-flex items-center h-7 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === alert.id}
                          onClick={() => void moveAlert(alert, 'dismissed', 'Dismissed as false positive')}
                          className="inline-flex items-center h-7 rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* MFA Posture by Role */}
        <section className="lg:col-span-4 rounded-xl border border-divider bg-surface p-5 space-y-4 self-start">
          <div>
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              MFA Compliance by Role
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              2-step verification coverage across all tenant accounts
            </p>
          </div>

          <div className="space-y-4">
            {mfaByRole.map((row) => (
              <div key={row.role} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{row.role}</span>
                  <span className="text-ink-muted tabular-nums">
                    {row.enabled}/{row.total} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-app overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      row.pct >= 80 ? 'bg-emerald-500' : row.pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-divider/70 text-xs space-y-2">
            <p className="font-semibold text-ink">Active Automated Rules</p>
            <ul className="space-y-1.5 text-ink-muted">
              <li>• Alert on manual discounts &gt; 25% (3x in 15 mins)</li>
              <li>• Alert on shift refunds &gt; 3x merchant daily avg</li>
              <li>• Auto-block revoked terminals from offline sync</li>
              <li>• Alert on 5+ consecutive failed owner logins</li>
            </ul>
          </div>
        </section>
      </div>

      <section id="audit" className="space-y-3">
        <h2 className="font-heading text-sm sm:text-base font-bold text-black">Platform Audit Log</h2>
        <PlatformAuditEventsView />
      </section>
    </div>
  )
}

export default PlatformSecurityPage
