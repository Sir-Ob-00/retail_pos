import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  listBusinessSupportSessions,
  revokeBusinessSupportSession,
  type LiveBusinessSupportSession,
} from '../api/businessGovernanceApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { XIcon } from '../../../shared/ui/icons'

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LiveBusinessSupportCard() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner'

  const [sessions, setSessions] = useState<LiveBusinessSupportSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [revokingSession, setRevokingSession] = useState<LiveBusinessSupportSession | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token || !businessId || !isOwner) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listBusinessSupportSessions(token, businessId, {
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setSessions(res.sessions)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load support sessions.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, isOwner])

  if (!isOwner) return null

  const handleRevoke = async (e: FormEvent) => {
    e.preventDefault()
    if (!revokingSession || busy) return
    setBusy(true)
    setError(null)
    try {
      const ended = await revokeBusinessSupportSession(
        token,
        businessId,
        revokingSession.id,
        revokeReason.trim() || undefined,
      )
      setSessions((prev) => prev.map((s) => (s.id === ended.id ? ended : s)))
      setRevokingSession(null)
      setRevokeReason('')
      setNotice('Support session ended immediately.')
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to end support session.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink">RetailPOS Support Access</h2>
        <p className="text-xs text-ink-muted">
          Track time-limited support sessions opened by RetailPOS operators and revoke active access at any time.
        </p>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="py-4 text-xs text-ink-muted">Loading support sessions...</div>
      ) : sessions.length === 0 ? (
        <div className="py-4 text-xs text-ink-muted">
          No support sessions have accessed this business.
        </div>
      ) : (
        <div className="divide-y divide-divider rounded-lg border border-divider">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink">{s.operator.fullName}</span>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                      s.status === 'active'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                        : 'bg-app text-ink-muted border border-divider'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
                <div className="text-ink-muted">{s.reason}</div>
                <div className="text-ink-muted">
                  Started {formatDateTime(s.startedAt)} · Expires {formatDateTime(s.expiresAt)} ·{' '}
                  {s.requestCount} request(s)
                  {s.endedBy ? ` · Ended by ${s.endedBy}` : ''}
                </div>
              </div>
              {s.status === 'active' && (
                <button
                  type="button"
                  onClick={() => setRevokingSession(s)}
                  className="h-8 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                >
                  End Access
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {revokingSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="End support session"
        >
          <form
            onSubmit={handleRevoke}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">End Support Access</h3>
                <p className="text-xs text-ink-muted">
                  Immediately revokes {revokingSession.operator.fullName}&apos;s active support session.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevokingSession(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Reason (optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g. Issue resolved"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokingSession(null)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Ending...' : 'End Session'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
