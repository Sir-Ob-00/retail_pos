import { useSettings } from '../../settings/context/useSettings'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CategoryType } from '../../../app/context/workspaceDataDef'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import { validCash } from '../../sales/context/shiftLedger'

const IMAGE_CHOICES: { label: string; src: string }[] = [
  { label: 'Generic Product', src: '/images/products/generic-product.svg' },
  { label: 'MacBook Pro', src: PRODUCT_IMAGES.macbook },
  { label: 'Dell XPS', src: PRODUCT_IMAGES.dellXps },
  { label: 'ThinkPad', src: PRODUCT_IMAGES.thinkpad },
  { label: 'HP EliteBook', src: PRODUCT_IMAGES.hpElitebook },
  { label: 'Desktop Tower', src: PRODUCT_IMAGES.dellOptiplex },
  { label: 'Gaming PC', src: PRODUCT_IMAGES.gamingPc },
  { label: 'iMac 24"', src: PRODUCT_IMAGES.imac },
  { label: 'Mini PC', src: PRODUCT_IMAGES.miniPc },
  { label: '4K Monitor', src: PRODUCT_IMAGES.monitor4k },
  { label: 'UltraWide', src: PRODUCT_IMAGES.monitorUltrawide },
  { label: 'NVMe SSD', src: PRODUCT_IMAGES.nvmeSsd },
  { label: 'Keyboard', src: PRODUCT_IMAGES.keyboard },
  { label: 'Wireless Mouse', src: PRODUCT_IMAGES.mouse },
  { label: 'Wi-Fi Router', src: PRODUCT_IMAGES.wifiRouter },
]

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  return <ProductFormWorkspace key={`${session?.activeBusiness.businessId}-${id || 'new'}`} />
}

function ProductFormWorkspace() {
  const { settings } = useSettings()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { catalogue, catalogueCategories, productUnits, addProduct, updateProduct } = useWorkspaceData()
  const activeCategories = catalogueCategories.filter((o) => o.status === 'Active')
  const activeUnits = productUnits.filter((o) => o.status === 'Active')
  const currency = session?.activeBusiness.currency || 'GHS'

  const existing = id ? catalogue.find((c) => c.id === id) : undefined
  const isEditing = Boolean(existing)

  const [name, setName] = useState(existing?.name || '')
  const [sku, setSku] = useState(existing?.sku || '')
  const [barcode, setBarcode] = useState(existing?.barcode || '')
  const [category, setCategory] = useState<CategoryType>(existing?.category || activeCategories[0]?.name || '')
  const [unit, setUnit] = useState(existing?.unit || activeUnits.find((o) => o.name === 'Each')?.name || activeUnits[0]?.name || '')
  const [price, setPrice] = useState(existing ? String(existing.price) : '')
  const pricingBranches = session?.activeBusiness.branches || []
  const [branchPriceInputs, setBranchPriceInputs] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(existing?.branchPrices || {}).map(([branchId, value]) => [branchId, String(value)])))
  const [stock, setStock] = useState(existing ? String(existing.stock) : '10')
  const [reorder, setReorder] = useState(existing ? String(existing.reorderThreshold) : String(settings.inventory.defaultLowStockThreshold))
  const [trackStock, setTrackStock] = useState(existing?.trackStock ?? true)
  const [image, setImage] = useState<string>(existing?.image || '/images/products/generic-product.svg')
  const [error, setError] = useState<string | null>(null)

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Product not found.</Alert>
        <Link
          to="/catalogue"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Catalogue</span>
        </Link>
      </div>
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedSku = sku.trim().toUpperCase()
    const duplicateSku = trimmedSku
      ? catalogue.find(
          (i) => i.sku.trim().toUpperCase() === trimmedSku && i.id !== existing?.id,
        )
      : undefined
    if (duplicateSku) {
      setError(`SKU ${trimmedSku} is already assigned to ${duplicateSku.name}.`)
      return
    }

    const trimmedBarcode = barcode.trim()
    const duplicate = catalogue.find(
      (i) => i.barcode === trimmedBarcode && i.id !== existing?.id,
    )
    if (duplicate) {
      setError(`Barcode ${trimmedBarcode} is already assigned to ${duplicate.name}.`)
      return
    }

    const priceNum = Number(price)
    if (!price.trim() || !validCash(priceNum)) { setError('Enter a valid default price with at most two decimal places.'); return }
    const branchPrices = { ...existing?.branchPrices }
    for (const branch of pricingBranches) {
      const value = (branchPriceInputs[branch.id] || '').trim()
      if (!value) { delete branchPrices[branch.id]; continue }
      const amount = Number(value)
      if (!validCash(amount)) { setError(`Enter a valid price for ${branch.name}, or leave it blank to use the default.`); return }
      branchPrices[branch.id] = amount
    }
    const stockNum = Number.parseInt(stock, 10) || 0
    const reorderNum = Number.parseInt(reorder, 10) || 5

    try {
    if (existing) {
      updateProduct(existing.id, {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        barcode: trimmedBarcode,
        category,
        unit,
        price: priceNum,
        branchPrices,
        stock: stockNum,
        reorderThreshold: reorderNum,
        trackStock,
        image,
      })
      navigate('/catalogue', { state: { notice: `Updated ${name.trim()}.` } })
    } else {
      const created = addProduct({
        name: name.trim(),
        sku: sku.trim().toUpperCase() || `SKU-HW-${Date.now().toString().slice(-4)}`,
        barcode: trimmedBarcode || `8901009${Date.now().toString().slice(-3)}`,
        category,
        unit,
        price: priceNum,
        branchPrices,
        stock: stockNum,
        reorderThreshold: reorderNum,
        trackStock,
        image,
      })
      navigate('/catalogue', { state: { notice: `Added ${created.name} to catalogue.` } })
    }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save product pricing.') }
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Back Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
              {isEditing ? `Edit ${existing?.name}` : 'Add Product'}
            </h1>
            <p className="text-xs text-ink-muted">Catalogue item details, pricing &amp; photo</p>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="py-2.5 text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Main Form Card */}
        <div className="lg:col-span-8 rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">Product Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Peanut Butter 500g"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Category</label>
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryType)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="" disabled>Select category</option>
                  {activeCategories.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">SKU</label>
                <input
                  type="text"
                  required
                  placeholder="SKU-PRODUCT-001"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Barcode</label>
                <input
                  type="text"
                  required
                  placeholder="8901001015"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <label className="block text-xs font-semibold text-ink">Selling Unit
              <select required value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm">
                <option value="" disabled>Select selling unit</option>
                {activeUnits.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
              </select>
              <span className="mt-1 block font-normal text-ink-muted">Quantities are whole selling units. <Link to="/catalogue/options" className="text-primary underline">Manage categories and units</Link></span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-divider/60">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Default Selling Price ({currency})
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-3">
                <p className="text-xs font-semibold text-ink">Branch Prices (Optional)</p>
                <p className="text-xs text-ink-muted">Each override applies only to its named branch. Leave blank to use the default selling price. Saved receipt prices do not change.</p>
                {pricingBranches.map((branch) => <label key={branch.id} className="block text-xs font-semibold text-ink">{branch.name} ({currency})
                  <input type="number" min="0" step="0.01" placeholder="Use default price" value={branchPriceInputs[branch.id] ?? ''} onChange={(e) => setBranchPriceInputs((previous) => ({ ...previous, [branch.id]: e.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none" />
                </label>)}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  {isEditing ? 'Current Stock' : 'Opening Stock'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Low-Stock Reorder Alert
                </label>
                <input
                  type="number"
                  min="1"
                  value={reorder}
                  onChange={(e) => setReorder(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(e) => setTrackStock(e.target.checked)}
                className="h-4 w-4 rounded border-divider text-primary focus:ring-primary"
              />
              <span className="text-xs font-medium text-ink">
                Track inventory movements for this product
              </span>
            </label>

            {/* Studio Photo Picker */}
            <div className="pt-2 border-t border-divider/60">
              <label className="block text-xs font-semibold text-ink mb-2">Product Photo</label>
              <div className="grid grid-cols-5 sm:grid-cols-7 gap-2">
                {IMAGE_CHOICES.map((img) => (
                  <button
                    key={img.src}
                    type="button"
                    onClick={() => setImage(img.src)}
                    title={img.label}
                    className={`overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                      image === img.src
                        ? 'border-primary ring-2 ring-primary/25'
                        : 'border-divider/60 hover:border-primary/40'
                    }`}
                  >
                    <img src={img.src} alt={img.label} className="h-12 w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-divider">
            <Link
              to="/catalogue"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isEditing ? 'Save Changes' : 'Create Product'}</span>
            </button>
          </div>
        </div>

        {/* Live Card Preview */}
        <div className="lg:col-span-4 lg:sticky top-4 rounded-xl border border-divider bg-surface p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              POS Card Preview
            </span>
            <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
              {category || 'Category'} / {unit || 'Each'}
            </span>
          </div>
          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="relative h-44 w-full bg-app">
              <img src={image} alt={name || 'Product'} className="h-full w-full object-cover" />
              <span
                className={`absolute bottom-2.5 left-2.5 rounded-md px-2 py-0.5 text-[11px] font-bold text-white ${
                  trackStock ? 'bg-black/65' : 'bg-sky-700/90'
                }`}
              >
                {trackStock ? `${stock || 0} left` : 'Service'}
              </span>
            </div>
            <div className="p-3.5 space-y-1">
              <div className="font-mono text-[11px] text-ink-muted truncate">
                {sku.trim().toUpperCase() || 'SKU-PREVIEW'}
              </div>
              <div className="font-semibold text-ink text-sm truncate">
                {name.trim() || 'Untitled Product'}
              </div>
              <div className="font-heading text-lg font-extrabold text-primary tabular-nums">
                {currency} {formatMoney(Number.parseFloat(price) || 0)}
                {unit && unit !== 'Each' ? ` / ${unit}` : ''}
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default ProductFormPage
