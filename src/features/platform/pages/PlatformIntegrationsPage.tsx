import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { PlusIcon } from '../../../shared/ui/icons'

export function PlatformIntegrationsPage() {
  const {
    apiKeys,
    webhookLogs,
    integrations,
    revokeApiKey,
    retryWebhookDelivery,
    toggleIntegration,
  } = useWorkspaceData()
  const [notice, setNotice] = useState<string | null>(null)

  const activeKeys = apiKeys.filter((k) => k.status === 'Active')
  const totalRequestsToday = apiKeys.reduce((s, k) => s + k.requestsToday, 0)
  const failedWebhooks = webhookLogs.filter((w) => w.status === 'Failed').length
  const enabledIntegrations = integrations.filter((i) => i.enabled).length

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            API Keys, Webhooks &amp; Integrations
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage merchant API credentials, rate limits, webhook delivery logs, and third-party connectors
          </p>
        </div>

        <Link
          to="/platform/integrations/keys/new"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition self-start sm:self-auto whitespace-nowrap"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Generate API Key</span>
        </Link>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Active API Keys</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {activeKeys.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Across connected merchants</p>
        </div>

        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">API Calls Today</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-primary tabular-nums">
            {totalRequestsToday.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Within rate limits</p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            failedWebhooks > 0 ? 'border-amber-200/80 bg-amber-50/35' : 'border-emerald-200/80 bg-emerald-50/35'
          }`}
        >
          <p className="text-sm font-bold text-black">Failed Webhooks</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              failedWebhooks > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {failedWebhooks}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {failedWebhooks > 0 ? 'Ready for manual retry' : 'All callbacks delivered'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Active Connectors</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {enabledIntegrations} / {integrations.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Ecosystem apps online</p>
        </div>
      </div>

      {/* API Keys Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Merchant API Keys ({apiKeys.length})
          </h2>
          <Link to="/platform/integrations/keys/new" className="text-xs font-semibold text-primary hover:underline">
            + Issue New Key
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Key Name / Prefix</th>
                <th className="py-2.5 px-3">Company</th>
                <th className="py-2.5 px-3">Scopes</th>
                <th className="py-2.5 px-3 text-right">Usage / Limit</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {apiKeys.map((k) => (
                <tr key={k.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink">{k.name}</div>
                    <div className="font-mono text-[11px] text-ink-muted">{k.prefix}</div>
                  </td>
                  <td className="py-3 px-3 text-ink">{k.businessName}</td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((sc) => (
                        <span
                          key={sc}
                          className="rounded-md bg-app border border-divider px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                        >
                          {sc}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                    <div className="font-semibold text-ink">{k.requestsToday.toLocaleString()} today</div>
                    <div className="text-[11px] text-ink-muted">{k.rateLimitPerMin}/min cap</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        k.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                      }`}
                    >
                      {k.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {k.status === 'Active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          revokeApiKey(k.id)
                          setNotice(`Revoked API key "${k.name}".`)
                        }}
                        className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    ) : (
                      <span className="text-[11px] text-ink-muted">Revoked</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Webhook Delivery Logs */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Recent Webhook Deliveries
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Event / Company</th>
                <th className="py-2.5 px-3">Endpoint</th>
                <th className="py-2.5 px-3 text-center">HTTP</th>
                <th className="py-2.5 px-3 text-right">Latency</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {webhookLogs.map((w) => (
                <tr key={w.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="font-mono text-xs font-semibold text-ink">{w.event}</div>
                    <div className="text-[11px] text-ink-muted">{w.businessName} · {w.timestamp}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-ink-muted max-w-[260px] truncate">
                    {w.endpoint}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs font-semibold text-ink">
                    {w.httpStatus}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-xs text-ink-muted">
                    {w.latencyMs} ms
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        w.status === 'Delivered'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                      }`}
                    >
                      {w.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {w.status === 'Failed' ? (
                      <button
                        type="button"
                        onClick={() => {
                          retryWebhookDelivery(w.id)
                          setNotice(`Retried ${w.event} for ${w.businessName} — HTTP 200 Delivered.`)
                        }}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Retry Now
                      </button>
                    ) : (
                      <span className="text-[11px] text-ink-muted">OK</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Third-Party Integrations */}
      <section className="space-y-3">
        <h2 className="font-heading text-sm sm:text-base font-bold text-black">
          Third-Party Platform Connectors
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {integrations.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="font-heading text-sm font-bold text-ink">{item.name}</p>
                  <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                    {item.category}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">{item.description}</p>
                <p className="text-[11px] text-ink-muted pt-1">
                  Connected to <strong className="text-ink">{item.connectedMerchants}</strong> companies
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  toggleIntegration(item.id)
                  setNotice(`${item.enabled ? 'Disabled' : 'Enabled'} ${item.name}.`)
                }}
                className={`inline-flex items-center h-8 rounded-lg border px-3 text-xs font-semibold shrink-0 cursor-pointer ${
                  item.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-divider bg-app text-ink-muted hover:text-ink'
                }`}
              >
                {item.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default PlatformIntegrationsPage
