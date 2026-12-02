import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

const TRANSFER_PRODUCTS = [
  { name: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook },
  { name: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex },
  { name: 'ThinkPad X1 Carbon', sku: 'SKU-LPT-TPX1', image: PRODUCT_IMAGES.thinkpad },
  { name: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc },
  { name: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k },
  { name: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd },
]

export function NewTransferPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { branches, createTransfer } = useWorkspaceData()
  const activeBranches = branches.filter((b) => b.status === 'Active')

  const [fromBranch, setFromBranch] = useState(activeBranches[0]?.name || 'Osu Flagship')
  const [toBranch, setToBranch] = useState(activeBranches[1]?.name || 'East Legon Branch')
  const [productSku, setProductSku] = useState(TRANSFER_PRODUCTS[0].sku)
  const [qty, setQty] = useState('3')

  const selectedProduct =
    TRANSFER_PRODUCTS.find((p) => p.sku === productSku) || TRANSFER_PRODUCTS[0]

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const created = createTransfer({
      productName: selectedProduct.name,
      sku: selectedProduct.sku,
      image: selectedProduct.image,
      fromBranch,
      toBranch: toBranch === fromBranch ? 'East Legon Branch' : toBranch,
      qty: Math.max(1, Number.parseInt(qty, 10) || 1),
      actor: user?.fullName || 'Owner',
    })
    navigate('/inventory/transfers', {
      state: { notice: `Transfer ${created.id} created as Draft.` },
    })
  }

  return (
    <div className="space-y-4 pb-8 max-w-2xl">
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
          <p className="text-xs text-ink-muted">Move hardware between branches</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Source Branch</label>
            <select
              value={fromBranch}
              onChange={(e) => setFromBranch(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              {activeBranches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Destination Branch</label>
            <select
              value={toBranch}
              onChange={(e) => setToBranch(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              {activeBranches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink mb-1.5">Product</label>
            <select
              value={productSku}
              onChange={(e) => setProductSku(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              {TRANSFER_PRODUCTS.map((p) => (
                <option key={p.sku} value={p.sku}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Quantity</label>
            <input
              type="number"
              min="1"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-divider/70 bg-app/50 p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <ThumbnailImage src={selectedProduct.image} alt={selectedProduct.name} className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-ink text-sm truncate">{selectedProduct.name}</div>
              <div className="text-xs text-ink-muted">
                {fromBranch} &rarr; {toBranch}
              </div>
            </div>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary shrink-0">
            {qty || 1} units
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/inventory/transfers"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Create Transfer Draft</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default NewTransferPage
