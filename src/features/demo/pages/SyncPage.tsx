import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { ShoppingCartIcon, StoreIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { formatMoney } from '../../sales/data/mockSales'
import { useDemo } from '../context/useDemo'
import { SyncScenarioPanel } from '../sync/SyncScenarioPanel'
import { pendingEvent, resolveSyncReview } from '../sync/engine'

type QueueTab = 'all' | 'queued' | 'review' | 'accepted'

export function SyncPage() {
  const { state, mutate, persistenceError } = useDemo()
  const { session } = useAuth()
  const [params] = useSearchParams()

  const currency = session?.activeBusiness.currency || 'GHS'
  const requested =
    state.tills.find((t) => t.code === params.get('till'))?.code ||
    state.outbox.find((e) => e.payload.sale?.id === params.get('review'))?.tillCode

  const [selected, setSelected] = useState(requested ?? '')
  const [activeTab, setActiveTab] = useState<QueueTab>('all')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null)

  const branch = session?.activeBranch ?? session?.activeBusiness.branches[0]
  const till =
    state.tills.find((t) => t.code === selected) ??
    state.tills.find((t) => t.branchId === branch?.id) ??
    state.tills[0]

  const reviewer = can(session?.activeBusiness.role, 'sync.review')
  const allEvents = state.outbox.filter((e) => e.tillCode === till?.code).slice().reverse()

  const queuedCount = allEvents.filter(pendingEvent).length
  const reviewCount = allEvents.filter((e) => e.status === 'review').length
  const acceptedCount = allEvents.filter((e) => e.status === 'accepted').length

  const filteredEvents = allEvents.filter((e) => {
    if (activeTab === 'queued') return pendingEvent(e)
    if (activeTab === 'review') return e.status === 'review'
    if (activeTab === 'accepted') return e.status === 'accepted'
    return true
  })

  const resolve = (saleId: string, decision: 'accept' | 'investigate') => {
    try {
      mutate((s, a) =>
        resolveSyncReview(s, saleId, decision, reasons[saleId] ?? '', a, new Date().toISOString()),
      )
      setReasons((prev) => ({ ...prev, [saleId]: '' }))
      setNotice({
        variant: 'success',
        text:
          decision === 'accept'
            ? `Sale ${saleId} confirmed.`
            : `Sale ${saleId} kept under investigation.`,
      })
    } catch (e) {
      setNotice({
        variant: 'danger',
        text: e instanceof Error ? e.message : 'Review could not be saved.',
      })
    }
  }

  const connectionLabel = till?.revoked
    ? 'Revoked'
    : till?.connection === 'error'
      ? 'Server Error'
      : till?.connection === 'offline'
        ? 'Offline'
        : till?.connection === 'online'
          ? 'Online'
          : 'Syncing'

  return (
    <div className="space-y-5 pb-10">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Offline &amp; Sync
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center flex-1 sm:flex-none sm:w-56">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Assigned till"
              value={till?.code ?? ''}
              onChange={(e) => setSelected(e.target.value)}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              {state.tills.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.branchName} · {t.code}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <ShoppingCartIcon className="h-3.5 w-3.5" />
            <span>Open POS</span>
          </Link>
        </div>
      </div>

      {persistenceError && <Alert variant="danger">{persistenceError}</Alert>}
      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.text}
        </Alert>
      )}

      {/* Unified 4-Column Status Strip */}
      <section
        aria-label="Till sync summary"
        className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-divider rounded-xl border border-divider bg-surface"
      >
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">Connection</p>
          <p className="mt-1.5 font-heading text-lg font-bold text-ink flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionLabel === 'Online'
                  ? 'bg-emerald-600'
                  : connectionLabel === 'Offline'
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
              }`}
            />
            {connectionLabel}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">Queued</p>
          <p className="mt-1.5 font-heading text-lg font-bold text-ink tabular-nums">
            {queuedCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">Review Required</p>
          <p
            className={`mt-1.5 font-heading text-lg font-bold tabular-nums ${
              reviewCount > 0 ? 'text-amber-700' : 'text-ink'
            }`}
          >
            {reviewCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">Confirmed</p>
          <p className="mt-1.5 font-heading text-lg font-bold text-ink tabular-nums">
            {acceptedCount}
          </p>
        </div>
      </section>

      {/* Compact Controls Panel */}
      <SyncScenarioPanel key={till?.code} code={till?.code} hideQueueLink />

      {/* Structured Event Queue */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-divider px-4 pt-2">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'All Events', allEvents.length],
                ['queued', 'Queued', queuedCount],
                ['review', 'Review Required', reviewCount],
                ['accepted', 'Confirmed', acceptedCount],
              ] as const
            ).map(([key, label, count]) => {
              const active = activeTab === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`relative flex items-center gap-1.5 pb-3 pt-1 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      key === 'review' && count > 0 ? 'font-semibold text-amber-700' : 'text-ink-muted'
                    }`}
                  >
                    {count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">
            No sync events in this view.
          </p>
        ) : (
          <div className="divide-y divide-divider/70">
            {filteredEvents.map((event) => {
              const sale = state.sales.find((s) => s.id === event.payload.sale?.id)
              const reviews = state.syncReviews.filter((r) => r.eventId === event.id)
              const refId = sale?.id ?? event.payload.shift?.id ?? event.id

              return (
                <div key={event.id} className="p-4 space-y-3 hover:bg-app/30 transition-colors">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-mono text-xs text-ink-muted">#{event.sequence}</span>
                        <span className="font-semibold text-ink">{refId}</span>
                        <span className="rounded bg-app border border-divider/70 px-1.5 py-0.5 text-[11px] font-medium text-ink-muted capitalize">
                          {event.type.replace('_', ' ')}
                        </span>
                      </div>

                      {sale && (
                        <p className="text-xs text-ink">
                          {sale.cashierName} · {sale.tender} ·{' '}
                          <strong className="tabular-nums">
                            {currency} {formatMoney(sale.totalAmount)}
                          </strong>{' '}
                          <span className="text-ink-muted">
                            ({sale.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')})
                          </span>
                        </p>
                      )}

                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {new Date(event.createdAt).toLocaleString()} · {event.attempts}{' '}
                        {event.attempts === 1 ? 'attempt' : 'attempts'}
                        {event.acknowledgedAt &&
                          ` · confirmed ${new Date(event.acknowledgedAt).toLocaleTimeString()}`}
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          event.status === 'accepted'
                            ? 'bg-emerald-600'
                            : event.status === 'review'
                              ? 'bg-amber-500'
                              : 'bg-ink-muted'
                        }`}
                      />
                      <span
                        className={
                          event.status === 'review'
                            ? 'text-amber-800'
                            : event.status === 'accepted'
                              ? 'text-ink'
                              : 'text-ink-muted'
                        }
                      >
                        {event.status === 'accepted'
                          ? 'Confirmed'
                          : event.status === 'review'
                            ? 'Review Required'
                            : event.status}
                      </span>
                    </span>
                  </div>

                  {event.reviewNote && (
                    <p className="text-xs text-amber-800 bg-amber-50/70 border border-amber-200/80 rounded-lg px-3 py-2">
                      {event.reviewNote}
                    </p>
                  )}

                  {event.status === 'review' && sale && (
                    reviewer ? (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Review reason for ${sale.id}`}
                          placeholder="Enter review reason..."
                          value={reasons[sale.id] ?? ''}
                          onChange={(e) =>
                            setReasons({ ...reasons, [sale.id]: e.target.value })
                          }
                          className="h-9 flex-1 rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!reasons[sale.id]?.trim()}
                            onClick={() => resolve(sale.id, 'accept')}
                            className="h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-45 transition cursor-pointer"
                          >
                            Accept Sale
                          </button>
                          <button
                            type="button"
                            disabled={!reasons[sale.id]?.trim()}
                            onClick={() => resolve(sale.id, 'investigate')}
                            className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer"
                          >
                            Investigate
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Manager approval required to resolve this item.
                      </p>
                    )
                  )}

                  {reviews.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-divider/50">
                      {reviews.map((r, i) => (
                        <p key={i} className="text-[11px] text-ink-muted">
                          {new Date(r.at).toLocaleString()} · <strong>{r.actor}</strong> ({r.decision}):{' '}
                          {r.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
