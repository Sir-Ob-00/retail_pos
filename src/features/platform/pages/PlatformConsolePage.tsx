import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatDateTime, formatMoney, fromMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon, PaletteIcon, PlusIcon, ReceiptIcon, RefreshCwIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  downloadPlatformReportCsv,
  getPlatformDashboard,
  getPlatformReport,
  getPlatformSettings,
  getServiceHealth,
  type PlatformDashboard,
  type PlatformReport,
  type ServiceHealth,
} from '../api/platformSystemApi'

const SUBSCRIPTION_STATE_LABELS: Record<string, string> = {
  trialing: 'Trial',
  active: 'Active',
  past_due: 'Past due',
  grace_period: 'Grace period',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
}

function KpiCard({
  to,
  title,
  value,
  sub,
  tone = 'text-ink',
}: {
  to: string
  title: string
  value: string | number
  sub: string
  tone?: string
}) {
  return (
    <Link
      to={to}
      className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0 hover:border-primary/40 transition"
    >
      <p className="text-sm sm:text-base font-bold text-black">{title}</p>
      <p className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums truncate ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-ink-muted tabular-nums truncate">{sub}</p>
    </Link>
  )
}

function activityLabel(event: Record<string, unknown>): string {
  const action = String(event.action || 'event')
  return action
    .toLowerCase()
    .split('_')
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ')
}

export function PlatformConsolePage() {
  const { session } = useAuth()
  const token = session?.token || ''

  const [dashboard, setDashboard] = useState<PlatformDashboard | null>(null)
  const [report, setReport] = useState<PlatformReport | null>(null)
  const [health, setHealth] = useState<ServiceHealth | null>(null)
  const [maintenance, setMaintenance] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setError(null)
      try {
        const [dash, rep, svc, settings] = await Promise.allSettled([
          getPlatformDashboard(token, controller.signal),
          getPlatformReport(token, 6, controller.signal),
          getServiceHealth(token, controller.signal),
          getPlatformSettings(token, controller.signal),
        ])
        if (controller.signal.aborted) return
        if (dash.status === 'rejected') throw dash.reason
        setDashboard(dash.value)
        setReport(rep.status === 'fulfilled' ? rep.value : null)
        setHealth(svc.status === 'fulfilled' ? svc.value : null)
        setMaintenance(settings.status === 'fulfilled' ? settings.value.settings.maintenanceMessage : null)
      } catch (cause) {
        if (!controller.signal.aborted) setError(extractErrorMessage(cause, 'Unable to load the platform overview.'))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, refreshTick])

  const handleExport = useCallback(async () => {
    try {
      await downloadPlatformReportCsv(token, 12)
      setNotice('Downloaded the 12-month platform report.')
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Could not download the report.'))
    }
  }, [token])

  const currency = dashboard?.currency || report?.currency || 'GHS'
  const revenueTrend = (report?.months ?? []).map((m) => ({
    month: m.month,
    received: fromMinor(m.receivedMinor),
    joined: m.joined,
  }))
  const subscriptionStates = Object.entries(dashboard?.subscriptions ?? {}).filter(
    ([key]) => key !== 'trialsEndingSoon',
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Super Admin Overview
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            SaaS revenue, tenant health, billing collections, and platform infrastructure
            {dashboard?.asOf ? ` · as of ${formatDateTime(dashboard.asOf)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/platform/system?tab=theme"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            <PaletteIcon className="h-3.5 w-3.5 text-primary" />
            <span>Custom UI Design</span>
          </Link>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/invoices/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            <ReceiptIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Issue Invoice</span>
          </Link>
          <Link
            to="/platform/businesses/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Onboard Company</span>
          </Link>
        </div>
      </div>

      {maintenance?.trim() && (
        <Alert variant="warning" className="text-sm">
          <strong>Maintenance Notice Active:</strong> {maintenance}
        </Alert>
      )}

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {loading && !dashboard ? (
        <div className="py-16 text-center text-sm text-ink-muted">Loading platform overview…</div>
      ) : dashboard ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              to="/platform/companies"
              title="Total Companies"
              value={dashboard.businesses.total}
              sub={`${dashboard.businesses.active} active · ${dashboard.businesses.suspended} suspended · ${dashboard.businesses.newThisMonth} new this month`}
            />
            <KpiCard
              to="/platform/subscriptions"
              title="Monthly Revenue"
              tone="text-primary"
              value={`${currency} ${formatMoney(fromMinor(dashboard.revenue.mrrMinor))}`}
              sub={`Yearly ${currency} ${formatMoney(fromMinor(dashboard.revenue.arrMinor))}`}
            />
            <KpiCard
              to="/platform/transactions"
              title="Unpaid Balance"
              tone={dashboard.invoices.overdue > 0 ? 'text-amber-800' : 'text-ink'}
              value={`${currency} ${formatMoney(fromMinor(dashboard.invoices.unpaidMinor))}`}
              sub={`${dashboard.invoices.unpaid} unpaid · ${dashboard.invoices.overdue} overdue (${currency} ${formatMoney(fromMinor(dashboard.invoices.overdueMinor))})`}
            />
            <KpiCard
              to="/platform/security"
              title="Security Alerts"
              tone={dashboard.securityAlerts.high > 0 ? 'text-rose-700' : 'text-ink'}
              value={dashboard.securityAlerts.open}
              sub={`${dashboard.securityAlerts.high} high · ${dashboard.securityAlerts.medium} medium · ${dashboard.securityAlerts.low} low`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Revenue trend */}
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">Payments Received</h2>
                <Link to="/platform/reports" className="text-xs font-semibold text-primary hover:underline">
                  Full report
                </Link>
              </div>
              {revenueTrend.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted">No report data yet.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueTrend} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-divider, #e5e7eb)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} width={60} />
                      <Tooltip formatter={(v) => `${currency} ${formatMoney(Number(v))}`} />
                      <Bar dataKey="received" fill="var(--color-primary, #4f46e5)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Subscriptions */}
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">Subscriptions</h2>
                <span className="text-xs text-ink-muted">
                  {dashboard.subscriptions.trialsEndingSoon ?? 0} trial
                  {(dashboard.subscriptions.trialsEndingSoon ?? 0) === 1 ? '' : 's'} ending within 7 days
                </span>
              </div>
              <ul className="space-y-2.5">
                {subscriptionStates.length === 0 && <li className="text-sm text-ink-muted">No subscriptions yet.</li>}
                {subscriptionStates.map(([state, count]) => {
                  const total = subscriptionStates.reduce((s, [, c]) => s + c, 0) || 1
                  const pct = Math.round((count / total) * 100)
                  return (
                    <li key={state} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">{SUBSCRIPTION_STATE_LABELS[state] || state}</span>
                        <span className="font-semibold text-ink tabular-nums">
                          {count} · {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* Terminals */}
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">Till Fleet</h2>
                <Link to="/platform/terminals" className="text-xs font-semibold text-primary hover:underline">
                  View terminals
                </Link>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {(
                  [
                    ['Active', dashboard.terminals.active, 'text-ink'],
                    ['Online', dashboard.terminals.online, 'text-emerald-700'],
                    ['Offline', dashboard.terminals.offline, 'text-amber-800'],
                    ['Silent > 24 h', dashboard.terminals.silentOver24Hours, 'text-rose-700'],
                  ] as const
                ).map(([label, value, tone]) => (
                  <div key={label} className="rounded-lg border border-divider/70 bg-app/40 p-3">
                    <dt className="text-xs text-ink-muted">{label}</dt>
                    <dd className={`mt-0.5 font-heading text-lg font-extrabold tabular-nums ${tone}`}>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Service health */}
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">Service Health</h2>
                {health && (
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      health.status === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                        : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                    }`}
                  >
                    {health.status === 'ok' ? 'Operational' : 'Degraded'}
                  </span>
                )}
              </div>
              {!health ? (
                <p className="text-sm text-ink-muted">Service health is unavailable.</p>
              ) : (
                <ul className="divide-y divide-divider/60 text-xs">
                  <li className="flex items-center justify-between py-2">
                    <span className="font-medium text-ink">Database</span>
                    <span className="tabular-nums text-ink-muted">
                      {health.database.status === 'ok' ? 'OK' : 'Down'}
                      {health.database.latencyMs !== null ? ` · ${health.database.latencyMs} ms` : ''}
                    </span>
                  </li>
                  {health.jobs.map((job) => (
                    <li key={job.name} className="flex items-center justify-between py-2">
                      <span className="font-medium text-ink">{job.name}</span>
                      <span className={job.status === 'ok' ? 'text-emerald-700' : 'text-rose-700'}>
                        {job.status === 'ok' ? 'OK' : 'Failed'} · {formatDateTime(job.lastRunAt)}
                      </span>
                    </li>
                  ))}
                  {health.tillUploadsLastHour && (
                    <li className="flex items-center justify-between py-2">
                      <span className="font-medium text-ink">Till uploads (last hour)</span>
                      <span className="tabular-nums text-ink-muted">
                        {health.tillUploadsLastHour.accepted} accepted ·{' '}
                        {health.tillUploadsLastHour.reviewRequired} review · {health.tillUploadsLastHour.rejected}{' '}
                        rejected
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          {/* Recent activity */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">Recent Platform Activity</h2>
              <Link to="/platform/security#audit" className="text-xs font-semibold text-primary hover:underline">
                Audit log
              </Link>
            </div>
            {dashboard.recentActivity.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">No recent activity.</p>
            ) : (
              <ul className="divide-y divide-divider/60">
                {dashboard.recentActivity.map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink truncate">{activityLabel(event)}</p>
                      <p className="text-ink-muted truncate">
                        {event.actor?.fullName || event.actor?.email || 'System'}
                        {event.businessName ? ` · ${event.businessName}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-ink-muted tabular-nums">
                      {formatDateTime(event.createdAt || event.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

export default PlatformConsolePage
