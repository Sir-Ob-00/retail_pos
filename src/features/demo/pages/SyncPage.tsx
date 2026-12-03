import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { useDemo } from '../context/useDemo'
import { SyncScenarioPanel } from '../sync/SyncScenarioPanel'
import { resolveSyncReview } from '../sync/engine'

export function SyncPage() {
  const { state, mutate, persistenceError } = useDemo()
  const { session } = useAuth()
  const [params] = useSearchParams()
  const requested = state.tills.find((t) => t.code === params.get('till'))?.code || state.outbox.find((e) => e.payload.sale?.id === params.get('review'))?.tillCode
  const [selected, setSelected] = useState(requested ?? '')
  const branch = session?.activeBranch ?? session?.activeBusiness.branches[0]
  const till = state.tills.find((t) => t.code === selected) ?? state.tills.find((t) => t.branchId === branch?.id) ?? state.tills[0]
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const reviewer = can(session?.activeBusiness.role, 'sync.review')
  const events = state.outbox.filter((e) => e.tillCode === till?.code).slice().reverse()
  const resolve = (saleId: string, decision: 'accept' | 'investigate') => {
    try {
      mutate((s, a) => resolveSyncReview(s, saleId, decision, reasons[saleId] ?? '', a, new Date().toISOString()))
      setNotice(decision === 'accept' ? 'Transaction accepted. Its stock and cash were already recorded and have not been posted again.' : 'Investigation recorded. This transaction still requires review.')
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Review could not be saved.') }
  }
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold text-ink">Offline & sync</h1><p className="text-sm text-ink-muted">Open a shift online → go offline → take a cash sale → select an upload result → reconnect. Inspect retries and acknowledgements here.</p></div>
    <label className="block text-sm">Assigned till <select className="ml-2 rounded-lg border border-divider bg-surface p-2" value={till?.code ?? ''} onChange={(e) => setSelected(e.target.value)}>{state.tills.map((t) => <option key={t.code} value={t.code}>{t.branchName} · {t.code}</option>)}</select></label>
    <SyncScenarioPanel key={till?.code} code={till?.code} />
    {(notice || persistenceError) && <p role="status" className="rounded-xl border border-divider bg-surface p-3 text-sm">{persistenceError || notice}</p>}
    <div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg font-semibold">Saved event queue & acknowledgements</h2><Link to="/pos" className="text-primary underline">Return to checkout</Link></div>
    <p className="text-sm text-ink-muted">Queued sales already affect local stock, cash and provisional reports. Retry preserves event and receipt IDs. An acknowledgement confirms the saved transaction. Review decisions retain the original transaction and audit trail.</p>
    {!events.length && <p className="rounded-xl border border-divider p-5">No recorded events for this till yet.</p>}
    {events.map((event) => { const sale = state.sales.find((s) => s.id === event.payload.sale?.id); return <article key={event.id} className="rounded-xl border border-divider bg-surface p-4 space-y-2">
      <div className="flex flex-wrap justify-between gap-2"><strong className="break-all">#{event.sequence} · {event.type} · {sale?.id ?? event.payload.shift?.id}</strong><span className="font-semibold">{event.status === 'accepted' ? 'Confirmed' : event.status === 'review' ? 'Review required' : event.status}</span></div>
      <p className="text-xs text-ink-muted break-all">{event.id} · captured {new Date(event.createdAt).toLocaleString()} · {event.attempts} upload attempt(s){event.acknowledgedAt && ` · acknowledged ${new Date(event.acknowledgedAt).toLocaleString()}`}</p>
      {sale && <p className="text-sm">{sale.cashierName} · {sale.tender} · {sale.totalAmount.toFixed(2)} · {sale.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</p>}
      {event.reviewNote && <p className="text-sm text-amber-700">{event.reviewNote}</p>}
      {event.status === 'review' && sale && (reviewer ? <div className="space-y-2"><label className="block text-sm">Review reason<textarea aria-label={`Review reason for ${sale.id}`} className="mt-1 block w-full rounded-lg border border-divider bg-app p-2" value={reasons[sale.id] ?? ''} onChange={(e) => setReasons({ ...reasons, [sale.id]: e.target.value })} /></label><div className="flex flex-wrap gap-2"><button disabled={!reasons[sale.id]?.trim()} className="rounded-lg bg-primary px-3 py-2 text-white disabled:opacity-50" onClick={() => resolve(sale.id, 'accept')}>Accept recorded sale</button><button disabled={!reasons[sale.id]?.trim()} className="rounded-lg border border-divider px-3 py-2 disabled:opacity-50" onClick={() => resolve(sale.id, 'investigate')}>Keep under investigation</button></div></div> : <p className="text-sm">A manager for this shop must review this transaction. Retrying will not clear a review decision.</p>)}
      {state.syncReviews.filter((r) => r.eventId === event.id).map((r, i) => <p className="text-xs text-ink-muted" key={i}>{new Date(r.at).toLocaleString()} · {r.actor} · {r.decision}: {r.reason}</p>)}
    </article> })}
  </div>
}
