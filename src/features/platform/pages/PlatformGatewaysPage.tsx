import { useState } from 'react'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformGatewaysPage() {
  const { paymentGateways, togglePaymentGateway } = useWorkspaceData()
  const [notice, setNotice] = useState<string | null>(null)

  const activeCount = paymentGateways.filter((g) => g.enabled).length
  const totalMonthlyVolume = paymentGateways.reduce((s, g) => s + g.monthlyVolume, 0)
  const avgSuccessRate =
    paymentGateways.length > 0
      ? (paymentGateways.reduce((s, g) => s + g.successRate, 0) / paymentGateways.length).toFixed(1)
      : '100.0'

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Payment Gateways &amp; Rails
        </h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Manage platform payment providers, Ghana Mobile Money &amp; card rails, processing fees, and settlement SLA
        </p>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Active Rails</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {activeCount} / {paymentGateways.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Enabled across merchants</p>
        </div>

        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">30-Day Processed</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(totalMonthlyVolume)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Across all POS payment channels</p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Avg Success Rate</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {avgSuccessRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted">Gateway authorization health</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Webhook Delivery</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700">
            Healthy
          </p>
          <p className="mt-1 text-xs text-ink-muted">All callbacks verified</p>
        </div>
      </div>

      {/* Gateway Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {paymentGateways.map((gw) => (
          <div
            key={gw.id}
            className="rounded-xl border border-divider bg-surface p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">{gw.name}</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {gw.provider} · {gw.channels}
                </p>
              </div>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                  gw.enabled
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-app text-ink-muted border border-divider'
                }`}
              >
                {gw.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg bg-app/70 p-3 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Fee</p>
                <p className="font-semibold text-ink tabular-nums mt-0.5">{gw.feePercent}%</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Success</p>
                <p className="font-semibold text-emerald-700 tabular-nums mt-0.5">{gw.successRate}%</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Latency</p>
                <p className="font-semibold text-ink tabular-nums mt-0.5">{gw.avgLatencyMs} ms</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Settlement</p>
                <p className="font-semibold text-ink mt-0.5">{gw.settlementCycle}</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-divider/60">
              <div className="text-xs">
                <span className="text-ink-muted">30-Day Volume: </span>
                <strong className="text-ink tabular-nums">GHS {formatMoney(gw.monthlyVolume)}</strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  togglePaymentGateway(gw.id)
                  setNotice(`${gw.enabled ? 'Disabled' : 'Enabled'} ${gw.name} across the POS platform.`)
                }}
                className={`inline-flex items-center h-8 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                  gw.enabled
                    ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {gw.enabled ? 'Disable Rail' : 'Enable Rail'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default PlatformGatewaysPage
