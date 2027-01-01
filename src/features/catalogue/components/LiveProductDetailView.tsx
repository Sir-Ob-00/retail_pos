import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { listBranches, type LiveBranch } from '../../branches/api/businessApi'
import {
  formatMinorMoney,
  fromMinorUnits,
  getProduct,
  toMinorUnits,
  updateProductBranchSettings,
  type LiveProduct,
  type LiveProductBranchRow,
} from '../api/catalogueApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'

export function LiveProductDetailView() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const exponent = session?.activeBusiness.currencyExponent ?? 2
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const isCashier = role === 'cashier'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [product, setProduct] = useState<LiveProduct | null>(null)
  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [reloadTick, setReloadTick] = useState(0)

  // Branch override modal state
  const [editBranchRow, setEditBranchRow] = useState<LiveProductBranchRow | null>(null)
  const [overridePrice, setOverridePrice] = useState('')
  const [overrideThreshold, setOverrideThreshold] = useState('')
  const [branchAvailable, setBranchAvailable] = useState(true)
  const [branchError, setBranchError] = useState<string | null>(null)
  const [isSavingBranch, setIsSavingBranch] = useState(false)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const [prodRes, brRes] = await Promise.all([
          getProduct(token, businessId, id, controller.signal),
          listBranches(token, businessId, { status: 'active', limit: 100, signal: controller.signal }).catch(
            () => ({ branches: [], nextCursor: null, hasMore: false }),
          ),
        ])
        if (!active) return
        setProduct(prodRes)
        setBranches(brRes.branches)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load product details.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [id, token, businessId, reloadTick])

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of branches) {
      map.set(b.id, `${b.name} (${b.code})`)
    }
    return map
  }, [branches])

  const openBranchModal = (row: LiveProductBranchRow) => {
    setEditBranchRow(row)
    setOverridePrice(
      typeof row.priceOverrideMinor === 'number'
        ? fromMinorUnits(row.priceOverrideMinor, exponent)
        : '',
    )
    setOverrideThreshold(
      row.thresholdOverridden && typeof row.reorderThreshold === 'number'
        ? String(row.reorderThreshold)
        : '',
    )
    setBranchAvailable(row.available ?? true)
    setBranchError(null)
  }

  const handleSaveBranchRow = async (e: FormEvent) => {
    e.preventDefault()
    if (!product || !editBranchRow) return
    if (typeof editBranchRow.version !== 'number') {
      setBranchError('Missing branch row version (If-Match). Reload and try again.')
      return
    }
    const priceOverrideMinor = overridePrice.trim() ? toMinorUnits(overridePrice, exponent) : null
    if (overridePrice.trim() && (priceOverrideMinor === null || priceOverrideMinor > 1000000000)) {
      setBranchError('Enter a valid non-negative override price, or leave blank for default.')
      return
    }
    const threshold = overrideThreshold.trim() ? Number(overrideThreshold) : null
    if (overrideThreshold.trim() && (threshold === null || !Number.isInteger(threshold) || threshold < 0)) {
      setBranchError('Enter a valid whole number for reorder threshold, or leave blank for default.')
      return
    }

    setIsSavingBranch(true)
    setBranchError(null)
    try {
      await updateProductBranchSettings(
        token,
        businessId,
        product.id,
        editBranchRow.branchId,
        editBranchRow.version,
        {
          priceOverrideMinor,
          reorderThreshold: threshold,
          available: branchAvailable,
        },
      )
      setNotice(
        `Updated branch pricing & availability for ${branchNameById.get(editBranchRow.branchId) || editBranchRow.branchId}.`,
      )
      setEditBranchRow(null)
      setIsLoading(true)
      setReloadTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRECONDITION_FAILED') {
        setBranchError('This branch row changed elsewhere. Close and reload the product.')
      } else {
        setBranchError(extractErrorMessage(err, 'Could not update branch settings.'))
      }
    } finally {
      setIsSavingBranch(false)
    }
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-xs text-ink-muted">
        Loading product...
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="space-y-4">
        <Alert variant="danger">{error || 'Product not found.'}</Alert>
        <Link
          to="/catalogue"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Catalogue</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          {product.image?.thumbnailUrl && (
            <img
              src={product.image.thumbnailUrl}
              alt={product.name}
              className="h-12 w-12 rounded-xl object-cover border border-divider shrink-0"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {product.name}
              </h1>
              {product.sku && (
                <span className="rounded-md bg-app border border-divider px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                  {product.sku}
                </span>
              )}
              {product.status && (
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    product.status === 'active'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                      : 'bg-app text-ink-muted border border-divider'
                  }`}
                >
                  {product.status}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {product.category?.name || 'Uncategorised'} · Sold per {product.unit?.name || 'Each'}
              {product.barcode ? ` · Barcode ${product.barcode}` : ''}
            </p>
            {product.description && (
              <p className="mt-1 max-w-2xl text-sm text-ink whitespace-pre-line">{product.description}</p>
            )}
          </div>
        </div>

        {isOwner && !isRestricted && (
          <Link
            to={`/catalogue/${product.id}/edit`}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition shrink-0"
          >
            Edit Product
          </Link>
        )}
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-xs text-ink-muted">Default Price</p>
          <p className="mt-1 font-heading text-lg font-extrabold text-ink tabular-nums">
            {formatMinorMoney(
              product.defaultPriceMinor ?? product.branches[0]?.priceMinor,
              product.currency || currency,
              exponent,
            )}
          </p>
        </div>
        {!isCashier && (
          <div className="rounded-xl border border-divider bg-surface p-4">
            <p className="text-xs text-ink-muted">Cost Price</p>
            <p className="mt-1 font-heading text-lg font-extrabold text-ink tabular-nums">
              {typeof product.costPriceMinor === 'number'
                ? formatMinorMoney(product.costPriceMinor, product.currency || currency, exponent)
                : 'Not set'}
            </p>
          </div>
        )}
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-xs text-ink-muted">Tax &amp; Tracking</p>
          <p className="mt-1 text-sm font-bold text-ink">
            {product.taxable ? 'Taxable' : 'Tax-free'} ·{' '}
            {product.trackStock ? 'Stock tracked' : 'Untracked'}
          </p>
        </div>
        {!isCashier && (
          <div className="rounded-xl border border-divider bg-surface p-4">
            <p className="text-xs text-ink-muted">Default Reorder Level</p>
            <p className="mt-1 font-heading text-lg font-extrabold text-ink tabular-nums">
              {product.reorderThreshold ?? 0}
            </p>
          </div>
        )}
      </div>

      {/* Per-Branch Pricing, Availability & Stock Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-divider/80">
          <h2 className="font-heading text-sm font-bold text-black">
            Branch Pricing, Availability &amp; Stock
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Branch</th>
                <th className="py-2.5 px-3 text-right">Effective Price</th>
                {!isCashier && <th className="py-2.5 px-3 text-center">Reorder Level</th>}
                {!isCashier && <th className="py-2.5 px-3 text-center">On Hand</th>}
                {!isCashier && <th className="py-2.5 px-3">Available</th>}
                {isOwner && !isRestricted && <th className="py-2.5 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {product.branches.map((row) => (
                <tr key={row.branchId} className="hover:bg-app/40">
                  <td className="py-3 px-4 font-semibold text-ink">
                    {branchNameById.get(row.branchId) || row.branchId}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    <span className="font-semibold text-ink">
                      {formatMinorMoney(row.priceMinor, product.currency || currency, exponent)}
                    </span>
                    {typeof row.priceOverrideMinor === 'number' && (
                      <span className="ml-1.5 rounded-full bg-selected/60 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Override
                      </span>
                    )}
                  </td>
                  {!isCashier && (
                    <td className="py-3 px-3 text-center tabular-nums text-ink">
                      {row.reorderThreshold ?? product.reorderThreshold ?? 0}
                      {row.thresholdOverridden ? ' (custom)' : ''}
                    </td>
                  )}
                  {!isCashier && (
                    <td className="py-3 px-3 text-center tabular-nums">
                      <span className="font-semibold text-ink">{row.onHand ?? 0}</span>
                      {row.stockState && (
                        <span className="ml-1.5 text-[11px] text-ink-muted capitalize">
                          ({row.stockState})
                        </span>
                      )}
                    </td>
                  )}
                  {!isCashier && (
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.available !== false
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {row.available !== false ? 'Sold here' : 'Hidden'}
                      </span>
                    </td>
                  )}
                  {isOwner && !isRestricted && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openBranchModal(row)}
                        className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                      >
                        Edit Branch Settings
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Branch Price & Availability Modal */}
      {editBranchRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Branch Settings —{' '}
                {branchNameById.get(editBranchRow.branchId) || editBranchRow.branchId}
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Leave price or reorder threshold blank to inherit the product defaults.
              </p>
            </div>

            {branchError && (
              <Alert variant="danger" className="text-xs">
                {branchError}
              </Alert>
            )}

            <form onSubmit={handleSaveBranchRow} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="br-override-price" className="text-xs font-semibold text-ink">
                  Branch Price Override ({currency}){' '}
                  <span className="font-normal text-ink-muted">(blank = use default)</span>
                </label>
                <input
                  id="br-override-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={overridePrice}
                  onChange={(e) => setOverridePrice(e.target.value)}
                  placeholder="Default price"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="br-override-threshold" className="text-xs font-semibold text-ink">
                  Branch Reorder Threshold{' '}
                  <span className="font-normal text-ink-muted">(blank = use default)</span>
                </label>
                <input
                  id="br-override-threshold"
                  type="number"
                  min="0"
                  value={overrideThreshold}
                  onChange={(e) => setOverrideThreshold(e.target.value)}
                  placeholder="Default threshold"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-divider/80 bg-app/30 px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-ink">Available for Sale Here</p>
                  <p className="text-[11px] text-ink-muted">
                    Turn off to hide this product from this branch&apos;s checkout
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={branchAvailable}
                  onChange={(e) => setBranchAvailable(e.target.checked)}
                  className="h-4 w-4 accent-primary cursor-pointer"
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingBranch}
                  onClick={() => setEditBranchRow(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBranch}
                  className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer disabled:opacity-50"
                >
                  {isSavingBranch ? 'Saving...' : 'Save Branch Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
