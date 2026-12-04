import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function OnboardBusinessPage() {
  const navigate = useNavigate()
  const { plans, onboardPlatformBusiness } = useWorkspaceData()

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [country, setCountry] = useState('Ghana')
  const [currency, setCurrency] = useState('GHS')
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [hqBranchName, setHqBranchName] = useState('')
  const [hqBranchCode, setHqBranchCode] = useState('HQ-01')
  const [hqCity, setHqCity] = useState('Accra')
  const [planId, setPlanId] = useState<SubscriptionPlanId>('growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [trialDays, setTrialDays] = useState(14)
  const [status, setStatus] = useState<'Trial' | 'Active'>('Trial')
  const [error, setError] = useState<string | null>(null)

  const selectedPlan = plans.find((p) => p.id === planId) || plans[1]

  const handleNameChange = (val: string) => {
    setName(val)
    if (!slug) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      )
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !ownerName.trim() || !ownerEmail.trim() || !hqBranchName.trim()) {
      setError('Complete all required company, owner, and headquarters fields.')
      return
    }

    const created = onboardPlatformBusiness({
      name,
      slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      ownerName,
      ownerEmail,
      country,
      currency,
      planId,
      billingCycle,
      trialDays,
      status,
      hqBranchName,
      hqBranchCode,
      hqCity,
    })

    navigate(`/platform/businesses/${created.id}`)
  }

  return (
    <div className="space-y-5 pb-10 max-w-4xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Super Admin Dashboard"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Onboard New Company</h1>
          <p className="text-xs text-ink-muted">
            Provision a new tenant workspace, headquarters shop, owner invite, and SaaS plan
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          {/* Company Details */}
          <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              1. Company Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="biz-name" className="text-xs font-semibold text-ink">
                  Company Name *
                </label>
                <input
                  id="biz-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Horizon Tech Retail Ltd"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-slug" className="text-xs font-semibold text-ink">
                  Workspace Slug
                </label>
                <input
                  id="biz-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="horizon-tech"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="biz-country" className="text-xs font-semibold text-ink">
                    Country
                  </label>
                  <input
                    id="biz-country"
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="biz-currency" className="text-xs font-semibold text-ink">
                    Currency
                  </label>
                  <select
                    id="biz-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink cursor-pointer"
                  >
                    <option value="GHS">GHS</option>
                    <option value="USD">USD</option>
                    <option value="NGN">NGN</option>
                    <option value="KES">KES</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Owner & HQ Shop */}
          <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              2. Business Owner &amp; Headquarters Shop
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="owner-name" className="text-xs font-semibold text-ink">
                  Owner Full Name *
                </label>
                <input
                  id="owner-name"
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Kofi Boateng"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="owner-email" className="text-xs font-semibold text-ink">
                  Owner Email *
                </label>
                <input
                  id="owner-email"
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@horizontech.example"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hq-name" className="text-xs font-semibold text-ink">
                  Headquarters Shop Name *
                </label>
                <input
                  id="hq-name"
                  type="text"
                  required
                  value={hqBranchName}
                  onChange={(e) => setHqBranchName(e.target.value)}
                  placeholder="e.g. Accra Central Flagship"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="hq-code" className="text-xs font-semibold text-ink">
                    Shop Code
                  </label>
                  <input
                    id="hq-code"
                    type="text"
                    value={hqBranchCode}
                    onChange={(e) => setHqBranchCode(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="hq-city" className="text-xs font-semibold text-ink">
                    City
                  </label>
                  <input
                    id="hq-city"
                    type="text"
                    value={hqCity}
                    onChange={(e) => setHqCity(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Plan Selection */}
          <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              3. Initial Subscription Plan
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {plans.map((p) => {
                const active = planId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlanId(p.id)}
                    className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-primary bg-selected/50 ring-2 ring-primary/15'
                        : 'border-divider bg-surface hover:bg-app/40'
                    }`}
                  >
                    <div className="font-heading text-sm font-bold text-ink">{p.name}</div>
                    <div className="mt-1 font-heading text-base font-extrabold text-primary tabular-nums">
                      {currency} {formatMoney(p.monthlyPrice)}
                      <span className="text-[11px] font-normal text-ink-muted">/mo</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted">
                      {p.maxShops} shops · {p.maxTills} tills · {p.maxStaff} staff
                    </p>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="onb-cycle" className="text-xs font-semibold text-ink">
                  Billing Cycle
                </label>
                <select
                  id="onb-cycle"
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="monthly">Monthly Billing</option>
                  <option value="annual">Annual Billing (15% savings)</option>
                </select>
              </div>
              {status === 'Trial' && (
                <div className="space-y-1.5">
                  <label htmlFor="onb-trial" className="text-xs font-semibold text-ink">
                    Trial Length
                  </label>
                  <select
                    id="onb-trial"
                    value={trialDays}
                    onChange={(e) => setTrialDays(Number(e.target.value))}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink cursor-pointer"
                  >
                    <option value={14}>14-Day Free Trial</option>
                    <option value={30}>30-Day Extended Trial</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <span className="font-semibold text-ink">Initial Status:</span>
              {(['Trial', 'Active'] as const).map((st) => (
                <label key={st} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="initial-status"
                    checked={status === st}
                    onChange={() => setStatus(st)}
                    className="accent-primary"
                  />
                  <span className="font-medium text-ink">
                    {st === 'Trial' ? `${trialDays}-Day Free Trial (GHS 0 MRR)` : 'Active Paid (Auto-Generate Paid Invoice)'}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Summary & Provision */}
        <div className="lg:col-span-4 rounded-xl border border-divider bg-surface p-5 space-y-4 lg:sticky lg:top-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Provisioning Summary
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Company</span>
              <span className="font-semibold text-ink truncate">{name.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Owner</span>
              <span className="font-semibold text-ink truncate">{ownerName.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">HQ Branch</span>
              <span className="font-semibold text-ink truncate">{hqBranchName.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Plan</span>
              <span className="font-semibold text-ink">{selectedPlan.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Entitlements</span>
              <span className="font-semibold text-ink tabular-nums">
                {selectedPlan.maxShops} shops · {selectedPlan.maxTills} tills
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-2.5 border-t border-divider/70 text-sm">
              <span className="font-bold text-black">Starting MRR</span>
              <span className="font-heading font-extrabold text-primary tabular-nums">
                {currency} {formatMoney(status === 'Trial' ? 0 : selectedPlan.monthlyPrice)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Provision Company</span>
            </button>
            <Link
              to="/platform"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </div>
  )
}

export default OnboardBusinessPage
