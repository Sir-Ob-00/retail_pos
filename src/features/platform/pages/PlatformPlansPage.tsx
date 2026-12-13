import { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LivePlatformPlansView } from '../components/LivePlatformPlansView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, PlusIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformPlansPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LivePlatformPlansView />
  }
  return <LegacyPlatformPlansPage />
}

function LegacyPlatformPlansPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { plans, platformBusinesses } = useWorkspaceData()
  const [billingView, setBillingView] = useState<'monthly' | 'annual'>('monthly')
  const [notice, setNotice] = useState<string | null>(navNotice)

  const activePaidCompanies = platformBusinesses.filter((b) => b.status === 'Active')
  const trialCompanies = platformBusinesses.filter((b) => b.status === 'Trial')
  const totalMonthlyRevenue = activePaidCompanies.reduce((sum, b) => sum + b.mrr, 0)

  const planStats = plans.map((plan) => {
    const subscribers = platformBusinesses.filter((b) => b.planId === plan.id)
    const activeSubs = subscribers.filter((b) => b.status === 'Active')
    const revenue = activeSubs.reduce((sum, b) => sum + b.mrr, 0)
    const sharePct = totalMonthlyRevenue > 0 ? Math.round((revenue / totalMonthlyRevenue) * 100) : 0
    return { plan, subscribers, activeSubs, revenue, sharePct }
  })

  const topPlan = [...planStats].sort((a, b) => b.revenue - a.revenue)[0]

  const hasFeature = (features: string[], keywords: string[]) =>
    features.some((f) => keywords.some((kw) => f.toLowerCase().includes(kw)))

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Plans &amp; Pricing
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Create and edit subscription plans, pricing, and shop, till, and staff limits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Monthly / Annual Price Preview Toggle */}
          <div
            role="group"
            aria-label="Billing cycle pricing preview"
            className="inline-flex rounded-lg border border-divider bg-app/70 p-0.5"
          >
            <button
              type="button"
              onClick={() => setBillingView('monthly')}
              className={`h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                billingView === 'monthly'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingView('annual')}
              className={`h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                billingView === 'annual'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Annual (Save 15%)
            </button>
          </div>

          <Link
            to="/platform/plans/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Plan</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Plans</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {plans.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Active pricing tiers</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Paid Companies</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {activePaidCompanies.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {trialCompanies.length} on free trial
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Monthly Revenue</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(totalMonthlyRevenue)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            Yearly GHS {formatMoney(totalMonthlyRevenue * 12)}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Top Plan</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 truncate">
            {topPlan ? topPlan.plan.name : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {topPlan ? `${topPlan.sharePct}% of monthly revenue` : 'No active revenue'}
          </p>
        </div>
      </div>

      {/* Live Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {planStats.map(({ plan, subscribers, activeSubs, revenue, sharePct }) => {
          const annualMonthlyEquiv = Math.round(plan.monthlyPrice * 0.85)
          const annualTotal = annualMonthlyEquiv * 12
          const displayPrice = billingView === 'annual' ? annualMonthlyEquiv : plan.monthlyPrice

          return (
            <div
              key={plan.id}
              className="rounded-xl border border-divider bg-surface p-5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-base font-bold text-black">{plan.name}</h2>
                    <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                      {subscribers.length} {subscribers.length === 1 ? 'company' : 'companies'} · {activeSubs.length} active
                    </p>
                  </div>
                  <span className="inline-flex rounded-full bg-app border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums shrink-0">
                    GHS {formatMoney(revenue)}/mo
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-heading text-2xl font-extrabold text-primary tabular-nums">
                      GHS {formatMoney(displayPrice)}
                    </span>
                    <span className="text-xs text-ink-muted">/ month</span>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                    {billingView === 'annual'
                      ? `Billed GHS ${formatMoney(annualTotal)} yearly (save GHS ${formatMoney(plan.monthlyPrice * 12 - annualTotal)}/yr)`
                      : `Annual option: GHS ${formatMoney(annualMonthlyEquiv)}/mo (15% off)`}
                  </p>
                </div>

                {/* Quota Strip */}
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

                {/* Features List */}
                <ul className="space-y-2 text-xs text-ink-muted">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircleIcon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {/* Revenue Share & Subscribed Companies */}
                <div className="space-y-2 pt-2 border-t border-divider/60">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-ink-muted">Revenue share</span>
                    <span className="font-semibold text-ink tabular-nums">{sharePct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                  {subscribers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {subscribers.slice(0, 3).map((biz) => (
                        <Link
                          key={biz.id}
                          to={`/platform/businesses/${biz.id}`}
                          className="rounded-md border border-divider bg-app/60 px-2 py-0.5 text-[11px] font-medium text-ink hover:border-primary/40 hover:text-primary transition truncate max-w-[160px]"
                        >
                          {biz.name}
                        </Link>
                      ))}
                      {subscribers.length > 3 && (
                        <Link
                          to="/platform/companies"
                          className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:underline"
                        >
                          +{subscribers.length - 3} more
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-divider/70">
                <Link
                  to={`/platform/plans/${plan.id}/edit`}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
                >
                  Edit Plan
                </Link>
                <Link
                  to="/platform/businesses/new"
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                >
                  Onboard
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {/* True Feature & Limit Comparison Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Plan Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-3 px-4">Feature / Limit</th>
                {plans.map((p) => (
                  <th key={p.id} className="py-3 px-4 text-center">
                    <span className="text-ink font-bold">{p.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-semibold text-ink">Monthly Price</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center font-semibold text-ink tabular-nums">
                    GHS {formatMoney(p.monthlyPrice)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-semibold text-ink">Annual Price (per mo)</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center text-ink-muted tabular-nums">
                    GHS {formatMoney(Math.round(p.monthlyPrice * 0.85))}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Max Shops</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center tabular-nums text-ink">
                    {p.maxShops}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Max POS Tills</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center tabular-nums text-ink">
                    {p.maxTills}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Max Staff Accounts</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center tabular-nums text-ink">
                    {p.maxStaff}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Offline POS &amp; Sync</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center text-emerald-700 font-semibold">
                    Included
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Multi-Branch Transfers</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center">
                    {p.maxShops > 1 || hasFeature(p.features, ['transfer', 'multi', 'branch']) ? (
                      <span className="text-emerald-700 font-semibold">Included</span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">Advanced Reports &amp; Audit</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center">
                    {p.monthlyPrice >= 1000 || hasFeature(p.features, ['report', 'audit', 'export', 'analytics']) ? (
                      <span className="text-emerald-700 font-semibold">Included</span>
                    ) : (
                      <span className="text-ink-muted">Basic</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-app/30">
                <td className="py-2.5 px-4 font-medium text-ink">API &amp; Priority Support</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-2.5 px-4 text-center">
                    {p.monthlyPrice >= 2000 || hasFeature(p.features, ['api', 'priority', 'dedicated', 'sla']) ? (
                      <span className="text-emerald-700 font-semibold">Included</span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr className="bg-app/40 font-semibold">
                <td className="py-3 px-4 text-ink">Companies / Monthly Revenue</td>
                {planStats.map(({ plan, subscribers, revenue }) => (
                  <td key={plan.id} className="py-3 px-4 text-center tabular-nums">
                    <div className="text-ink">{subscribers.length} companies</div>
                    <div className="text-xs text-primary">GHS {formatMoney(revenue)}/mo</div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default PlatformPlansPage
