import { useState, type FormEvent } from 'react'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { useAuth } from '../../auth/context/useAuth'
import { changeBusinessEntitlements, type EntitlementLimits } from '../api/platformBillingApi'

type LimitKey = 'branches' | 'staff' | 'tills'
const KEYS: { key: LimitKey; label: string }[] = [
  { key: 'branches', label: 'Branches' },
  { key: 'staff', label: 'Staff' },
  { key: 'tills', label: 'Tills' },
]

/**
 * "Agree higher limits" — POST /superadmin/businesses/{id}/entitlement-changes.
 * An empty field clears the custom value so the plan limit applies again.
 */
export function BusinessEntitlementsForm({
  businessId,
  limits,
  usage,
  onSaved,
}: {
  businessId: string
  limits?: { branches: number; staff: number; tills: number }
  usage: { branches: number; staff: number; tills: number }
  onSaved: (message: string) => void
}) {
  const { session } = useAuth()
  const [draft, setDraft] = useState<Record<LimitKey, string>>({ branches: '', staff: '', tills: '' })
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const payload: EntitlementLimits = {}
    for (const { key, label } of KEYS) {
      const raw = draft[key].trim()
      if (!raw) {
        payload[key] = null
        continue
      }
      const value = Number(raw)
      if (!Number.isInteger(value) || value < 1) {
        setError(`${label} must be a whole number of at least 1, or empty to use the plan limit.`)
        return
      }
      payload[key] = value
    }
    if (!reason.trim()) {
      setError('Enter a reason. It is kept in the audit log.')
      return
    }
    const token = session?.token
    if (!token) return
    setSaving(true)
    setError(null)
    try {
      const result = await changeBusinessEntitlements(token, businessId, { limits: payload, reason })
      setReason('')
      setDraft({ branches: '', staff: '', tills: '' })
      const l = result.limits
      onSaved(
        l
          ? `Limits are now ${l.branches} branches, ${l.staff} staff and ${l.tills} tills.`
          : 'Saved the agreed limits.',
      )
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Could not change the limits.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">Agreed Limits</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          Set higher limits agreed with this business. Leave a field empty to use the plan limit.
        </p>
      </div>
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-xs">
          {error}
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {KEYS.map(({ key, label }) => (
          <label key={key} className="space-y-1 text-xs">
            <span className="font-semibold text-ink">{label}</span>
            <input
              type="number"
              min={1}
              step={1}
              value={draft[key]}
              onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
              placeholder={limits ? `Now ${limits[key]}` : 'Plan limit'}
              className="h-9 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
            <span className="block text-[11px] text-ink-muted tabular-nums">Using {usage[key]}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2 pt-1">
        <input
          type="text"
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason for the change *"
          className="h-9 flex-1 rounded-lg border border-divider bg-app px-3 text-xs text-ink"
        />
        <button
          type="submit"
          disabled={saving || !reason.trim()}
          className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Limits'}
        </button>
      </div>
    </form>
  )
}
