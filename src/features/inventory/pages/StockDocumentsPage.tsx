import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Input } from '../../../shared/ui/Input'
import { useAuth } from '../../auth/context/useAuth'
import { StockDocumentDetail } from '../components/StockDocumentDetail'
import { useInventory } from '../context/useInventory'
import type { StockDocumentKind, StockDocumentStatus } from '../types'

const primaryButton = 'rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
const selectClass = 'h-10 rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:outline-primary'

export function StockDocumentsPage({ kind }: { kind: StockDocumentKind }) {
  const { session } = useAuth()
  const [query] = useSearchParams()
  return <StockDocumentsWorkspace key={`${session?.user?.id}-${session?.activeBusiness.businessId}-${kind}-${query.get('entry')}-${query.get('branchId')}`} kind={kind} />
}

function StockDocumentsWorkspace({ kind }: { kind: StockDocumentKind }) {
  const [query] = useSearchParams()
  const { session } = useAuth()
  const { balances, documents, createDocument, canEdit } = useInventory()
  const branches = session?.activeBusiness.branches ?? []
  const linked = documents.find((d) => d.id === query.get('entry') && d.kind === kind)
  const [branchId, setBranchId] = useState(linked?.branchId || branches.find((b) => b.id === query.get('branchId'))?.id || session?.activeBranch?.id || branches[0]?.id || '')
  const [status, setStatus] = useState<StockDocumentStatus | 'all'>('all')
  const [creating, setCreating] = useState(false)
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [reference, setReference] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(linked?.id || null)
  const [error, setError] = useState('')
  const eligible = balances.filter((b) => b.branchId === branchId && (kind === 'opening' ? !b.initialized && b.onHand === 0 : b.initialized))
  const branchDocuments = documents.filter((d) => d.kind === kind && d.branchId === branchId)
  const filtered = branchDocuments.filter((d) => status === 'all' || d.status === status)
  const selected = branchDocuments.find((d) => d.id === selectedId)
  const title = kind === 'opening' ? 'Opening stock' : 'Stock counts'
  const pending = branchDocuments.filter((d) => d.status === 'In Review' || d.status === 'Approved').length
  const create = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const id = createDocument(kind, branchId, reference, selectedProducts)
      setSelectedId(id)
      setCreating(false)
      setReference('')
      setSelectedProducts([])
      setStatus('all')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create a stock entry.') }
  }
  const changeBranch = (id: string) => {
    setBranchId(id)
    setSelectedId(null)
    setCreating(false)
    setSelectedProducts([])
    setReference('')
    setError('')
  }

  return <div className="space-y-4 pb-8">
    <div className="flex flex-wrap justify-between items-start gap-3">
      <div><h1 className="font-heading text-xl font-bold text-ink">{title}</h1><p className="text-sm text-ink-muted mt-1 max-w-2xl">{kind === 'opening' ? 'Establish initial quantities for products without stock history, then review, approve and post the opening balances.' : 'Count physical stock, review differences against recorded balances, then approve and post the adjustments.'}</p></div>
      <Link to="/inventory" className="text-sm font-semibold text-primary underline">Stock balances &amp; ledger</Link>
    </div>
    <div className="flex flex-wrap gap-3 items-end justify-between rounded-xl border border-divider bg-surface p-4">
      <div className="flex flex-wrap gap-3">
        <div><label htmlFor="stock-entry-branch" className="block mb-1 text-xs font-semibold text-ink">Shop / branch</label><select id="stock-entry-branch" value={branchId} onChange={(e) => changeBranch(e.target.value)} className={`${selectClass} max-w-full`}>{branches.length === 0 && <option value="">No assigned shop</option>}{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label htmlFor="stock-entry-status" className="block mb-1 text-xs font-semibold text-ink">Entry status</label><select id="stock-entry-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectClass}>{(['all', 'Draft', 'In Review', 'Approved', 'Posted', 'Cancelled'] as const).map((state) => <option key={state} value={state}>{state === 'all' ? 'All statuses' : state}</option>)}</select></div>
      </div>
      <button type="button" className={primaryButton} disabled={!canEdit || !branchId} onClick={() => { setCreating(!creating); setSelectedProducts([]); setError('') }}>{creating ? 'Close new entry' : kind === 'opening' ? 'New opening-stock entry' : 'Start stock count'}</button>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {[[kind === 'opening' ? 'Products awaiting opening' : 'Products available to count', eligible.length], ['Awaiting approval / posting', pending], ['Posted entries', branchDocuments.filter((d) => d.status === 'Posted').length]].map(([label, value]) => <div key={label} className="rounded-xl border border-divider bg-surface p-4"><p className="text-xs text-ink-muted">{label}</p><p className="mt-1 font-heading text-xl font-bold text-ink">{value}</p></div>)}
    </div>
    {!canEdit && <Alert variant="info">Your current role can view stock entries. A stockkeeper, manager or owner can create them.</Alert>}
    {error && <Alert variant="danger">{error}</Alert>}
    {creating && <form onSubmit={create} className="rounded-xl border border-primary/25 bg-surface p-4 sm:p-5 space-y-4">
      <h2 className="font-heading text-base font-bold text-ink">{kind === 'opening' ? 'Prepare opening stock' : 'Prepare a stock count'}</h2>
      <Input label={kind === 'opening' ? 'Opening-stock reference' : 'Count reference'} placeholder={kind === 'opening' ? 'e.g. Initial stock — December setup' : 'e.g. Weekly stock count — 02 December'} value={reference} onChange={(e) => setReference(e.target.value)} required maxLength={120} />
      <p className="text-xs text-ink-muted">{kind === 'opening' ? 'Only products without prior stock activity are listed. Existing balances must be changed using a stock count or adjustment.' : 'Select the products you will count. Each count starts with a snapshot of the current on-hand balance.'}</p>
      {eligible.length === 0 ? <Alert variant="info">{kind === 'opening' ? 'All products in this shop already have stock history. Use a stock count to reconcile their balances.' : 'No initialized products are available. Post opening stock first.'}<Link to={kind === 'opening' ? '/inventory/counts' : '/inventory/opening-stock'} className="mt-2 block font-bold underline">{kind === 'opening' ? 'Go to stock counts' : 'Go to opening stock'}</Link></Alert> : <>
        <div className="flex flex-wrap justify-between items-center gap-2"><h3 className="text-sm font-semibold text-ink">Products ({selectedProducts.length} selected)</h3><button type="button" className="text-xs font-semibold text-primary underline" onClick={() => setSelectedProducts(selectedProducts.length === eligible.length ? [] : eligible.map((b) => b.id))}>{selectedProducts.length === eligible.length ? 'Clear selection' : 'Select all'}</button></div>
        <div className="grid sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto rounded-lg border border-divider p-2">
          {eligible.map((b) => <label key={b.id} className="flex gap-3 items-start rounded-lg p-3 hover:bg-app cursor-pointer"><input type="checkbox" className="mt-1 accent-primary" checked={selectedProducts.includes(b.id)} onChange={(e) => setSelectedProducts((prev) => e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id))} /><span className="min-w-0"><span className="block text-sm font-semibold text-ink break-words">{b.productName}</span><span className="block text-xs text-ink-muted break-all">{b.sku} · {b.onHand} on hand</span></span></label>)}
        </div>
        <button className={primaryButton} type="submit" disabled={selectedProducts.length === 0}>Create draft &amp; enter quantities</button>
      </>}
    </form>}
    <section aria-label="Stock entry history" className="rounded-xl border border-divider bg-surface p-4 space-y-3">
      <h2 className="font-heading text-base font-bold text-ink">{title} entries</h2>
      {filtered.length === 0 ? <p className="text-sm text-ink-muted">No entries match this shop and status. {branchDocuments.length === 0 ? 'Create an entry to begin.' : 'Choose another status to see your entries.'}</p> : <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((entry) => <button type="button" key={entry.id} onClick={() => { setSelectedId(entry.id); setCreating(false); setError('') }} aria-pressed={entry.id === selectedId} className={`rounded-lg border p-3 text-left space-y-1 cursor-pointer ${entry.id === selectedId ? 'border-primary bg-selected/50' : 'border-divider hover:bg-app'}`}><span className="flex flex-wrap justify-between gap-2 text-xs"><strong className="text-ink">{entry.id}</strong><span className={entry.status === 'Posted' ? 'text-emerald-700' : 'text-primary'}>{entry.status}</span></span><span className="block text-sm font-semibold text-ink break-words">{entry.reference}</span><span className="block text-xs text-ink-muted">{entry.lines.length} products · {entry.createdBy}</span></button>)}
      </div>}
    </section>
    {selected && <StockDocumentDetail key={selected.id} document={selected} />}
    <p className="text-xs text-ink-muted">Demo entries are saved in this browser across navigation and refresh. Sales, returns, transfers, receipts and adjustments require affected count lines to be reviewed again.</p>
  </div>
}
