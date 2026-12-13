import { useContext, useEffect, useState, type FormEvent } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import {
  getBusinessProfile,
  updateBusinessProfile,
  type BusinessProfileData,
} from '../../branches/api/businessApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon } from '../../../shared/ui/icons'
import type { BusinessProfileSettings } from '../types'

interface BusinessProfileTabProps {
  business: BusinessProfileSettings
  onChange: (partial: Partial<BusinessProfileSettings>) => void
}

export function BusinessProfileTab({ business, onChange }: BusinessProfileTabProps) {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  const role = auth?.session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const canUseLiveApi = Boolean(
    token && businessId && businessId !== 'unassigned' && role !== 'platform_operator',
  )

  const [liveProfile, setLiveProfile] = useState<BusinessProfileData | null>(null)
  const [isLoading, setIsLoading] = useState(canUseLiveApi)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isStale, setIsStale] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  // Local controlled form draft synced from live API (or fallback settings prop)
  const [name, setName] = useState(business.tradingName)
  const [legalName, setLegalName] = useState(business.legalName)
  const [taxId, setTaxId] = useState(business.taxId)
  const [registrationNumber, setRegistrationNumber] = useState(business.registrationNumber)
  const [email, setEmail] = useState(business.contactEmail)
  const [phone, setPhone] = useState(business.contactPhone)
  const [address, setAddress] = useState(business.headquartersAddress)
  const [city, setCity] = useState(business.city)
  const [country, setCountry] = useState(business.country)
  const [currency, setCurrency] = useState(business.currency)
  const [timezone, setTimezone] = useState(business.timezone)

  useEffect(() => {
    if (!canUseLiveApi || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const profile = await getBusinessProfile(token, businessId, controller.signal)
        if (!active) return
        setLiveProfile(profile)
        setName(profile.name || '')
        setLegalName(profile.legalName || '')
        setTaxId(profile.taxId || '')
        setRegistrationNumber(profile.registrationNumber || '')
        setEmail(profile.email || '')
        setPhone(profile.phone || '')
        setAddress(profile.address || '')
        setCity(profile.city || '')
        setCountry(profile.country || '')
        setCurrency(profile.currency || 'GHS')
        setTimezone(profile.timezone || 'Africa/Accra')
        setError(null)
        setIsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load live business profile.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [canUseLiveApi, token, businessId, reloadTick])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setIsStale(false)

    if (!name.trim()) {
      setError('Trading / Storefront Name is required.')
      return
    }

    // Always sync local settings store
    onChange({
      tradingName: name.trim(),
      legalName: legalName.trim(),
      taxId: taxId.trim(),
      registrationNumber: registrationNumber.trim(),
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      headquartersAddress: address.trim(),
      city: city.trim(),
      country: country.trim(),
    })

    if (!canUseLiveApi || !token || !businessId) {
      setNotice('Business profile saved locally.')
      return
    }

    const version = liveProfile?.version
    if (typeof version !== 'number') {
      setError('Missing profile version (If-Match). Reload the business profile and try again.')
      setIsStale(true)
      return
    }

    setIsSaving(true)
    try {
      const updated = await updateBusinessProfile(token, businessId, version, {
        name,
        legalName: legalName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        country: country.trim() || null,
        registrationNumber: registrationNumber.trim() || null,
        taxId: taxId.trim() || null,
      })
      setLiveProfile(updated)
      setNotice('Business profile saved.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRECONDITION_FAILED') {
        setIsStale(true)
        setError(
          'This business profile was updated by someone else. Reload the latest version before saving.',
        )
      } else if (err instanceof ApiError && err.code === 'SUBSCRIPTION_RESTRICTED') {
        setError(
          'This business is currently read-only until its subscription is renewed. Ask the owner to renew it.',
        )
      } else {
        setError(extractErrorMessage(err, 'Could not save business profile.'))
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-divider bg-surface overflow-hidden"
    >
      <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-sm font-bold text-black">
          Company &amp; Legal Entity Information
        </h2>
        {liveProfile && typeof liveProfile.version === 'number' && (
          <span className="font-mono text-[11px] text-ink-muted">
            Version {liveProfile.version} · {liveProfile.status}
          </span>
        )}
      </div>

      <div className="p-5 space-y-5">
        <p className="text-xs text-ink-muted">
          Configure your storefront identity, tax registration numbers, and headquarters contact
          details used across receipts, invoices, and reports.
        </p>

        {notice && (
          <Alert variant="success" onDismiss={() => setNotice(null)} className="text-xs">
            {notice}
          </Alert>
        )}

        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)} className="text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              {isStale && (
                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true)
                    setReloadTick((n) => n + 1)
                  }}
                  className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
                >
                  Reload Latest
                </button>
              )}
            </div>
          </Alert>
        )}

        {isLoading ? (
          <p className="py-6 text-center text-xs text-ink-muted">Loading business profile...</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="trading-name-input" className="block text-xs font-semibold text-ink">
                  Trading / Storefront Name *
                </label>
                <input
                  id="trading-name-input"
                  type="text"
                  required
                  maxLength={120}
                  disabled={!isOwner}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    onChange({ tradingName: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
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
                  maxLength={160}
                  disabled={!isOwner}
                  value={legalName}
                  onChange={(e) => {
                    setLegalName(e.target.value)
                    onChange({ legalName: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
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
                  maxLength={60}
                  disabled={!isOwner}
                  value={taxId}
                  onChange={(e) => {
                    setTaxId(e.target.value)
                    onChange({ taxId: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-num-input" className="block text-xs font-semibold text-ink">
                  Business Registration Number
                </label>
                <input
                  id="reg-num-input"
                  type="text"
                  maxLength={60}
                  disabled={!isOwner}
                  value={registrationNumber}
                  onChange={(e) => {
                    setRegistrationNumber(e.target.value)
                    onChange({ registrationNumber: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="currency-readonly" className="block text-xs font-semibold text-ink">
                  Base Operating Currency (Read-Only)
                </label>
                <input
                  id="currency-readonly"
                  type="text"
                  readOnly
                  value={currency}
                  className="h-10 w-full rounded-lg border border-divider bg-app/70 px-3 text-sm font-mono font-semibold text-ink-muted cursor-not-allowed"
                />
                <span className="text-[11px] text-ink-muted block">
                  Currency is locked so historical sales and receipts remain consistent.
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="timezone-readonly" className="block text-xs font-semibold text-ink">
                  Business Timezone (Read-Only)
                </label>
                <input
                  id="timezone-readonly"
                  type="text"
                  readOnly
                  value={timezone}
                  className="h-10 w-full rounded-lg border border-divider bg-app/70 px-3 text-sm font-mono font-semibold text-ink-muted cursor-not-allowed"
                />
                <span className="text-[11px] text-ink-muted block">
                  Each branch maintains its own editable IANA time zone under Branches.
                </span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-email-input"
                  className="block text-xs font-semibold text-ink"
                >
                  Operations Email
                </label>
                <input
                  id="contact-email-input"
                  type="email"
                  disabled={!isOwner}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    onChange({ contactEmail: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-phone-input"
                  className="block text-xs font-semibold text-ink"
                >
                  Customer Hotline &amp; Phone
                </label>
                <input
                  id="contact-phone-input"
                  type="text"
                  disabled={!isOwner}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    onChange({ contactPhone: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="hq-address-input" className="block text-xs font-semibold text-ink">
                  Headquarters Street Address
                </label>
                <input
                  id="hq-address-input"
                  type="text"
                  maxLength={300}
                  disabled={!isOwner}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value)
                    onChange({ headquartersAddress: e.target.value })
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="business-city-input"
                  className="block text-xs font-semibold text-ink"
                >
                  City
                </label>
                <input
                  id="business-city-input"
                  type="text"
                  maxLength={80}
                  disabled={!isOwner}
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value)
                    onChange({ city: e.target.value })
                  }}
                  placeholder="e.g. Accra"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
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
                  maxLength={80}
                  disabled={!isOwner}
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value)
                    onChange({ country: e.target.value })
                  }}
                  placeholder="e.g. Ghana"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:bg-app/60 disabled:text-ink-muted"
                />
              </div>
            </div>

            {isOwner && (
              <div className="flex items-center justify-end pt-3 border-t border-divider/60">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Business Profile'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </form>
  )
}
