import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SecurityAlertSeverity, SecurityAlertStatus } from '../data/platformAdvanced'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon, ShieldCheckIcon } from '../../../shared/ui/icons'

export function PlatformSecurityPage() {
  const {
    securityAlerts,
    platformUsers,
    platformTerminals,
    platformTransactions,
    updateSecurityAlertStatus,
  } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | SecurityAlertStatus>('All')
  const [severityFilter, setSeverityFilter] = useState<'All' | SecurityAlertSeverity>('All')
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return securityAlerts.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false
      if (severityFilter !== 'All' && a.severity !== severityFilter) return false
      return true
    })
  }, [securityAlerts, statusFilter, severityFilter])

  const openAlerts = securityAlerts.filter((a) => a.status === 'Open' || a.status === 'Investigating')
  const flaggedTxCount = platformTransactions.filter((t) => t.status === 'Flagged').length
  const revokedTerminals = platformTerminals.filter((t) => t.status === 'Revoked').length
  const mfaUsers = platformUsers.filter((u) => u.mfaEnabled).length
  const mfaScore = platformUsers.length ? Math.round((mfaUsers / platformUsers.length) * 100) : 100

  const mfaByRole = useMemo(() => {
    const roles = ['Business Owner', 'Sales Person', 'Cashier'] as const
    return roles.map((role) => {
      const members = platformUsers.filter((u) => u.role === role)
      const enabled = members.filter((u) => u.mfaEnabled).length
      const pct = members.length ? Math.round((enabled / members.length) * 100) : 100
      return { role, enabled, total: members.length, pct }
    })
  }, [platformUsers])

  const severityPill = (sev: SecurityAlertSeverity) => {
    if (sev === 'Critical') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    if (sev === 'High') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  }

  const statusPill = (st: SecurityAlertStatus) => {
    if (st === 'Resolved') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Investigating') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Open') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const handleExport = () => {
    downloadCsvFile(`platform_security_incidents_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Category', 'Severity', 'Status', 'Company', 'Actor', 'Summary', 'Detected At'],
      ...filtered.map((a) => [
        a.id,
        a.category,
        a.severity,
        a.status,
        a.businessName,
        a.actorName,
        a.summary,
        a.detectedAt,
      ]),
    ])
    setNotice(`Exported ${filtered.length} security incident records to CSV.`)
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
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            openAlerts.length > 0 ? 'border-amber-200/80 bg-amber-50/35' : 'border-emerald-200/80 bg-emerald-50/35'
          }`}
        >
          <p className="text-sm font-bold text-black">Active Alerts</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              openAlerts.length > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {openAlerts.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Open or under investigation</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Flagged Transactions</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {flaggedTxCount}
          </p>
          <Link to="/platform/transactions" className="mt-1 inline-block text-xs font-semibold text-primary hover:underline">
            Review transactions &rarr;
          </Link>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Platform MFA Coverage</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {mfaScore}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {mfaUsers} / {platformUsers.length} accounts protected
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Revoked Terminals</p>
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
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
              </select>
              <select
                aria-label="Filter alerts by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | SecurityAlertStatus)}
                className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Investigating">Investigating</option>
                <option value="Resolved">Resolved</option>
                <option value="Dismissed">Dismissed</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-divider/60">
            {filtered.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">No alerts match the selected filters.</p>
            ) : (
              filtered.map((alert) => (
                <div key={alert.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-app/30 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-ink">{alert.id}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${severityPill(alert.severity)}`}>
                        {alert.severity}
                      </span>
                      <span className="text-xs font-semibold text-ink">{alert.category}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(alert.status)}`}>
                        {alert.status}
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-muted">{alert.detectedAt}</span>
                  </div>

                  <p className="text-xs sm:text-sm text-ink">{alert.summary}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <div className="text-ink-muted">
                      Company:{' '}
                      <Link
                        to={`/platform/businesses/${alert.businessId}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {alert.businessName}
                      </Link>{' '}
                      · Actor: <span className="text-ink">{alert.actorName}</span>
                    </div>

                    {(alert.status === 'Open' || alert.status === 'Investigating') && (
                      <div className="flex items-center gap-2">
                        {alert.status === 'Open' && (
                          <button
                            type="button"
                            onClick={() => {
                              updateSecurityAlertStatus(alert.id, 'Investigating', 'Assigned to Super Admin security review')
                              setNotice(`Marked ${alert.id} as Investigating.`)
                            }}
                            className="inline-flex items-center h-7 rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer"
                          >
                            Investigate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            updateSecurityAlertStatus(alert.id, 'Resolved', 'Verified & resolved by Super Admin')
                            setNotice(`Resolved security alert ${alert.id}.`)
                          }}
                          className="inline-flex items-center h-7 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSecurityAlertStatus(alert.id, 'Dismissed', 'Dismissed as false positive')
                            setNotice(`Dismissed alert ${alert.id}.`)
                          }}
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
    </div>
  )
}

export default PlatformSecurityPage
