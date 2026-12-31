import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatDateTime, formatMoney, fromMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { downloadPlatformReportCsv, getPlatformReport, type PlatformReport } from '../api/platformSystemApi'

type ReportPeriod = 3 | 6 | 12 | 24

const STATE_LABELS: Record<string, string> = {
  trialing: 'Trial',
  active: 'Active',
  past_due: 'Past due',
  grace_period: 'Grace period',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
}

export function PlatformReportsPage() {
  const { session } = useAuth()
  const token = session?.token || ''
  const [period, setPeriod] = useState<ReportPeriod>(12)
  const [report, setReport] = useState<PlatformReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setError(null)
      await getPlatformReport(token, period, controller.signal)
        .then(setReport)
        .catch((cause) => {
          if (!controller.signal.aborted) setError(extractErrorMessage(cause, 'Unable to load the platform report.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [token, period])

  const handleExport = async () => {
    try {
      await downloadPlatformReportCsv(token, period)
      setNotice(`Downloaded the ${period}-month platform report.`)
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Could not download the report.'))
    }
  }

  const currency = report?.currency || 'GHS'
  const months = (report?.months ?? []).map((m) => ({
    ...m,
    received: fromMinor(m.receivedMinor),
  }))
  const totalReceived = months.reduce((s, m) => s + m.received, 0)
  const joined = months.reduce((s, m) => s + m.joined, 0)
  const left = months.reduce((s, m) => s + m.left, 0)
  const states = Object.entries(report?.subscriptionStates ?? {})

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Platform Reports
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Recurring revenue, growth and churn, plan mix and geography
            {report?.asOf ? ` · as of ${formatDateTime(report.asOf)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Report period"
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value) as ReportPeriod)}
            className="h-9 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
          >
            <option value={3}>Last 3 months</option>
            <option value={6}>Last 6 months</option>
            <option value={12}>Last 12 months</option>
            <option value={24}>Last 24 months</option>
          </select>
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {loading && !report ? (
        <div className="py-16 text-center text-sm text-ink-muted">Loading report…</div>
      ) : report ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
              <p className="text-sm font-bold text-black">Monthly Recurring Revenue</p>
              <p className="mt-2 font-heading text-xl font-extrabold text-primary tabular-nums truncate">
                {currency} {formatMoney(fromMinor(report.now.mrrMinor))}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums truncate">
                ARR {currency} {formatMoney(fromMinor(report.now.arrMinor))}
              </p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
              <p className="text-sm font-bold text-black">Paying Businesses</p>
              <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
                {report.now.payingBusinesses}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                of {report.now.activeBusinesses} active
              </p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
              <p className="text-sm font-bold text-black">Average MRR per Payer</p>
              <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums truncate">
                {currency} {formatMoney(fromMinor(report.now.averageMrrPerPayingMinor))}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Per paying business</p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
              <p className="text-sm font-bold text-black">Received in Period</p>
              <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums truncate">
                {currency} {formatMoney(totalReceived)}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                +{joined} joined · −{left} left
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-4">Payments Received</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={months} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-divider, #e5e7eb)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={60} />
                    <Tooltip formatter={(v) => `${currency} ${formatMoney(Number(v))}`} />
                    <Area
                      type="monotone"
                      dataKey="received"
                      stroke="var(--color-primary, #4f46e5)"
                      fill="var(--color-primary, #4f46e5)"
                      fillOpacity={0.15}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-4">Growth &amp; Churn</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={months} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-divider, #e5e7eb)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={40} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="joined" name="Joined" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="left" name="Left" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="rounded-xl border border-divider bg-surface overflow-hidden lg:col-span-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black px-4 py-3 border-b border-divider">
                Plan Mix
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-3 py-2.5 text-right">Businesses</th>
                      <th className="px-3 py-2.5 text-right">Share</th>
                      <th className="px-4 py-2.5 text-right">MRR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {report.plans.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                          No plans yet.
                        </td>
                      </tr>
                    )}
                    {report.plans.map((row, idx) => (
                      <tr key={row.plan?.id || `none-${idx}`}>
                        <td className="px-4 py-2.5 font-semibold text-ink">{row.plan?.name || 'No plan'}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{row.businesses}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{row.sharePercent}%</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {currency} {formatMoney(fromMinor(row.mrrMinor))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">Subscription States</h2>
              <ul className="space-y-2 text-xs">
                {states.map(([state, count]) => (
                  <li key={state} className="flex items-center justify-between">
                    <span className="text-ink">{STATE_LABELS[state] || state}</span>
                    <span className="font-semibold text-ink tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black px-4 py-3 border-b border-divider">
              Businesses by Country
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5">Country</th>
                    <th className="px-3 py-2.5 text-right">Businesses</th>
                    <th className="px-3 py-2.5 text-right">Share</th>
                    <th className="px-4 py-2.5 text-right">MRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {report.countries.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                        No businesses yet.
                      </td>
                    </tr>
                  )}
                  {report.countries.map((row, idx) => (
                    <tr key={row.country || `unknown-${idx}`}>
                      <td className="px-4 py-2.5 font-semibold text-ink">{row.country || 'Not set'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.businesses}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.sharePercent}%</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {currency} {formatMoney(fromMinor(row.mrrMinor))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}

export default PlatformReportsPage
