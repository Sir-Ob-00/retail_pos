import { useContext, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveNewTransferView } from '../components/LiveNewTransferView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon, StoreIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { canonicalBranchId } from '../../branches/lib/archive'

const fieldClass =
  'h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:opacity-50'

export function NewTransferPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveNewTransferView />
  }
  return <LegacyNewTransferPage />
}

function LegacyNewTransferPage() {
  const { session, user } = useAuth()
  return <NewTransferWorkspace key={`${session?.activeBusiness.businessId}-${user?.id}`} />
}

function NewTransferWorkspace() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { branches, catalogue, balances, createTransfer } = useWorkspaceData()
  const assignedBranches = (session?.activeBusiness.branches || []).filter((assigned) =>
    branches.some((branch) => canonicalBranchId(branch.id) === assigned.id && branch.status === 'Active'),
  )
  const initialSource = assignedBranches.find((b) => b.id === session?.activeBranch?.id) || assignedBranches[0]
  const initialDestination = assignedBranches.find((b) => b.id !== initialSource?.id)

  const [fromBranchId, setFromBranchId] = useState(initialSource?.id || '')
  const [toBranchId, setToBranchId] = useState(initialDestination?.id || '')
  const [productId, setProductId] = useState(
    () =>
      catalogue.find(
        (p) =>
          p.status === 'Active' &&
          p.trackStock &&
          initialDestination &&
          balances.some((b) => b.productId === p.id && b.branchId === initialSource?.id && b.onHand > 0),
      )?.id || '',
  )
  const [qty, setQty] = useState('1')
  const [error, setError] = useState('')

  const source = assignedBranches.find((b) => b.id === fromBranchId)
  const destination = assignedBranches.find((b) => b.id === toBranchId && b.id !== fromBranchId)
  const transferableProducts = catalogue.filter(
    (product) =>
      product.status === 'Active' &&
      product.trackStock &&
      destination &&
      balances.some((b) => b.productId === product.id && b.branchId === source?.id && b.onHand > 0),
  )
  const selectedProduct = transferableProducts.find((p) => p.id === productId)
  const sourceStock =
    balances.find((b) => b.productId === selectedProduct?.id && b.branchId === source?.id)?.onHand || 0
  const destinationStock =
    balances.find((b) => b.productId === selectedProduct?.id && b.branchId === destination?.id)?.onHand || 0
  const quantity = Number(qty)
  const validQuantity = Number.isSafeInteger(quantity) && quantity > 0 && quantity <= sourceStock
  const ready = Boolean(source && destination && selectedProduct && validQuantity)
  const unitLabel = selectedProduct?.unit || 'Each'

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!source || !destination) {
      setError('Select two different active branches assigned to you.')
      return
    }
    if (!selectedProduct) {
      setError('Select an active stock-tracked product with available source stock.')
      return
    }
    if (!validQuantity) {
      setError(`Enter a whole quantity between 1 and ${sourceStock}.`)
      return
    }
    try {
      const created = createTransfer({
        productId: selectedProduct.id,
        fromBranchId: source.id,
        toBranchId: destination.id,
        quantity,
      })
      navigate('/inventory/transfers', {
        state: {
          notice: `Transfer ${created.id} created as Draft. Stock changes when dispatched and received.`,
        },
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create transfer.')
    }
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          to="/inventory/transfers"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to transfers"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">New Stock Transfer</h1>
          <p className="text-xs text-ink-muted">
            Move available stock from one active shop to another
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError('')} className="text-sm">
          {error}
        </Alert>
      )}
      {assignedBranches.length < 2 && (
        <Alert variant="warning" className="text-sm">
          You need access to at least two active branches to create a transfer. Ask the owner to
          review your branch assignments.
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Card 1: Route */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Transfer Route</h2>
              <p className="text-xs text-ink-muted">Choose source and destination shops</p>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="transfer-source" className="block text-xs font-semibold text-ink mb-1.5">
                  Source Branch
                </label>
                <select
                  id="transfer-source"
                  className={fieldClass}
                  value={source?.id || ''}
                  required
                  onChange={(e) => {
                    setFromBranchId(e.target.value)
                    setProductId('')
                    setError('')
                  }}
                >
                  <option value="" disabled>
                    Select source branch
                  </option>
                  {assignedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="transfer-destination" className="block text-xs font-semibold text-ink mb-1.5">
                  Destination Branch
                </label>
                <select
                  id="transfer-destination"
                  className={fieldClass}
                  value={destination?.id || ''}
                  required
                  onChange={(e) => {
                    setToBranchId(e.target.value)
                    setProductId('')
                    setError('')
                  }}
                >
                  <option value="" disabled>
                    Select destination branch
                  </option>
                  {assignedBranches
                    .filter((b) => b.id !== fromBranchId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </section>

          {/* Card 2: Product & Quantity */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Product &amp; Quantity</h2>
              <p className="text-xs text-ink-muted">
                Only active, tracked products with available stock at the source shop are listed
              </p>
            </div>

            <div className="p-5 space-y-4">
              {source && destination && !transferableProducts.length && (
                <Alert variant="info" className="text-xs">
                  No transferable stock is available for these branches. Receive stock or choose
                  another source branch.{' '}
                  <Link className="font-semibold underline" to="/inventory/receive">
                    Receive goods
                  </Link>
                </Alert>
              )}
              {productId && !selectedProduct && transferableProducts.length > 0 && (
                <Alert variant="warning" className="text-xs">
                  The selected product is no longer available for this transfer. Choose another
                  product.
                </Alert>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="transfer-product" className="block text-xs font-semibold text-ink mb-1.5">
                    Product
                  </label>
                  <select
                    id="transfer-product"
                    className={fieldClass}
                    value={selectedProduct?.id || ''}
                    required
                    disabled={!transferableProducts.length}
                    onChange={(e) => setProductId(e.target.value)}
                  >
                    <option value="" disabled>
                      {transferableProducts.length ? 'Select product' : 'No transferable products'}
                    </option>
                    {transferableProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="transfer-qty" className="block text-xs font-semibold text-ink mb-1.5">
                    Quantity {selectedProduct ? `(max ${sourceStock})` : ''}
                  </label>
                  <input
                    id="transfer-qty"
                    type="number"
                    className={`${fieldClass} font-bold tabular-nums`}
                    min="1"
                    max={sourceStock || undefined}
                    step="1"
                    required
                    disabled={!selectedProduct}
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                </div>
              </div>

              <p className="text-xs text-ink-muted">
                Creating a draft does not reserve or move stock. Dispatch rechecks availability and
                removes stock from the source. Receiving adds only the accepted quantity to the
                destination.
              </p>
            </div>
          </section>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-divider bg-surface px-5 py-3.5 shadow-2xs">
            <Link
              to="/inventory/transfers"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={!ready}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Create Transfer Draft</span>
            </button>
          </div>
        </div>

        {/* Sticky Live Transfer Preview */}
        <div className="lg:col-span-4 lg:sticky top-4">
          <div className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <span className="text-xs font-bold uppercase tracking-wider text-ink">
                Transfer Preview
              </span>
              <span className="rounded-full bg-surface border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                Draft
              </span>
            </div>

            <div className="p-5 space-y-4">
              {selectedProduct ? (
                <>
                  <div className="flex items-center gap-3">
                    <ThumbnailImage
                      src={selectedProduct.image}
                      alt={selectedProduct.name}
                      className="h-12 w-12 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ink truncate">
                        {selectedProduct.name}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted truncate">
                        {selectedProduct.sku}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-divider/80 bg-app/45 px-3 py-2 text-xs font-semibold text-ink">
                    <span className="inline-flex items-center gap-1 truncate">
                      <StoreIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                      <span className="truncate">{source?.name}</span>
                    </span>
                    <ArrowRightIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="inline-flex items-center gap-1 truncate">
                      <StoreIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                      <span className="truncate">{destination?.name}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-divider p-3 space-y-0.5">
                      <p className="text-[11px] text-ink-muted">Available at source</p>
                      <p className="font-heading text-base font-extrabold text-ink tabular-nums">
                        {sourceStock} {unitLabel}
                      </p>
                      {validQuantity && (
                        <p className="text-[11px] text-amber-800 font-medium tabular-nums">
                          After dispatch: {sourceStock - quantity}
                        </p>
                      )}
                    </div>

                    <div className="rounded-lg border border-divider p-3 space-y-0.5">
                      <p className="text-[11px] text-ink-muted">At destination</p>
                      <p className="font-heading text-base font-extrabold text-ink tabular-nums">
                        {destinationStock} {unitLabel}
                      </p>
                      {validQuantity && (
                        <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
                          After full receipt: {destinationStock + quantity}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-ink-muted">
                  Choose source and destination shops and a product to preview stock impact before
                  creating the transfer draft.
                </p>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default NewTransferPage
