import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import { listSuperAdminBusinesses } from '../api/platformBusinessesApi'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const AVAILABLE_SCOPES = [
  'read:sales',
  'read:inventory',
  'write:inventory',
  'read:customers',
  'read:expenses',
  'webhooks:manage',
]

export function NewApiKeyPage() {
  // API keys have no backend endpoint yet (kept locally); the company list is live.
  const { createApiKey } = useWorkspaceData()
  const { session } = useAuth()
  const [platformBusinesses, setPlatformBusinesses] = useState<{ id: string; name: string }[]>([])

  const [name, setName] = useState('')
  const [businessId, setBusinessId] = useState('')

  useEffect(() => {
    const token = session?.token
    if (!token) return
    const controller = new AbortController()
    listSuperAdminBusinesses(token, { status: 'active', limit: 100, signal: controller.signal })
      .then((res) => {
        const list = res.businesses.map((b) => ({ id: b.id, name: b.name }))
        setPlatformBusinesses(list)
        setBusinessId((current) => current || list[0]?.id || '')
      })
      .catch(() => setPlatformBusinesses([]))
    return () => controller.abort()
  }, [session?.token])
  const [rateLimit, setRateLimit] = useState('120')
  const [scopes, setScopes] = useState<string[]>(['read:sales', 'read:inventory'])
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const toggleScope = (sc: string) => {
    setScopes((prev) =>
      prev.includes(sc) ? (prev.length > 1 ? prev.filter((x) => x !== sc) : prev) : [...prev, sc],
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !businessId) {
      setError('Enter a key name and select a company.')
      return
    }
    const { fullSecret } = createApiKey({
      name,
      businessId,
      businessName: platformBusinesses.find((b) => b.id === businessId)?.name || '',
      scopes,
      rateLimitPerMin: Number(rateLimit) || 120,
    })
    setIssuedSecret(fullSecret)
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/integrations"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Integrations"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Generate Merchant API Key</h1>
          <p className="text-xs text-ink-muted">
            Issue a scoped, rate-limited API token for ERP, accounting, or e-commerce integration
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {issuedSecret ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-800">
            <CheckCircleIcon className="h-5 w-5" />
            <h2 className="font-heading text-base font-bold">API Key Generated Successfully</h2>
          </div>
          <p className="text-xs text-ink-muted">
            Copy this secret key now — for security, it will only be shown once.
          </p>
          <div className="rounded-lg border border-divider bg-surface p-3 font-mono text-sm font-bold text-ink break-all">
            {issuedSecret}
          </div>
          <div className="flex justify-end">
            <Link
              to="/platform/integrations"
              className="inline-flex h-9.5 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              Return to API &amp; Integrations
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="key-name" className="text-xs font-semibold text-ink">
              Key Label *
            </label>
            <input
              id="key-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. QuickBooks Daily Journal Connector"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="key-biz" className="text-xs font-semibold text-ink">
                Company Account *
              </label>
              <select
                id="key-biz"
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                {platformBusinesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="key-rate" className="text-xs font-semibold text-ink">
                Rate Limit (requests / min)
              </label>
              <input
                id="key-rate"
                type="number"
                min="10"
                max="5000"
                value={rateLimit}
                onChange={(e) => setRateLimit(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-ink">Allowed API Scopes</span>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_SCOPES.map((sc) => {
                const active = scopes.includes(sc)
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => toggleScope(sc)}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-divider bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {sc}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
            <Link
              to="/platform/integrations"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Generate Secret Key</span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default NewApiKeyPage
