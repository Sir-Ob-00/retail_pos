import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { useAuth } from '../../auth/context/useAuth'
import { staleStockLines } from '../context/stockLedger'
import { useInventory } from '../context/useInventory'
import type { StockDocument, StockDocumentAction } from '../types'

const primaryButton = 'rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
const secondaryButton = 'rounded-lg border border-divider bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-app disabled:opacity-40 cursor-pointer'
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`

export function StockDocumentDetail({ document }: { document: StockDocument }) {
  const inventory = useInventory()
  const { session } = useAuth()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const editable = document.status === 'Draft' && inventory.canEdit
  const terminal = document.status === 'Posted' || document.status === 'Cancelled'
  const stale = staleStockLines(inventory, document)
  const staleIds = new Set(stale.map((line) => line.balanceId))
  const counted = document.lines.filter((line) => line.counted !== null)
  const changed = counted.filter((line) => line.counted !== line.expected)
  const net = counted.reduce((total, line) => total + line.counted! - line.expected, 0)
  const timezone = session?.activeBusiness.timezone
  const date = (at: string) => new Date(at).toLocaleString('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' })
  const run = (action: StockDocumentAction) => {
    setError('')
    setNotice('')
    try {
      inventory.transitionDocument(document.id, action)
      const messages: Record<StockDocumentAction, string> = {
        submit: 'Submitted for review. Stock has not changed.',
        approve: 'Entry approved. Post it to update stock balances.',
        post: 'Entry posted. Stock balances and ledger movements are updated.',
        recount: 'Changed lines refreshed. Enter fresh quantities and submit for review again.',
        edit: 'Returned to draft. Previous approval has been cleared.',
        cancel: 'Entry cancelled. Stock has not changed.',
      }
      setNotice(messages[action])
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update this stock entry.') }
  }
  const update = (patch: Parameters<typeof inventory.updateDraft>[1]) => {
    setError('')
    setNotice('')
    try { inventory.updateDraft(document.id, patch) } catch (err) { setError(err instanceof Error ? err.message : 'Could not save draft.') }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); run('submit') }

  return (
    <section aria-label="Stock entry details" className="rounded-xl border border-primary/25 bg-surface shadow-2xs overflow-hidden">
      <div className="border-b border-divider bg-selected/40 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="font-heading text-base font-bold text-ink break-words">{document.id}</h2><p className="mt-1 text-sm text-ink break-words">{document.branchName} · {document.reference}</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${document.status === 'Posted' ? 'bg-emerald-100 text-emerald-800' : document.status === 'Cancelled' ? 'bg-app text-ink-muted' : 'bg-selected text-primary'}`}>{document.status}</span>
        </div>
        <p className="text-xs text-ink-muted">Created by {document.createdBy} · {date(document.createdAt)}</p>
        <ol aria-label="Stock entry stages" className="flex flex-wrap gap-2 text-xs font-semibold">
          {(['Draft', 'In Review', 'Approved', 'Posted'] as const).map((stage, index) => <li key={stage} aria-current={document.status === stage ? 'step' : undefined} className={`rounded-md px-2 py-1 ${document.status === stage ? 'bg-primary text-on-primary' : 'border border-divider text-ink-muted'}`}>{index + 1}. {stage}</li>)}
        </ol>
      </div>
      <div className="p-4 sm:p-5 space-y-4">
        {error && <Alert variant="danger">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}
        {!terminal && stale.length > 0 && <Alert variant="warning" title="Stock changed while this entry was open">
          {stale.length} product balance(s) changed. Previous approval cannot be used. {document.kind === 'opening' ? 'If stock has already been established, cancel this entry and create a new one for eligible products.' : 'Refresh the affected lines, recount them, and submit for review again.'}
          {inventory.canEdit && <button type="button" onClick={() => run('recount')} className="mt-2 block font-bold underline">Refresh affected lines &amp; recount</button>}
        </Alert>}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[[document.kind === 'opening' ? 'Products entered' : 'Products counted', `${counted.length}/${document.lines.length}`], ['Products with variance', String(changed.length)], ['Units added', String(changed.reduce((sum, line) => sum + Math.max(0, line.counted! - line.expected), 0))], ['Net adjustment', signed(net)]].map(([label, value]) => <div key={label} className="rounded-lg bg-app p-3"><div className="text-xs text-ink-muted">{label}</div><div className="mt-1 text-lg font-bold tabular-nums text-ink">{value}</div></div>)}
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_6rem_8rem_6rem] gap-3 px-3 text-xs font-semibold text-ink-muted"><span>Product</span><span>Expected</span><span>{document.kind === 'opening' ? 'Opening quantity' : 'Counted quantity'}</span><span>Variance</span></div>
          <div className="divide-y divide-divider rounded-lg border border-divider">
            {document.lines.map((line) => {
              const variance = line.counted === null ? null : line.counted - line.expected
              const current = inventory.balances.find((b) => b.id === line.balanceId)
              return <div key={line.balanceId} className={`grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_6rem_8rem_6rem] gap-3 p-3 items-center ${!terminal && staleIds.has(line.balanceId) ? 'bg-amber-50/50' : ''}`}>
                <div className="col-span-2 sm:col-span-1 flex items-center gap-3 min-w-0"><ThumbnailImage src={line.image} alt={line.productName} className="h-10 w-10 shrink-0" /><div className="min-w-0"><p className="text-sm font-semibold text-ink break-words">{line.productName}</p><p className="text-xs font-mono text-ink-muted break-all">{line.sku} ? {line.unit || 'Each'}</p>{!terminal && staleIds.has(line.balanceId) && <p className="text-xs text-amber-800">Changed · now {current?.onHand ?? 'unavailable'} {line.unit || 'Each'}</p>}</div></div>
                <div><span className="sm:hidden block text-xs text-ink-muted">Expected</span><span className="text-sm font-semibold text-ink tabular-nums">{line.expected}</span></div>
                <div>
                  <label className="sm:sr-only block text-xs text-ink-muted mb-1" htmlFor={`${document.id}-${line.balanceId}`}>{document.kind === 'opening' ? 'Opening quantity' : 'Counted quantity'}<span className="sr-only"> for {line.productName}</span></label>
                  {editable ? <input id={`${document.id}-${line.balanceId}`} type="number" min="0" max="999999999" step="1" required value={line.counted ?? ''} onChange={(e) => update({ quantities: { [line.balanceId]: e.target.value === '' ? null : Number(e.target.value) } })} className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:outline-primary" placeholder="Not entered" /> : <span id={`${document.id}-${line.balanceId}`} className="text-sm font-bold text-ink tabular-nums">{line.counted ?? 'Not entered'}</span>}
                </div>
                <div className="col-span-2 sm:col-span-1 flex sm:block justify-between"><span className="sm:hidden text-xs text-ink-muted">Variance</span><span className={`text-sm font-bold tabular-nums ${variance === null || variance === 0 ? 'text-ink-muted' : variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{variance === null ? '—' : signed(variance)}</span></div>
              </div>
            })}
          </div>
          <div>
            <label htmlFor={`${document.id}-note`} className="block text-xs font-semibold text-ink mb-1.5">{document.kind === 'count' ? 'Variance explanation / count notes' : 'Opening-stock notes'} {document.kind === 'count' && changed.length > 0 ? '(required)' : '(optional)'}</label>
            {editable ? <textarea id={`${document.id}-note`} value={document.note} onChange={(e) => update({ note: e.target.value })} maxLength={2000} required={document.kind === 'count' && changed.length > 0} rows={3} className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:outline-primary" placeholder="Explain shortages, surplus, damage, or the source of these opening balances." /> : <p id={`${document.id}-note`} className="text-sm text-ink whitespace-pre-wrap break-words">{document.note || 'No notes recorded.'}</p>}
          </div>
          {!terminal && <>
            <p className="text-xs text-ink-muted">{editable ? 'Enter every selected quantity, including 0 for none. Draft changes are kept while navigating this demo.' : document.status === 'In Review' ? 'Review expected quantities, entered quantities and variances before approval. Stock is unchanged until posting.' : 'Approved quantities will become the new on-hand balances when posted.'}</p>
            <div className="flex flex-wrap gap-2">
              {editable && <button type="submit" className={primaryButton} disabled={stale.length > 0}>Submit for review</button>}
              {document.status === 'In Review' && inventory.canApprove && <button type="button" className={primaryButton} disabled={stale.length > 0} onClick={() => run('approve')}>Approve entry</button>}
              {document.status === 'Approved' && inventory.canApprove && <button type="button" className={primaryButton} disabled={stale.length > 0} onClick={() => run('post')}>Post {document.kind === 'opening' ? 'opening balances' : 'count adjustments'}</button>}
              {!editable && inventory.canEdit && document.status !== 'Draft' && <button type="button" className={secondaryButton} onClick={() => run('edit')}>Return to draft</button>}
              {inventory.canEdit && <button type="button" className={secondaryButton} onClick={() => run('cancel')}>Cancel entry</button>}
            </div>
            {!inventory.canApprove && document.status !== 'Draft' && <p className="text-xs text-ink-muted">An owner or branch manager must approve and post this entry. <Link to="/approvals" className="text-primary underline">Track approval or preview the manager role</Link>.</p>}
          </>}
        </form>
        {document.status === 'Posted' && <Alert variant="success" title="Stock entry posted">
          {document.postedBy} posted this entry {document.postedAt && date(document.postedAt)}. {changed.length === 0 && document.kind === 'count' ? 'All quantities matched; no adjustment movements were needed.' : 'Balances and movement history have been updated.'} This entry is now read-only.
          <Link to="/inventory" className="mt-2 block font-bold underline">View stock balances &amp; ledger</Link>
        </Alert>}
        {document.status === 'Cancelled' && <Alert variant="info">This entry was cancelled without changing stock.</Alert>}
        <details className="rounded-lg border border-divider p-3">
          <summary className="text-sm font-semibold text-ink cursor-pointer">Entry activity ({document.history.length})</summary>
          <ol className="mt-3 space-y-2">{document.history.map((event, index) => <li key={index} className="text-xs text-ink-muted"><strong className="text-ink">{event.action}</strong> · {event.actor} · {date(event.at)}</li>)}</ol>
        </details>
      </div>
    </section>
  )
}
