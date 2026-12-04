import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformPlansPage() {
  const { plans, platformBusinesses } = useWorkspaceData()

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Plans &amp; Pricing Catalog
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Configure SaaS tiers, monthly pricing, and shop/till/staff quotas across the platform
          </p>
        </div>
        <Link
          to="/platform/businesses/new"
          className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition self-start sm:self-auto"
        >
          Onboard Company on a Plan &rarr;
        </Link>
      </div>

      {/* Live Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {plans.map((plan) => {
          const subscribers = platformBusinesses.filter((b) => b.planId === plan.id)
          const activeSubs = subscribers.filter((b) => b.status === 'Active')
          const tierMrr = subscribers.reduce((sum, b) => sum + b.mrr, 0)
          const annualMonthlyEquiv = Math.round(plan.monthlyPrice * 0.85)

          return (
            <div
              key={plan.id}
              className="rounded-xl border border-divider bg-surface p-5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-base font-bold text-black">{plan.name}</h2>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {subscribers.length} companies ({activeSubs.length} active)
                    </p>
                  </div>
                  <span className="inline-flex rounded-full bg-selected/60 border border-primary/20 px-2.5 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
                    MRR GHS {formatMoney(tierMrr)}
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-heading text-2xl font-extrabold text-ink tabular-nums">
                      GHS {formatMoney(plan.monthlyPrice)}
                    </span>
                    <span className="text-xs text-ink-muted">/ month</span>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                    Annual billing: GHS {formatMoney(annualMonthlyEquiv)}/mo (15% off)
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-app/70 p-3 text-center">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-ink-muted">Shops</p>
                    <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                      {plan.maxShops}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-ink-muted">Tills</p>
                    <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                      {plan.maxTills}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-ink-muted">Staff</p>
                    <p className="font-heading text-sm font-bold text-ink tabular-nums mt-0.5">
                      {plan.maxStaff}
                    </p>
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-ink-muted">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircleIcon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-divider/70">
                <Link
                  to={`/platform/plans/${plan.id}/edit`}
                  className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
                >
                  Edit Pricing &amp; Quotas
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {/* Entitlement Comparison Matrix */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Plan Entitlements &amp; Revenue Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-3 text-right">Monthly Price</th>
                <th className="py-2.5 px-3 text-center">Max Shops</th>
                <th className="py-2.5 px-3 text-center">Max Tills</th>
                <th className="py-2.5 px-3 text-center">Max Staff</th>
                <th className="py-2.5 px-3 text-center">Tenants</th>
                <th className="py-2.5 px-4 text-right">Tier MRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {plans.map((p) => {
                const subs = platformBusinesses.filter((b) => b.planId === p.id)
                const mrr = subs.reduce((s, b) => s + b.mrr, 0)
                return (
                  <tr key={p.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4 font-semibold text-ink">{p.name}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-ink">
                      GHS {formatMoney(p.monthlyPrice)}
                    </td>
                    <td className="py-3 px-3 text-center tabular-nums text-ink">{p.maxShops}</td>
                    <td className="py-3 px-3 text-center tabular-nums text-ink">{p.maxTills}</td>
                    <td className="py-3 px-3 text-center tabular-nums text-ink">{p.maxStaff}</td>
                    <td className="py-3 px-3 text-center tabular-nums font-semibold text-ink">
                      {subs.length}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-primary">
                      GHS {formatMoney(mrr)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default PlatformPlansPage
