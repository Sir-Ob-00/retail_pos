import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { DownloadIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

type ReportPeriod = '7d' | '30d' | '90d'

const PERIOD_MULTIPLIER: Record<ReportPeriod, number> = {
  '7d': 0.28,
  '30d': 1.0,
  '90d': 2.85,
}

export function PlatformReportsPage() {
  const { platformBusinesses, platformTransactions, platformInvoices } = useWorkspaceData()
  const [period, setPeriod] = useState<ReportPeriod>('30d')
  const [notice, setNotice] = useState<string | null>(null)

  const scale = PERIOD_MULTIPLIER[period]

  const baseGmv = platformTransactions
    .filter((t) => t.status === 'Completed' || t.status === 'Flagged')
    .reduce((s, t) => s + t.amount, 0)
  const scaledGmv = Math.round(baseGmv * 12 * scale)
  const totalMrr = platformBusinesses.reduce((s, b) => s + b.mrr, 0)
  const activeCompanies = platformBusinesses.filter((b) => b.status === 'Active').length
  const arpu = activeCompanies > 0 ? Math.round(totalMrr / activeCompanies) : 0
  const collectedBilling = platformInvoices
    .filter((i) => i.status === 'Paid')
    .reduce((s, i) => s + i.amount, 0)
  const refundAndFailCount = platformTransactions.filter(
    (t) => t.status === 'Refunded' || t.status === 'Failed',
  ).length
  const issueRate =
    platformTransactions.length > 0
      ? ((refundAndFailCount / platformTransactions.length) * 100).toFixed(1)
      : '0.0'

  const revenueTrendData = useMemo(() => {
    const labels =
      period === '7d'
        ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
        : period === '30d'
          ? ['Week 1', 'Week 2', 'Week 3', 'Week 4']
          : ['Oct', 'Nov', 'Dec']
    return labels.map((label, idx) => {
      const weight = 0.72 + idx * (0.35 / Math.max(1, labels.length - 1))
      return {
        label,
        gmv: Math.round((scaledGmv / labels.length) * weight),
        saas: Math.round((totalMrr * (period === '90d' ? 1 : period === '30d' ? 0.25 : 0.04)) * weight),
      }
    })
  }, [period, scaledGmv, totalMrr])

  const paymentMethodData = useMemo(() => {
    const methods: { method: string; color: string }[] = [
      { method: 'Card', color: '#1d4ed8' },
      { method: 'Mobile Money', color: '#0f766e' },
      { method: 'Bank Transfer', color: '#0284c7' },
      { method: 'Cash', color: '#475569' },
    ]
    return methods.map((m) => ({
      method: m.method,
      color: m.color,
      volume: Math.round(
        platformTransactions
          .filter((t) => t.paymentMethod === m.method && t.status !== 'Failed')
          .reduce((s, t) => s + t.amount, 0) *
          12 *
          scale,
      ),
    }))
  }, [platformTransactions, scale])

  const topMerchants = useMemo(() => {
    return platformBusinesses
      .map((biz) => {
        const bizTxs = platformTransactions.filter((t) => t.businessId === biz.id)
        const txVol = bizTxs
          .filter((t) => t.status === 'Completed' || t.status === 'Flagged')
          .reduce((s, t) => s + t.amount, 0)
        return {
          ...biz,
          txCount: Math.max(bizTxs.length * 14, biz.activeShops * 18),
          gmv: Math.round(txVol * 12 * scale),
        }
      })
      .sort((a, b) => b.gmv - a.gmv)
  }, [platformBusinesses, platformTransactions, scale])

  const handleExport = () => {
    downloadCsvFile(`platform_executive_report_${period}_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Company', 'Plan', 'Status', 'Active Shops', 'Online Tills', 'Est. Transactions', 'Est. GMV (GHS)', 'SaaS MRR (GHS)'],
      ...topMerchants.map((m) => [
        m.name,
        m.planId,
        m.status,
        m.activeShops,
        `${m.onlineTills}/${m.activeTills}`,
        m.txCount,
        m.gmv,
        m.mrr,
      ]),
    ])
    setNotice(`Exported platform executive report (${period}) to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Platform Analytics &amp; Reports
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Cross-merchant sales volume, SaaS subscription revenue, payment rails, and top performers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-divider bg-surface p-0.5">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: '90d', label: 'Quarter' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                  period === opt.id
                    ? 'bg-primary text-on-primary'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export Report CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 BI KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Platform GMV</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(scaledGmv)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Gross POS sales processed</p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">SaaS Revenue</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums truncate">
            GHS {formatMoney(collectedBilling)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            MRR GHS {formatMoney(totalMrr)}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Avg Revenue / Company</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            GHS {formatMoney(arpu)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">ARPU across {activeCompanies} active</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Refund &amp; Fail Rate</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {issueRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {refundAndFailCount} of {platformTransactions.length} sampled tx
          </p>
        </div>
      </div>

      {/* 2 Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Platform GMV Trajectory
            </h2>
            <span className="text-xs text-ink-muted">GHS sales volume</span>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrendData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gmvGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`GHS ${formatMoney(Number(v ?? 0))}`, 'GMV']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e5e7eb', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="gmv" stroke="#1d4ed8" strokeWidth={2.2} fill="url(#gmvGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Volume by Payment Method
            </h2>
            <Link to="/platform/gateways" className="text-xs font-semibold text-primary hover:underline">
              Gateways &rarr;
            </Link>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paymentMethodData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="method" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`GHS ${formatMoney(Number(v ?? 0))}`, 'Volume']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e5e7eb', fontSize: 12 }}
                />
                <Bar dataKey="volume" radius={[6, 6, 0, 0]} maxBarSize={52}>
                  {paymentMethodData.map((entry) => (
                    <Cell key={entry.method} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Performing Companies Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Top-Performing Companies
          </h2>
          <Link to="/platform/companies" className="text-xs font-semibold text-primary hover:underline">
            All companies &rarr;
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Company</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3 text-center">Branches / Tills</th>
                <th className="py-2.5 px-3 text-right">Est. Transactions</th>
                <th className="py-2.5 px-3 text-right">Period GMV</th>
                <th className="py-2.5 px-4 text-right">SaaS MRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {topMerchants.map((m) => (
                <tr key={m.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-3 px-4">
                    <Link
                      to={`/platform/businesses/${m.id}`}
                      className="font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {m.name}
                    </Link>
                    <div className="text-xs text-ink-muted">{m.ownerName} · {m.country}</div>
                  </td>
                  <td className="py-3 px-3 capitalize font-medium text-ink">{m.planId}</td>
                  <td className="py-3 px-3 text-center tabular-nums text-ink">
                    {m.activeShops} shops · {m.onlineTills}/{m.activeTills} tills
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-ink">{m.txCount}</td>
                  <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums">
                    GHS {formatMoney(m.gmv)}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-primary tabular-nums">
                    GHS {formatMoney(m.mrr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default PlatformReportsPage
