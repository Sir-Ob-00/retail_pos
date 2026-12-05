import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { SubscriptionPlanId } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

function companyInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CO'
  return parts
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function OnboardBusinessPage() {
  const navigate = useNavigate()
  const { plans, onboardPlatformBusiness } = useWorkspaceData()

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [industry, setIndustry] = useState('Electronics & IT')
  const [country, setCountry] = useState('Ghana')
  const [currency, setCurrency] = useState('GHS')
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPhone, setOwnerPhone] = useState('')
  const [hqBranchName, setHqBranchName] = useState('')
  const [hqBranchCode, setHqBranchCode] = useState('HQ-01')
  const [hqCity, setHqCity] = useState('Accra')
  const [planId, setPlanId] = useState<SubscriptionPlanId>('growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [trialDays, setTrialDays] = useState(14)
  const [status, setStatus] = useState<'Trial' | 'Active'>('Trial')
  const [error, setError] = useState<string | null>(null)

  const selectedPlan = plans.find((p) => p.id === planId) || plans[1]
  const effectiveMonthly =
    billingCycle === 'annual'
      ? Math.round(selectedPlan.monthlyPrice * 0.85)
      : selectedPlan.monthlyPrice
  const dueToday =
    status === 'Trial'
      ? 0
      : billingCycle === 'annual'
        ? Math.round(selectedPlan.monthlyPrice * 0.85 * 12)
        : selectedPlan.monthlyPrice

  const step1Done = Boolean(name.trim() && country.trim())
  const step2Done = Boolean(ownerName.trim() && ownerEmail.trim() && hqBranchName.trim())
  const step3Done = Boolean(selectedPlan)
  const completedRequired = [name, ownerName, ownerEmail, hqBranchName].filter((v) => v.trim()).length

  const handleNameChange = (val: string) => {
    setName(val)
    if (!slugEdited) {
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
      setError('Complete all required company, owner, and main shop fields.')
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
    <div className="w-full space-y-5 pb-12">
      {/* Full-Width Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/platform/companies"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Companies"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Onboard Company
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Set up a new business workspace, owner account, main shop, and subscription plan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-divider bg-surface px-3 py-1 text-xs font-semibold text-ink-muted tabular-nums">
            Required fields: <strong className="text-ink">{completedRequired} / 4</strong>
          </span>
        </div>
      </div>

      {/* Horizontal 3-Step Progress Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { num: 1, title: 'Company Profile', desc: 'Business identity & region', done: step1Done },
          { num: 2, title: 'Owner & Main Shop', desc: 'Admin login & first branch', done: step2Done },
          { num: 3, title: 'Plan & Billing', desc: 'Limits, cycle & trial setup', done: step3Done },
        ].map((step) => (
          <div
            key={step.num}
            className="rounded-xl border border-divider bg-surface px-4 py-3 flex items-center gap-3"
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                step.done
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-app text-ink-muted border border-divider'
              }`}
            >
              {step.done ? <CheckCircleIcon className="h-4 w-4" /> : step.num}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-black truncate">{step.title}</p>
              <p className="text-[11px] text-ink-muted truncate">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {/* Full-Width 12-Column Workspace Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Company Profile */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Company Profile
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Core business details and workspace URL
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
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
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-industry" className="text-xs font-semibold text-ink">
                  Business Category
                </label>
                <select
                  id="biz-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="Electronics & IT">Electronics &amp; IT</option>
                  <option value="Supermarket & Grocery">Supermarket &amp; Grocery</option>
                  <option value="Fashion & Apparel">Fashion &amp; Apparel</option>
                  <option value="Pharmacy & Health">Pharmacy &amp; Health</option>
                  <option value="Hardware & Supplies">Hardware &amp; Supplies</option>
                  <option value="General Retail">General Retail</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="biz-slug" className="text-xs font-semibold text-ink">
                  Workspace URL
                </label>
                <div className="flex h-10 w-full items-center rounded-lg border border-divider bg-surface overflow-hidden focus-within:border-primary">
                  <span className="px-2.5 bg-app/80 h-full inline-flex items-center text-[11px] font-medium text-ink-muted border-r border-divider shrink-0">
                    pos.app/
                  </span>
                  <input
                    id="biz-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true)
                      setSlug(e.target.value)
                    }}
                    placeholder="horizon-tech"
                    className="h-full w-full px-2.5 font-mono text-xs sm:text-sm text-ink focus:outline-none min-w-0"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-country" className="text-xs font-semibold text-ink">
                  Country
                </label>
                <input
                  id="biz-country"
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-currency" className="text-xs font-semibold text-ink">
                  Default Currency
                </label>
                <select
                  id="biz-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="GHS">GHS — Ghana Cedi</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="NGN">NGN — Nigerian Naira</option>
                  <option value="KES">KES — Kenyan Shilling</option>
                  <option value="GBP">GBP — British Pound</option>
                </select>
              </div>
            </div>
          </section>

          {/* 2. Owner & Main Shop */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Owner &amp; Main Shop
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Business owner credentials and initial headquarters branch
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left sub-column: Primary Owner */}
              <div className="space-y-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Business Owner
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="owner-name" className="text-xs font-semibold text-ink">
                    Full Name *
                  </label>
                  <input
                    id="owner-name"
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Kofi Boateng"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="owner-email" className="text-xs font-semibold text-ink">
                    Work Email *
                  </label>
                  <input
                    id="owner-email"
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@horizontech.example"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="owner-phone" className="text-xs font-semibold text-ink">
                    Phone Number
                  </label>
                  <input
                    id="owner-phone"
                    type="tel"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="e.g. +233 24 000 0000"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Right sub-column: Main Shop */}
              <div className="space-y-3.5 md:border-l md:border-divider/70 md:pl-6">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Main Shop (HQ)
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="hq-name" className="text-xs font-semibold text-ink">
                    Shop Name *
                  </label>
                  <input
                    id="hq-name"
                    type="text"
                    required
                    value={hqBranchName}
                    onChange={(e) => setHqBranchName(e.target.value)}
                    placeholder="e.g. Accra Central Flagship"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="hq-code" className="text-xs font-semibold text-ink">
                    Shop Code
                  </label>
                  <input
                    id="hq-code"
                    type="text"
                    value={hqBranchCode}
                    onChange={(e) => setHqBranchCode(e.target.value.toUpperCase())}
                    placeholder="HQ-01"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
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
                    placeholder="Accra"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. Plan & Billing */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-divider/70 pb-3">
              <div>
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                  3. Plan &amp; Billing
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Select a subscription tier and starting billing status
                </p>
              </div>

              {/* Monthly / Annual Segmented Switch */}
              <div className="inline-flex rounded-lg border border-divider bg-app/70 p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-surface text-ink shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-surface text-ink shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Annual (Save 15%)
                </button>
              </div>
            </div>

            {/* 3 Plan Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {plans.map((p) => {
                const active = planId === p.id
                const displayPrice =
                  billingCycle === 'annual' ? Math.round(p.monthlyPrice * 0.85) : p.monthlyPrice
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlanId(p.id)}
                    className={`rounded-xl border p-4 text-left transition cursor-pointer flex flex-col justify-between gap-3 ${
                      active
                        ? 'border-primary bg-selected/35 ring-2 ring-primary/15'
                        : 'border-divider bg-surface hover:border-primary/40'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-heading text-sm font-bold text-black">{p.name}</span>
                        {active && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                            Selected
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-1">
                        <span className="font-heading text-lg font-extrabold text-primary tabular-nums">
                          {currency} {formatMoney(displayPrice)}
                        </span>
                        <span className="text-[11px] text-ink-muted">/mo</span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-app/75 p-2 text-center text-[11px]">
                        <div>
                          <div className="font-bold text-ink tabular-nums">{p.maxShops}</div>
                          <div className="text-[10px] text-ink-muted">Shops</div>
                        </div>
                        <div>
                          <div className="font-bold text-ink tabular-nums">{p.maxTills}</div>
                          <div className="text-[10px] text-ink-muted">Tills</div>
                        </div>
                        <div>
                          <div className="font-bold text-ink tabular-nums">{p.maxStaff}</div>
                          <div className="text-[10px] text-ink-muted">Staff</div>
                        </div>
                      </div>
                    </div>

                    <ul className="space-y-1 text-[11px] text-ink-muted">
                      {p.features.slice(0, 3).map((f) => (
                        <li key={f} className="truncate">
                          • {f}
                        </li>
                      ))}
                    </ul>
                  </button>
                )
              })}
            </div>

            {/* Starting Status Selector Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStatus('Trial')}
                className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                  status === 'Trial'
                    ? 'border-primary bg-selected/30 ring-1 ring-primary/20'
                    : 'border-divider bg-surface hover:bg-app/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-ink">Start on Free Trial</span>
                  <span className="text-xs font-bold text-emerald-700 tabular-nums">{currency} 0.00</span>
                </div>
                <p className="text-xs text-ink-muted mt-1">
                  Full access during trial period before billing begins
                </p>
                {status === 'Trial' && (
                  <div
                    className="mt-3 flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {([14, 30] as const).map((days) => (
                      <span
                        key={days}
                        role="button"
                        tabIndex={0}
                        onClick={() => setTrialDays(days)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setTrialDays(days)
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          trialDays === days
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-divider bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {days} Days
                      </span>
                    ))}
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setStatus('Active')}
                className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                  status === 'Active'
                    ? 'border-primary bg-selected/30 ring-1 ring-primary/20'
                    : 'border-divider bg-surface hover:bg-app/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-ink">Activate Paid Plan</span>
                  <span className="text-xs font-bold text-primary tabular-nums">
                    {currency}{' '}
                    {formatMoney(
                      billingCycle === 'annual'
                        ? Math.round(selectedPlan.monthlyPrice * 0.85 * 12)
                        : selectedPlan.monthlyPrice,
                    )}
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-1">
                  Activates immediately and records the first paid invoice
                </p>
              </button>
            </div>
          </section>
        </div>

        {/* Right: Sticky Executive Setup Summary */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="flex items-center gap-3 pb-4 border-b border-divider/70">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-app border border-divider font-heading text-sm font-bold text-ink">
              {companyInitials(name)}
            </div>
            <div className="min-w-0">
              <p className="font-heading text-sm sm:text-base font-bold text-black truncate">
                {name.trim() || 'New Company'}
              </p>
              <p className="text-xs text-ink-muted font-mono truncate">
                pos.app/{slug || 'company-slug'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Category</span>
              <span className="font-semibold text-ink">{industry}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Region</span>
              <span className="font-semibold text-ink">
                {country || '—'} ({currency})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Owner</span>
              <span className="font-semibold text-ink truncate">{ownerName.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Main Shop</span>
              <span className="font-semibold text-ink truncate">
                {hqBranchName.trim() ? `${hqBranchName.trim()} (${hqBranchCode})` : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Plan</span>
              <span className="font-semibold text-ink">
                {selectedPlan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Limits</span>
              <span className="font-semibold text-ink tabular-nums">
                {selectedPlan.maxShops} shops · {selectedPlan.maxTills} tills · {selectedPlan.maxStaff} staff
              </span>
            </div>
          </div>

          {/* What Will Be Created */}
          <div className="rounded-lg bg-app/70 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Included Setup
            </p>
            <ul className="space-y-1.5 text-xs text-ink">
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Dedicated company workspace</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Owner login added to Platform Users</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>HQ shop &amp; first POS terminal ready</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>
                  {status === 'Trial'
                    ? `${trialDays}-day free trial timer started`
                    : 'Paid subscription invoice generated'}
                </span>
              </li>
            </ul>
          </div>

          {/* Total Block */}
          <div className="space-y-1.5 pt-3 border-t border-divider/70">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Monthly Fee</span>
              <span className="font-semibold text-ink tabular-nums">
                {currency} {formatMoney(status === 'Trial' ? 0 : effectiveMonthly)}/mo
              </span>
            </div>
            <div className="flex items-center justify-between text-sm pt-1">
              <span className="font-bold text-black">Due Today</span>
              <span className="font-heading text-lg font-extrabold text-primary tabular-nums">
                {currency} {formatMoney(dueToday)}
              </span>
            </div>
          </div>

          {/* Submit Actions */}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Create Company</span>
            </button>
            <Link
              to="/platform/companies"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default OnboardBusinessPage
