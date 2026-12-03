import { useState } from 'react'
import { Link } from 'react-router'
import { can } from '../../auth/lib/permissions'
import { useSettings } from '../../settings/context/useSettings'
import type { InventoryActor } from '../../inventory/types'
import { RefreshCwIcon, ShieldCheckIcon } from '../../../shared/ui/icons'
import type { DemoState } from '../types'
import {
  changeConnection,
  configureSync,
  expirePermit,
  pendingEvent,
  renewPermit,
  requestSync,
} from './engine'
import type { DemoSyncOutcome } from './types'
import { useSyncDemo } from './useSyncDemo'

export function SyncScenarioPanel({
  code,
  hideQueueLink = false,
}: {
  code?: string
  hideQueueLink?: boolean
}) {
  const { till, state, mutate, persistenceError, offline, authorised, user, role } =
    useSyncDemo(code)
  const { settings } = useSettings()
  const [error, setError] = useState('')

  if (!till) return null

  const events = state.outbox.filter((e) => e.tillCode === till.code)
  const queued = events.filter(pendingEvent).length
  const review = events.filter((e) => e.status === 'review').length
  const busy = ['reconnecting', 'syncing'].includes(till.connection)

  const run = (action: (state: DemoState, actor: InventoryActor) => DemoState) => {
    try {
      mutate(action)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update sync.')
    }
  }

  const statusLabel = till.revoked
    ? 'Revoked'
    : till.connection === 'error'
      ? 'Server Error'
      : till.connection === 'online'
        ? 'Online'
        : till.connection === 'offline'
          ? 'Offline'
          : 'Syncing'

  const statusDot =
    till.revoked || till.connection === 'error'
      ? 'bg-rose-600'
      : till.connection === 'offline'
        ? 'bg-amber-500'
        : 'bg-emerald-600'

  const permitExpiry = user && till.permits[user.id]
    ? new Date(till.permits[user.id].expiresAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null

  return (
    <section
      aria-label="Till sync controls"
      className="rounded-xl border border-divider bg-surface overflow-hidden mb-4"
    >
      {/* Top Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/80 px-4 py-2.5 bg-app/40">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-mono font-semibold text-ink">{till.code}</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className={`h-2 w-2 rounded-full ${statusDot}`} />
            {statusLabel}
          </span>
          <span className="text-ink-muted tabular-nums">
            {queued} queued
            {review > 0 ? ` · ${review} review` : ''}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 text-ink-muted cursor-pointer">
            <input
              type="checkbox"
              checked={till.autoSync}
              onChange={(e) =>
                run((s, a) => configureSync(s, till.code, { autoSync: e.target.checked }, a))
              }
              className="accent-primary"
            />
            <span>Auto-retry</span>
          </label>
          {!hideQueueLink && (
            <Link to="/sync" className="font-semibold text-primary hover:underline">
              Sync Queue
            </Link>
          )}
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-divider/70">
        {/* Connection & Upload Controls */}
        <div className="lg:col-span-7 p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex rounded-lg border border-divider bg-app p-0.5 text-xs font-medium">
            <button
              type="button"
              disabled={till.connection === 'online' || busy}
              onClick={() =>
                run((s, a) =>
                  changeConnection(s, till.code, 'online', a, new Date().toISOString()),
                )
              }
              className={`rounded-md px-2.5 py-1.5 transition cursor-pointer ${
                till.connection === 'online'
                  ? 'bg-surface text-ink font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink disabled:opacity-50'
              }`}
            >
              Online
            </button>
            <button
              type="button"
              disabled={till.connection === 'offline'}
              onClick={() =>
                run((s, a) =>
                  changeConnection(s, till.code, 'offline', a, new Date().toISOString()),
                )
              }
              className={`rounded-md px-2.5 py-1.5 transition cursor-pointer ${
                till.connection === 'offline'
                  ? 'bg-surface text-ink font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink disabled:opacity-50'
              }`}
            >
              Offline
            </button>
            <button
              type="button"
              onClick={() =>
                run((s, a) =>
                  changeConnection(s, till.code, 'server_error', a, new Date().toISOString()),
                )
              }
              className={`rounded-md px-2.5 py-1.5 transition cursor-pointer ${
                till.connection === 'error'
                  ? 'bg-surface text-rose-700 font-semibold shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Server Error
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Next upload result"
              value={till.nextOutcome}
              onChange={(e) =>
                run((s, a) =>
                  configureSync(s, till.code, { nextOutcome: e.target.value as DemoSyncOutcome }, a),
                )
              }
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="success">Upload: Success</option>
              <option value="server_error">Upload: Server Error</option>
              <option value="review">Upload: Review Needed</option>
              <option value="lost_ack">Upload: Lost Ack</option>
            </select>

            <button
              type="button"
              disabled={!till.networkOnline || busy}
              onClick={() => run((s, a) => requestSync(s, till.code, a, new Date().toISOString()))}
              className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-45 transition cursor-pointer"
            >
              <RefreshCwIcon className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>{busy ? 'Syncing…' : 'Sync Now'}</span>
            </button>
          </div>
        </div>

        {/* Offline Permit Controls */}
        {can(role, 'checkout') && (
          <div className="lg:col-span-5 p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <ShieldCheckIcon
                className={`h-4 w-4 shrink-0 ${authorised ? 'text-emerald-600' : 'text-amber-600'}`}
              />
              <div className="min-w-0">
                <span className="font-semibold text-ink">
                  Permit: {authorised ? 'Valid' : 'Expired'}
                </span>
                {permitExpiry && (
                  <span className="ml-1.5 text-ink-muted">· exp {permitExpiry}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={offline || till.revoked}
                onClick={() =>
                  run((s, a) =>
                    renewPermit(s, till.code, a, new Date().toISOString(), settings.receipt),
                  )
                }
                className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer"
              >
                Renew
              </button>
              <button
                type="button"
                disabled={!user || !till.permits[user.id]}
                onClick={() =>
                  run((s, a) => expirePermit(s, till.code, a, new Date().toISOString()))
                }
                className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-45 transition cursor-pointer"
              >
                Expire
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Conditional Alerts Only */}
      {offline && !authorised && can(role, 'checkout') && (
        <div className="border-t border-amber-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-900">
          Offline permit expired — reconnect and renew to resume checkout.
        </div>
      )}
      {(till.lastError || error || persistenceError) && (
        <div role="alert" className="border-t border-rose-200 bg-rose-50/70 px-4 py-2 text-xs text-rose-800">
          {error || persistenceError || till.lastError}
          {till.retryAt && till.autoSync && (
            <span className="ml-1.5 text-rose-700/80">
              Next retry at {new Date(till.retryAt).toLocaleTimeString()}.
            </span>
          )}
        </div>
      )}
    </section>
  )
}
