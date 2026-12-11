import type { BusinessProfileSettings } from '../types'

interface BusinessProfileTabProps {
  business: BusinessProfileSettings
  onChange: (partial: Partial<BusinessProfileSettings>) => void
}

export function BusinessProfileTab({ business, onChange }: BusinessProfileTabProps) {
  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
        <h2 className="font-heading text-sm font-bold text-black">
          Company &amp; Legal Entity Information
        </h2>
      </div>

      <div className="p-5 space-y-5">
        <p className="text-xs text-ink-muted">
          Configure your storefront identity, tax registration numbers, operating currency, and
          headquarters details used across receipts, invoices, and reports.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="trading-name-input" className="block text-xs font-semibold text-ink">
              Trading / Storefront Name
            </label>
            <input
              id="trading-name-input"
              type="text"
              value={business.tradingName}
              onChange={(e) => onChange({ tradingName: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
            <span className="text-[11px] text-ink-muted block">
              Displayed on customer receipts, dashboards, and exports.
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="legal-name-input" className="block text-xs font-semibold text-ink">
              Registered Legal Entity
            </label>
            <input
              id="legal-name-input"
              type="text"
              value={business.legalName}
              onChange={(e) => onChange({ legalName: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
            <span className="text-[11px] text-ink-muted block">
              Used for tax invoices and statutory compliance reports.
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-id-input" className="block text-xs font-semibold text-ink">
              Tax Identification Number (TIN)
            </label>
            <input
              id="tax-id-input"
              type="text"
              value={business.taxId}
              onChange={(e) => onChange({ taxId: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-num-input" className="block text-xs font-semibold text-ink">
              Business Registration Number
            </label>
            <input
              id="reg-num-input"
              type="text"
              value={business.registrationNumber}
              onChange={(e) => onChange({ registrationNumber: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="currency-select" className="block text-xs font-semibold text-ink">
              Base Operating Currency
            </label>
            <select
              id="currency-select"
              value={business.currency}
              onChange={(e) => onChange({ currency: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="GHS">GHS — Ghanaian Cedi (GH&#8373;)</option>
              <option value="USD">USD — US Dollar ($)</option>
              <option value="EUR">EUR — Euro (&euro;)</option>
              <option value="GBP">GBP — British Pound (&pound;)</option>
              <option value="NGN">NGN — Nigerian Naira (&#8358;)</option>
              <option value="KES">KES — Kenyan Shilling (KSh)</option>
            </select>
            <span className="text-[11px] text-ink-muted block">
              Applies to future prices and shifts without FX conversion. Historical receipts keep
              their original currency.
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="timezone-select" className="block text-xs font-semibold text-ink">
              Operational Timezone
            </label>
            <select
              id="timezone-select"
              value={business.timezone}
              onChange={(e) => onChange({ timezone: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="Africa/Accra">Africa/Accra (GMT+0)</option>
              <option value="UTC">UTC Universal Time (GMT+0)</option>
              <option value="Africa/Lagos">Africa/Lagos (GMT+1)</option>
              <option value="Africa/Nairobi">Africa/Nairobi (GMT+3)</option>
              <option value="Europe/London">Europe/London (GMT+0 / BST)</option>
            </select>
            <span className="text-[11px] text-ink-muted block">
              Controls daily sales closing cutoff and report grouping.
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-email-input" className="block text-xs font-semibold text-ink">
              Operations Email
            </label>
            <input
              id="contact-email-input"
              type="email"
              value={business.contactEmail}
              onChange={(e) => onChange({ contactEmail: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-phone-input" className="block text-xs font-semibold text-ink">
              Customer Hotline &amp; Phone
            </label>
            <input
              id="contact-phone-input"
              type="text"
              value={business.contactPhone}
              onChange={(e) => onChange({ contactPhone: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="hq-address-input" className="block text-xs font-semibold text-ink">
              Headquarters Street Address
            </label>
            <input
              id="hq-address-input"
              type="text"
              value={business.headquartersAddress}
              onChange={(e) => onChange({ headquartersAddress: e.target.value })}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="business-city-input" className="block text-xs font-semibold text-ink">
              City
            </label>
            <input
              id="business-city-input"
              type="text"
              value={business.city}
              onChange={(e) => onChange({ city: e.target.value })}
              placeholder="e.g. Accra"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="business-country-input"
              className="block text-xs font-semibold text-ink"
            >
              Country
            </label>
            <input
              id="business-country-input"
              type="text"
              value={business.country}
              onChange={(e) => onChange({ country: e.target.value })}
              placeholder="e.g. Ghana"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
