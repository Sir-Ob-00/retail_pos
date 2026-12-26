import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  createProduct,
  deleteProductImage,
  fromMinorUnits,
  getProduct,
  listCategories,
  listUnits,
  toMinorUnits,
  updateProduct,
  uploadProductImage,
  type LiveCategory,
  type LiveProduct,
  type LiveProductImage,
  type LiveUnit,
} from '../api/catalogueApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { listInventoryBalances, type LiveStockBalance } from '../../inventory/api/inventoryApi'
import {
  approveStockDocument,
  createStockDocument,
  generateStockDocIdempotencyKey,
  postStockDocument,
  submitStockDocument,
  updateStockDocument,
} from '../../inventory/api/stockDocumentsApi'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024

export function LiveProductFormView() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session } = useAuth()
  const isEdit = Boolean(id)

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const exponent = session?.activeBusiness.currencyExponent ?? 2
  const role = session?.activeBusiness.role
  const stockBranches = session?.activeBusiness.branches ?? []
  const canEnterStock = role === 'business_owner' || role === 'branch_manager' || role === 'stockkeeper'
  const canPostStock = role === 'business_owner' || role === 'branch_manager'

  const [existing, setExisting] = useState<LiveProduct | null>(null)
  const [categories, setCategories] = useState<LiveCategory[]>([])
  const [units, setUnits] = useState<LiveUnit[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [barcode, setBarcode] = useState('')
  // ?categoryId= preselects the category when adding from a category page.
  const [categoryId, setCategoryId] = useState(() => (id ? '' : searchParams.get('categoryId') || ''))
  const [unitId, setUnitId] = useState('')
  const [defaultPrice, setDefaultPrice] = useState('')
  const [costPrice, setCostPrice] = useState('')
  const [taxable, setTaxable] = useState(true)
  const [trackStock, setTrackStock] = useState(true)
  const [reorderThreshold, setReorderThreshold] = useState('10')
  const [openingStock, setOpeningStock] = useState('')
  /** Current balances of this product by branch (edit only). */
  const [balancesByBranch, setBalancesByBranch] = useState<Record<string, LiveStockBalance>>({})
  const [stockBranchId, setStockBranchId] = useState(
    () => session?.activeBranch?.id || session?.activeBusiness.branches?.[0]?.id || '',
  )
  const [image, setImage] = useState<LiveProductImage | null>(null)
  const [uploadedUnattachedId, setUploadedUnattachedId] = useState<string | null>(null)

  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isStale, setIsStale] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const [catRes, unitRes, prodRes] = await Promise.all([
          listCategories(token, businessId, { status: 'active', limit: 100, signal: controller.signal }),
          listUnits(token, businessId, { status: 'active', limit: 100, signal: controller.signal }),
          isEdit && id ? getProduct(token, businessId, id, controller.signal) : Promise.resolve(null),
        ])
        if (!active) return
        setCategories(catRes.categories)
        setUnits(unitRes.units)
        if (prodRes) {
          setExisting(prodRes)
          setName(prodRes.name)
          setDescription(prodRes.description || '')
          setBarcode(prodRes.barcode || '')
          setCategoryId(prodRes.category?.id || '')
          setUnitId(prodRes.unit?.id || '')
          setDefaultPrice(fromMinorUnits(prodRes.defaultPriceMinor, exponent))
          setCostPrice(
            typeof prodRes.costPriceMinor === 'number'
              ? fromMinorUnits(prodRes.costPriceMinor, exponent)
              : '',
          )
          setTaxable(prodRes.taxable)
          setTrackStock(prodRes.trackStock)
          setReorderThreshold(String(prodRes.reorderThreshold ?? 0))
          setImage(prodRes.image)
        } else {
          const eachUnit = unitRes.units.find((u) => u.name.toLowerCase() === 'each') || unitRes.units[0]
          if (eachUnit) setUnitId((prev) => prev || eachUnit.id)
        }
        setError(null)
        setIsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load product form data.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, isEdit, id, exponent, reloadTick])

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setError('Product image must be a JPG, PNG, or WebP file.')
      return
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setError('Product image must be 5 MB or smaller.')
      return
    }
    setIsUploadingImage(true)
    setError(null)
    try {
      const uploaded = await uploadProductImage(token, businessId, file)
      setImage(uploaded)
      setUploadedUnattachedId(uploaded.id)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not upload product image.'))
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleRemoveImage = async () => {
    const currentId = image?.id
    setImage(null)
    // Only delete immediately if it was newly uploaded and never attached to a saved product
    if (currentId && currentId === uploadedUnattachedId) {
      setUploadedUnattachedId(null)
      try {
        await deleteProductImage(token, businessId, currentId)
      } catch {
        // Non-fatal: unattached images auto-expire after 24h
      }
    }
  }

  useEffect(() => {
    if (!isEdit || !id || !token || !businessId || !canEnterStock) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryBalances(token, businessId, {
          productId: id,
          productStatus: 'all',
          limit: 100,
          signal: controller.signal,
        })
        const map: Record<string, LiveStockBalance> = {}
        for (const b of res.balances) map[b.branch.id] = b
        setBalancesByBranch(map)
      } catch {
        // Best effort: without balances the field still works, it just shows no current value.
      }
    })()
    return () => controller.abort()
  }, [isEdit, id, token, businessId, canEnterStock])

  const currentBalance = balancesByBranch[stockBranchId]

  /**
   * Opening stock is set through an "opening" stock document (draft → quantities → submit →
   * approve → post). Stockkeepers can only submit; an owner or manager approves and posts it.
   * The product already exists at this point, so failures are reported, not thrown.
   */
  const postOpeningStock = async (
    productId: string,
    productName: string,
    quantity: number,
    kind: 'opening' | 'count' = 'opening',
  ): Promise<string> => {
    const branchName = stockBranches.find((b) => b.id === stockBranchId)?.name || 'the branch'
    const label = isEdit ? 'Saved' : 'Created'
    try {
      let doc = await createStockDocument(token, businessId, {
        kind,
        branchId: stockBranchId,
        productIds: [productId],
        reference: `${kind === 'opening' ? 'Opening stock' : 'Stock update'}: ${productName}`.slice(0, 80),
      })
      doc = await updateStockDocument(token, businessId, doc.id, doc.version, {
        lines: [{ productId, countedQuantity: quantity }],
        // A count with a difference needs a note before it can be submitted.
        note: kind === 'count' ? 'Stock quantity set from the product edit page.' : undefined,
      })
      doc = await submitStockDocument(token, businessId, doc.id, doc.version)
      if (!canPostStock) {
        return `${label} product "${productName}". Stock of ${quantity} at ${branchName} was sent for approval.`
      }
      doc = await approveStockDocument(token, businessId, doc.id, doc.version)
      await postStockDocument(token, businessId, doc.id, doc.version, generateStockDocIdempotencyKey())
      return `${label} product "${productName}" with ${quantity} in stock at ${branchName}.`
    } catch (err) {
      return `${label} product "${productName}", but the stock was not saved: ${extractErrorMessage(err, 'unknown error')}. Set it from Inventory → Stock Counts.`
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setIsStale(false)

    const nextFieldErrors: Record<string, string> = {}
    if (!name.trim() || name.trim().length > 160) {
      nextFieldErrors.name = 'Product name must be 1–160 characters.'
    }
    if (description.trim().length > 1000) {
      nextFieldErrors.description = 'Description must be 1,000 characters or fewer.'
    }
    const defaultPriceMinor = toMinorUnits(defaultPrice, exponent)
    if (defaultPriceMinor === null || defaultPriceMinor > 1000000000) {
      nextFieldErrors.defaultPriceMinor = 'Enter a valid non-negative selling price.'
    }
    const costPriceMinor = costPrice.trim() ? toMinorUnits(costPrice, exponent) : null
    if (costPrice.trim() && (costPriceMinor === null || costPriceMinor > 1000000000)) {
      nextFieldErrors.costPriceMinor = 'Enter a valid non-negative cost price.'
    }
    const openingQty = openingStock.trim() === '' ? null : Number(openingStock)
    if (trackStock && openingQty !== null) {
      if (!Number.isFinite(openingQty) || openingQty < 0 || openingQty > 1_000_000) {
        nextFieldErrors.openingStock = 'Opening stock must be a number from 0 to 1,000,000.'
      } else if (!stockBranchId) {
        nextFieldErrors.openingStock = 'Choose the branch that holds this stock.'
      }
    }
    const threshold = Number(reorderThreshold)
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1000000) {
      nextFieldErrors.reorderThreshold = 'Reorder level must be a whole number (0–1,000,000).'
    }

    if (Object.keys(nextFieldErrors).length > 0 || defaultPriceMinor === null) {
      setFieldErrors(nextFieldErrors)
      return
    }

    setIsSubmitting(true)
    try {
      if (isEdit && id) {
        const version = existing?.version
        if (typeof version !== 'number') {
          setError('Missing product version (If-Match). Reload and try again.')
          setIsStale(true)
          setIsSubmitting(false)
          return
        }
        const updated = await updateProduct(token, businessId, id, version, {
          name,
          // Sent only when changed, so edits keep working before the backend accepts it.
          description: description.trim() !== (existing?.description || '').trim() ? description : undefined,
          barcode: barcode.trim() || null,
          categoryId: categoryId || null,
          unitId: unitId || undefined,
          defaultPriceMinor,
          costPriceMinor,
          taxable,
          trackStock,
          reorderThreshold: threshold,
          imageId: image?.id ?? null,
        })
        let editNotice: string | null = null
        if (updated.trackStock && openingQty !== null && canEnterStock) {
          const balance = balancesByBranch[stockBranchId]
          if (!balance || !balance.initialized) {
            if (openingQty > 0) editNotice = await postOpeningStock(updated.id, updated.name, openingQty, 'opening')
          } else if (balance.onHand !== openingQty) {
            editNotice = await postOpeningStock(updated.id, updated.name, openingQty, 'count')
          }
        }
        if (editNotice) {
          navigate(`/catalogue/${updated.id}`, { state: { notice: editNotice } })
          return
        }
        navigate(`/catalogue/${updated.id}`, {
          state: { notice: `Updated product "${updated.name}".` },
        })
        return
      }

      const created = await createProduct(token, businessId, {
        name,
        description,
        barcode: barcode.trim() || null,
        categoryId: categoryId || null,
        unitId: unitId || undefined,
        defaultPriceMinor,
        costPriceMinor,
        taxable,
        trackStock,
        reorderThreshold: threshold,
        imageId: image?.id ?? null,
      })
      let notice = `Created product "${created.name}".`
      if (trackStock && openingQty !== null && openingQty > 0 && canEnterStock) {
        notice = await postOpeningStock(created.id, created.name, openingQty)
      }
      // Opened from a category page: go back there so work continues inside the category.
      const fromCategory = searchParams.get('categoryId')
      if (fromCategory && created.category?.id === fromCategory) {
        navigate(`/catalogue/categories/${fromCategory}`, { state: { notice } })
      } else {
        navigate(`/catalogue/${created.id}`, { state: { notice } })
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_BARCODE') setFieldErrors({ barcode: err.message })
        else if (err.code === 'INVALID_CATEGORY') setFieldErrors({ categoryId: err.message })
        else if (err.code === 'INVALID_UNIT') setFieldErrors({ unitId: err.message })
        else if (err.code === 'PRECONDITION_FAILED') setIsStale(true)
        else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const f of err.details.fields) {
            if (f.path) mapped[f.path] = f.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, `Could not ${isEdit ? 'update' : 'create'} product.`))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to={
            isEdit && id
              ? `/catalogue/${id}`
              : searchParams.get('categoryId')
                ? `/catalogue/categories/${searchParams.get('categoryId')}`
                : '/catalogue'
          }
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Catalogue"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isEdit ? `Edit ${existing?.name || 'Product'}` : 'Add Product'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEdit
              ? 'Update product identity, default pricing, image, and tracking rules'
              : 'Create a product in your business catalogue and set its opening stock'}
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {isStale && (
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true)
                  setReloadTick((n) => n + 1)
                }}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
              >
                Reload Latest
              </button>
            )}
          </div>
        </Alert>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-divider bg-surface p-8 text-center text-xs text-ink-muted">
          Loading product form...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5"
        >
          {/* Product Image */}
          <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-divider/70">
            {image?.thumbnailUrl ? (
              <img
                src={image.thumbnailUrl}
                alt={name || 'Product'}
                className="h-16 w-16 rounded-xl object-cover border border-divider shrink-0"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-app border border-divider text-xs font-bold text-ink-muted">
                No Photo
              </div>
            )}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-ink">
                Product Image <span className="font-normal text-ink-muted">(JPG, PNG, WebP ≤ 5 MB)</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer">
                  <span>{isUploadingImage ? 'Uploading...' : image ? 'Replace Image' : 'Upload Image'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={isUploadingImage}
                    onChange={(e) => void handleImageChange(e)}
                    className="sr-only"
                  />
                </label>
                {image && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveImage()}
                    className="inline-flex h-8 items-center rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="prod-name" className="text-xs font-semibold text-ink">
                Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Indomie Chicken 70g"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.name && <p className="text-xs text-rose-700">{fieldErrors.name}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="prod-description" className="text-xs font-semibold text-ink">
                  Description <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">{description.length}/1000</span>
              </div>
              <textarea
                id="prod-description"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Instant noodles, chicken flavour, 70g pack"
                className="w-full rounded-lg border border-divider bg-surface px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-y"
              />
              {fieldErrors.description && <p className="text-xs text-rose-700">{fieldErrors.description}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-barcode" className="text-xs font-semibold text-ink">
                Barcode <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="prod-barcode"
                type="text"
                maxLength={64}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="e.g. 6151100001234"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.barcode && <p className="text-xs text-rose-700">{fieldErrors.barcode}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-cat" className="text-xs font-semibold text-ink">
                Category
              </label>
              <select
                id="prod-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="">Uncategorised</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {fieldErrors.categoryId && (
                <p className="text-xs text-rose-700">{fieldErrors.categoryId}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-unit" className="text-xs font-semibold text-ink">
                Selling Unit
              </label>
              <select
                id="prod-unit"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              {fieldErrors.unitId && <p className="text-xs text-rose-700">{fieldErrors.unitId}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-price" className="text-xs font-semibold text-ink">
                Default Selling Price ({currency}) *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={defaultPrice}
                onChange={(e) => setDefaultPrice(e.target.value)}
                placeholder="0.00"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.defaultPriceMinor && (
                <p className="text-xs text-rose-700">{fieldErrors.defaultPriceMinor}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-cost" className="text-xs font-semibold text-ink">
                Cost Price ({currency}){' '}
                <span className="font-normal text-ink-muted">(optional; hidden from cashiers)</span>
              </label>
              <input
                id="prod-cost"
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.costPriceMinor && (
                <p className="text-xs text-rose-700">{fieldErrors.costPriceMinor}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-reorder" className="text-xs font-semibold text-ink">
                Default Reorder Threshold
              </label>
              <input
                id="prod-reorder"
                type="number"
                min={0}
                max={1000000}
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.reorderThreshold && (
                <p className="text-xs text-rose-700">{fieldErrors.reorderThreshold}</p>
              )}
            </div>

            {trackStock && canEnterStock && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="prod-opening-stock" className="text-xs font-semibold text-ink">
                    {isEdit ? 'Stock on Hand' : 'Opening Stock (quantity on hand)'}
                  </label>
                  <input
                    id="prod-opening-stock"
                    type="number"
                    min={0}
                    max={1000000}
                    step="any"
                    value={openingStock}
                    onChange={(e) => setOpeningStock(e.target.value)}
                    placeholder={
                      isEdit && currentBalance?.initialized ? `Now ${currentBalance.onHand}` : 'e.g. 50'
                    }
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                  />
                  {fieldErrors.openingStock ? (
                    <p className="text-xs text-rose-700">{fieldErrors.openingStock}</p>
                  ) : (
                    <p className="text-[11px] text-ink-muted">
                      {isEdit
                        ? currentBalance?.initialized
                          ? `Currently ${currentBalance.onHand} at this branch. Enter the new total to recount it, or leave empty to keep it.`
                          : 'No stock recorded at this branch yet. Enter the quantity to set opening stock.'
                        : canPostStock
                          ? 'Posted to stock as soon as the product is created. Leave empty to add later.'
                          : 'Sent to an owner or manager for approval after the product is created.'}
                      {isEdit && !canPostStock ? ' An owner or manager approves the change.' : ''}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prod-stock-branch" className="text-xs font-semibold text-ink">
                    Stock Branch
                  </label>
                  <select
                    id="prod-stock-branch"
                    value={stockBranchId}
                    onChange={(e) => setStockBranchId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink cursor-pointer focus:border-primary focus:outline-none"
                  >
                    {stockBranches.length === 0 && <option value="">No branch available</option>}
                    {stockBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-divider/60">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-divider/80 bg-app/30 px-3.5 py-2.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-ink">Taxable</p>
                <p className="text-[11px] text-ink-muted">Apply business tax rates at checkout</p>
              </div>
              <input
                type="checkbox"
                checked={taxable}
                onChange={(e) => setTaxable(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-divider/80 bg-app/30 px-3.5 py-2.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-ink">Track Stock</p>
                <p className="text-[11px] text-ink-muted">Count on-hand stock across branches</p>
              </div>
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(e) => setTrackStock(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-divider/70">
            <Link
              to={isEdit && id ? `/catalogue/${id}` : '/catalogue'}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingImage}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Product'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
