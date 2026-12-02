import { useState } from 'react'
import { Link } from 'react-router'
import { can } from '../../auth/lib/permissions'
import { useSettings } from '../../settings/context/useSettings'
import { changeConnection, configureSync, expirePermit, pendingEvent, renewPermit, requestSync } from './engine'
import { useSyncDemo } from './useSyncDemo'
import type { DemoSyncOutcome } from './types'
import type { DemoState } from '../types'
import type { InventoryActor } from '../../inventory/types'

const button = 'rounded-lg border border-divider bg-surface px-3 py-2 text-sm disabled:opacity-50 cursor-pointer'
export function SyncScenarioPanel({ code }: { code?: string }) {
  const { till, state, mutate, persistenceError, offline, authorised, user, role } = useSyncDemo(code)
  const { settings } = useSettings()
  const [error, setError] = useState('')
  if (!till) return null
  const events = state.outbox.filter((e) => e.tillCode === till.code)
  const queued = events.filter(pendingEvent).length
  const review = events.filter((e) => e.status === 'review').length
  const busy = ['reconnecting', 'syncing'].includes(till.connection)
  const run = (action: (state: DemoState, actor: InventoryActor) => DemoState) => {
    try { mutate(action); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'Could not update sync.') }
  }
  return <section className="rounded-2xl border border-divider bg-surface p-4 space-y-3" aria-label="Offline and sync demo">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-ink">Offline & sync · {till.code}</h2><Link className="text-sm text-primary underline" to="/sync">Queue & review</Link></div>
    <p role="status" className="text-sm text-ink"><strong>{till.revoked ? 'Till revoked' : till.connection === 'error' ? 'Server unavailable' : till.connection}</strong> · {queued} queued · {review} review required · {events.filter((e) => e.status === 'accepted').length} confirmed</p>
    <p className="text-xs text-ink-muted">Browser demo with saved records on this browser. These controls simulate connectivity; no backend or payment processor is connected.</p>
    <div className="flex flex-wrap gap-2">
      <button className={button} disabled={till.connection === 'offline'} onClick={() => run((s, a) => changeConnection(s, till.code, 'offline', a, new Date().toISOString()))}>Go offline</button>
      <button className={button} disabled={till.connection === 'online' || busy} onClick={() => run((s, a) => changeConnection(s, till.code, 'online', a, new Date().toISOString()))}>Reconnect</button>
      <button className={button} onClick={() => run((s, a) => changeConnection(s, till.code, 'server_error', a, new Date().toISOString()))}>Server unavailable</button>
      <button className={button} disabled={!till.networkOnline || busy} onClick={() => run((s, a) => requestSync(s, till.code, a, new Date().toISOString()))}>{busy ? 'Sync in progress…' : 'Retry / sync now'}</button>
    </div>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label>Next upload <select aria-label="Next upload result" className={button + ' ml-2'} value={till.nextOutcome} onChange={(e) => run((s, a) => configureSync(s, till.code, { nextOutcome: e.target.value as DemoSyncOutcome }, a))}>
        <option value="success">Success</option><option value="server_error">Server failure</option><option value="review">Review required</option><option value="lost_ack">Lost acknowledgement</option>
      </select></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={till.autoSync} onChange={(e) => run((s, a) => configureSync(s, till.code, { autoSync: e.target.checked }, a))} />Automatic reconnect & retry</label>
    </div>
    {can(role, 'checkout') && <div className="space-y-2 text-sm">
      <p>Offline authorisation: <strong>{authorised ? 'Valid' : 'Missing or expired'}</strong>{user && till.permits[user.id] && ` · expires ${new Date(till.permits[user.id].expiresAt).toLocaleString()}`}. {offline ? 'Cash only, using the cached catalogue and stock.' : 'Open a shift online to cache the catalogue and get an 8-hour permit.'}</p>
      <div className="flex flex-wrap gap-2"><button className={button} disabled={offline || till.revoked} onClick={() => run((s, a) => renewPermit(s, till.code, a, new Date().toISOString(), settings.receipt))}>Renew authorisation online</button><button className={button} disabled={!user || !till.permits[user.id]} onClick={() => run((s, a) => expirePermit(s, till.code, a, new Date().toISOString()))}>Simulate expired authorisation</button></div>
      {offline && !authorised && <p className="text-amber-700">New checkout is blocked. Reconnect and renew. Existing receipts can still sync and your shift can still close.</p>}
    </div>}
    {(till.lastError || error || persistenceError) && <p role="alert" className="text-sm text-danger">{error || persistenceError || till.lastError}{till.retryAt && till.autoSync && ` Next automatic retry: ${new Date(till.retryAt).toLocaleTimeString()}.`}</p>}
  </section>
}
