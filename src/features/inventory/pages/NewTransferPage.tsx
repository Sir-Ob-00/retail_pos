import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { canonicalBranchId } from '../../branches/lib/archive'

const fieldClass = 'h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50'

export function NewTransferPage() {
  const { session, user } = useAuth()
  return <NewTransferWorkspace key={`${session?.activeBusiness.businessId}-${user?.id}`} />
}

function NewTransferWorkspace() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { branches, catalogue, balances, createTransfer } = useWorkspaceData()
  const assignedBranches = (session?.activeBusiness.branches || []).filter((assigned) =>
    branches.some((branch) => canonicalBranchId(branch.id) === assigned.id && branch.status === 'Active'))
  const initialSource = assignedBranches.find((b) => b.id === session?.activeBranch?.id) || assignedBranches[0]
  const initialDestination = assignedBranches.find((b) => b.id !== initialSource?.id)
  const [fromBranchId, setFromBranchId] = useState(initialSource?.id || '')
  const [toBranchId, setToBranchId] = useState(initialDestination?.id || '')
  const [productId, setProductId] = useState(() => catalogue.find((p) => p.status === 'Active' && p.trackStock &&
    initialDestination && balances.some((b) => b.productId === p.id && b.branchId === initialSource?.id && b.onHand > 0))?.id || '')
  const [qty, setQty] = useState('1')
  const [error, setError] = useState('')
  const source = assignedBranches.find((b) => b.id === fromBranchId)
  const destination = assignedBranches.find((b) => b.id === toBranchId && b.id !== fromBranchId)
  const transferableProducts = catalogue.filter((product) => product.status === 'Active' && product.trackStock &&
    destination && balances.some((b) => b.productId === product.id && b.branchId === source?.id && b.onHand > 0))
  const selectedProduct = transferableProducts.find((p) => p.id === productId)
  const sourceStock = balances.find((b) => b.productId === selectedProduct?.id && b.branchId === source?.id)?.onHand || 0
  const destinationStock = balances.find((b) => b.productId === selectedProduct?.id && b.branchId === destination?.id)?.onHand || 0
  const quantity = Number(qty)
  const validQuantity = Number.isSafeInteger(quantity) && quantity > 0 && quantity <= sourceStock
  const ready = Boolean(source && destination && selectedProduct && validQuantity)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!source || !destination) { setError('Select two different active branches assigned to you.'); return }
    if (!selectedProduct) { setError('Select an active stock-tracked product with available source stock.'); return }
    if (!validQuantity) { setError(`Enter a whole quantity between 1 and ${sourceStock}.`); return }
    try {
      const created = createTransfer({ productId: selectedProduct.id, fromBranchId: source.id, toBranchId: destination.id, quantity })
      navigate('/inventory/transfers', { state: { notice: `Transfer ${created.id} created as Draft. Stock changes when dispatched and received.` } })
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create transfer.') }
  }

  return <div className="space-y-4 pb-8 max-w-2xl">
    <div className="flex items-center gap-3">
      <Link to="/inventory/transfers" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink" aria-label="Back to transfers"><ArrowLeftIcon className="h-4.5 w-4.5" /></Link>
      <div><h1 className="font-heading text-lg sm:text-xl font-bold text-ink">New Stock Transfer</h1><p className="text-xs text-ink-muted">Move available products between your assigned branches</p></div>
    </div>
    {error && <Alert variant="danger">{error}</Alert>}
    {assignedBranches.length < 2 && <Alert variant="warning">You need access to at least two active branches to create a transfer. Ask the owner to review your branch assignments.</Alert>}
    <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block text-xs font-semibold text-ink">Source Branch
          <select className={`${fieldClass} mt-1.5`} value={source?.id || ''} required onChange={(e) => { setFromBranchId(e.target.value); setProductId(''); setError('') }}>
            <option value="" disabled>Select source branch</option>
            {assignedBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-ink">Destination Branch
          <select className={`${fieldClass} mt-1.5`} value={destination?.id || ''} required onChange={(e) => { setToBranchId(e.target.value); setProductId(''); setError('') }}>
            <option value="" disabled>Select destination branch</option>
            {assignedBranches.filter((b) => b.id !== fromBranchId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      </div>
      {source && destination && !transferableProducts.length && <Alert variant="info">No transferable stock is available for these branches. Receive stock or choose another source branch. <Link className="font-semibold underline" to="/inventory/receive">Receive goods</Link></Alert>}
      {productId && !selectedProduct && transferableProducts.length > 0 && <Alert variant="warning">The selected product is no longer available for this transfer. Choose another product.</Alert>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <label className="block text-xs font-semibold text-ink sm:col-span-2">Product
          <select className={`${fieldClass} mt-1.5`} value={selectedProduct?.id || ''} required disabled={!transferableProducts.length} onChange={(e) => setProductId(e.target.value)}>
            <option value="" disabled>{transferableProducts.length ? 'Select product' : 'No transferable products'}</option>
            {transferableProducts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-ink">Quantity
          <input type="number" className={`${fieldClass} mt-1.5 font-bold tabular-nums`} min="1" max={sourceStock || undefined} step="1" required disabled={!selectedProduct} value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
      </div>
      {selectedProduct && <div className="rounded-xl border border-divider bg-app/50 p-3.5 space-y-3">
        <div className="flex items-center gap-3"><ThumbnailImage src={selectedProduct.image} alt={selectedProduct.name} className="h-10 w-10 shrink-0" /><div><p className="font-semibold text-sm text-ink">{selectedProduct.name}</p><p className="text-xs text-ink-muted">{source?.name} &rarr; {destination?.name}</p></div></div>
        <div className="grid grid-cols-2 gap-3 text-xs"><div><p className="text-ink-muted">Available at source</p><p className="font-bold text-ink">{sourceStock} {selectedProduct.unit || 'Each'}</p>{validQuantity && <p className="text-ink-muted">After dispatch: {sourceStock - quantity}</p>}</div><div><p className="text-ink-muted">At destination</p><p className="font-bold text-ink">{destinationStock} {selectedProduct.unit || 'Each'}</p>{validQuantity && <p className="text-ink-muted">After full receipt: {destinationStock + quantity}</p>}</div></div>
      </div>}
      <p className="text-xs text-ink-muted">Creating a draft does not reserve or move stock. Dispatch rechecks availability and removes stock from the source. Receiving adds only the accepted quantity to the destination.</p>
      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
        <Link to="/inventory/transfers" className="inline-flex h-10 items-center rounded-lg border border-divider px-4 text-sm font-semibold text-ink">Cancel</Link>
        <button type="submit" disabled={!ready} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-40 disabled:cursor-not-allowed"><CheckCircleIcon className="h-4 w-4" />Create Transfer Draft</button>
      </div>
    </form>
  </div>
}
export default NewTransferPage
