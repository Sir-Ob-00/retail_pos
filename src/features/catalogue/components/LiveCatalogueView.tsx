import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { listBranches, type LiveBranch } from '../../branches/api/businessApi'
import {
  formatMinorMoney,
  listCategories,
  listProducts,
  reactivateProduct,
  retireProduct,
  type LiveCategory,
  type LiveProduct,
  type ProductSortOption,
  type ProductStatusFilter,
  type ProductStockStateFilter,
} from '../api/catalogueApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  BoxesIcon,
  CheckCircleIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
} from '../../../shared/ui/icons'

function stockStatePill(state?: string): string {
  if (state === 'negative') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (state === 'low') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  if (state === 'uninitialized') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  if (state === 'ok') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  return 'bg-app text-ink-muted border border-divider'
}

export interface LiveCatalogueViewProps {
  /** Locks the list to one category (used inside the category detail page). */
  fixedCategoryId?: string
  /** Hides the page title and catalogue navigation when shown inside another page. */
  embedded?: boolean
}

export function LiveCatalogueView({ fixedCategoryId, embedded = false }: LiveCatalogueViewProps = {}) {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { session } = useAuth()
  // The host page shows navigation notices itself when embedded.
  const navNotice = embedded ? null : (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const exponent = session?.activeBusiness.currencyExponent ?? 2
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const isCashier = role === 'cashier'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [products, setProducts] = useState<LiveProduct[]>([])
  const [categories, setCategories] = useState<LiveCategory[]>([])
  const [branches, setBranches] = useState<LiveBranch[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(fixedCategoryId || searchParams.get('categoryId') || '')
  const newProductHref = categoryFilter
    ? `/catalogue/new?categoryId=${encodeURIComponent(categoryFilter)}`
    : '/catalogue/new'
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>('active')
  const [branchFilter, setBranchFilter] = useState('')
  const [stockStateFilter, setStockStateFilter] = useState<'' | ProductStockStateFilter>('')
  const [sortOption, setSortOption] = useState<ProductSortOption>('name')

  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Retire / Reactivate modal
  const [statusModal, setStatusModal] = useState<{
    product: LiveProduct
    mode: 'retire' | 'reactivate'
  } | null>(null)
  const [statusReason, setStatusReason] = useState('')
  const [statusError, setStatusError] = useState<string | null>(null)
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load filter dropdowns (categories & branches)
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const [catRes, brRes] = await Promise.all([
          listCategories(token, businessId, { status: 'active', limit: 100, signal: controller.signal }),
          listBranches(token, businessId, { status: 'active', limit: 100, signal: controller.signal }),
        ])
        if (!active) return
        setCategories(catRes.categories)
        setBranches(brRes.branches)
      } catch {
        // Non-fatal
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId])

  // Load products
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listProducts(token, businessId, {
          search: debouncedSearch || undefined,
          categoryId: categoryFilter || undefined,
          status: isCashier ? 'active' : statusFilter,
          branchId: branchFilter || undefined,
          stockState: !isCashier && stockStateFilter ? stockStateFilter : undefined,
          sort: sortOption,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setProducts(res.products)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Failed to load products.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [
    token,
    businessId,
    debouncedSearch,
    categoryFilter,
    statusFilter,
    branchFilter,
    stockStateFilter,
    sortOption,
    isCashier,
    refreshTick,
  ])

  const handleLoadMore = async () => {
    if (!token || !businessId || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    try {
      const res = await listProducts(token, businessId, {
        search: debouncedSearch || undefined,
        categoryId: categoryFilter || undefined,
        status: isCashier ? 'active' : statusFilter,
        branchId: branchFilter || undefined,
        stockState: !isCashier && stockStateFilter ? stockStateFilter : undefined,
        sort: sortOption,
        cursor: nextCursor,
        limit: 25,
      })
      setProducts((prev) => [...prev, ...res.products])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load more products.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handleStatusSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!statusModal) return
    const reason = statusReason.trim()
    if (!reason || reason.length > 500) {
      setStatusError('Enter a reason between 1 and 500 characters.')
      return
    }
    setIsSubmittingStatus(true)
    setStatusError(null)
    try {
      if (statusModal.mode === 'retire') {
        await retireProduct(token, businessId, statusModal.product.id, reason)
        setNotice(`Retired "${statusModal.product.name}".`)
      } else {
        await reactivateProduct(token, businessId, statusModal.product.id, reason)
        setNotice(`Reactivated "${statusModal.product.name}".`)
      }
      setStatusModal(null)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      setStatusError(extractErrorMessage(err, `Could not ${statusModal.mode} product.`))
    } finally {
      setIsSubmittingStatus(false)
    }
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {embedded ? (
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">Products in this category</h2>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <BoxesIcon className="h-5 w-5 text-primary shrink-0" />
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
                Product Catalogue
              </h1>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Manage SKUs, barcodes, pricing, images, and per-branch availability
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!embedded && (
            <>
              <Link
                to="/catalogue/categories"
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
              >
                Categories
              </Link>
              <Link
                to="/catalogue/options"
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
              >
                Units
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setIsLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            disabled={isLoading}
            className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
          {isOwner && (
            <>
              {!embedded && (
              <Link
                to="/catalogue/import"
                className={`inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition whitespace-nowrap ${
                  isRestricted ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                Import CSV
              </Link>
              )}
              <Link
                to={newProductHref}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap ${
                  isRestricted ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <PlusIcon className="h-4 w-4" />
                <span>Add Product</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {isRestricted && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          This business is read-only until its subscription is renewed. Catalogue changes are
          currently disabled.
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {/* Filter & Table Card */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search name, SKU, or barcode..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>

            {!fixedCategoryId && (
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setIsLoading(true)
                setCategoryFilter(e.target.value)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            )}

            {branches.length > 0 && (
              <select
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => {
                  setIsLoading(true)
                  setBranchFilter(e.target.value)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}

            {!isCashier && (
              <>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setIsLoading(true)
                    setStatusFilter(e.target.value as ProductStatusFilter)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="active">Active</option>
                  <option value="retired">Retired</option>
                  <option value="all">All Statuses</option>
                </select>

                <select
                  aria-label="Filter by stock state"
                  value={stockStateFilter}
                  onChange={(e) => {
                    setIsLoading(true)
                    setStockStateFilter(e.target.value as '' | ProductStockStateFilter)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="">Any Stock State</option>
                  <option value="ok">OK</option>
                  <option value="low">Low</option>
                  <option value="negative">Negative</option>
                  <option value="uninitialized">Uninitialized</option>
                </select>
              </>
            )}

            <select
              aria-label="Sort products"
              value={sortOption}
              onChange={(e) => {
                setIsLoading(true)
                setSortOption(e.target.value as ProductSortOption)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="-updatedAt">Sort: Recently Updated</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-3">Category &amp; Unit</th>
                <th className="py-2.5 px-3 text-right">Price</th>
                {!isCashier && <th className="py-2.5 px-3 text-center">Stock</th>}
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {isLoading ? (
                <tr>
                  <td colSpan={isCashier ? 5 : 6} className="py-10 text-center text-xs text-ink-muted">
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={isCashier ? 5 : 6} className="py-10 text-center text-xs text-ink-muted">
                    No products match the selected filters.
                  </td>
                </tr>
              ) : (
                products.map((prod) => {
                  const status = prod.status ?? 'active'
                  const firstBranch = prod.branches[0]
                  const displayPrice =
                    typeof prod.defaultPriceMinor === 'number'
                      ? prod.defaultPriceMinor
                      : firstBranch?.priceMinor
                  const totalOnHand = prod.branches.reduce((sum, b) => sum + (b.onHand ?? 0), 0)
                  const worstState = prod.branches.find((b) => b.stockState === 'negative')
                    ?.stockState ||
                    prod.branches.find((b) => b.stockState === 'low')?.stockState ||
                    prod.branches.find((b) => b.stockState === 'uninitialized')?.stockState ||
                    firstBranch?.stockState

                  return (
                    <tr key={prod.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {prod.image?.thumbnailUrl ? (
                            <img
                              src={prod.image.thumbnailUrl}
                              alt={prod.name}
                              className="h-10 w-10 rounded-lg object-cover border border-divider shrink-0"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-app border border-divider text-[10px] font-bold text-ink-muted">
                              IMG
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/catalogue/${prod.id}`}
                              className="font-semibold text-ink hover:text-primary hover:underline block truncate max-w-[220px]"
                            >
                              {prod.name}
                            </Link>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {prod.sku}
                              {prod.barcode ? ` · ${prod.barcode}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-xs font-medium text-ink">
                          {prod.category?.name || 'Uncategorised'}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          Per {prod.unit?.name || 'Each'} · {prod.taxable ? 'Taxable' : 'Tax-free'}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-ink">
                          {formatMinorMoney(displayPrice, prod.currency || currency, exponent)}
                        </div>
                        {!isCashier && typeof prod.costPriceMinor === 'number' && (
                          <div className="text-[11px] text-ink-muted">
                            Cost: {formatMinorMoney(prod.costPriceMinor, prod.currency || currency, exponent)}
                          </div>
                        )}
                      </td>

                      {!isCashier && (
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {prod.trackStock ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-ink tabular-nums">
                                {totalOnHand}
                              </div>
                              {worstState && (
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${stockStatePill(
                                    worstState,
                                  )}`}
                                >
                                  {worstState}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-ink-muted">Untracked</span>
                          )}
                        </td>
                      )}

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            status === 'active'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : 'bg-app text-ink-muted border border-divider'
                          }`}
                        >
                          {status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/catalogue/${prod.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 transition"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>View</span>
                          </Link>
                          {isOwner && !isRestricted && (
                            <>
                              <Link
                                to={`/catalogue/${prod.id}/edit`}
                                className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition"
                              >
                                Edit
                              </Link>
                              {status === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStatusModal({ product: prod, mode: 'retire' })
                                    setStatusReason('')
                                    setStatusError(null)
                                  }}
                                  className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  Retire
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStatusModal({ product: prod, mode: 'reactivate' })
                                    setStatusReason('')
                                    setStatusError(null)
                                  }}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                                >
                                  <CheckCircleIcon className="h-3.5 w-3.5" />
                                  <span>Reactivate</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {hasMore && nextCursor && (
          <div className="px-4 py-3.5 border-t border-divider/80 flex justify-center bg-app/30">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMore()}
              className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? 'Loading more...' : 'Load More Products'}
            </button>
          </div>
        )}
      </section>

      {/* Retire / Reactivate Modal */}
      {statusModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink capitalize">
                {statusModal.mode} &ldquo;{statusModal.product.name}&rdquo;?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {statusModal.mode === 'retire'
                  ? 'Takes this product off sale (cashiers can no longer see or sell it). Its SKU, barcode, and history remain reserved.'
                  : 'Puts this product back on sale. Both its category and selling unit must be active.'}
              </p>
            </div>
            {statusError && (
              <Alert variant="danger" className="text-xs">
                {statusError}
              </Alert>
            )}
            <form onSubmit={handleStatusSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="prod-status-reason" className="text-xs font-semibold text-ink">
                  Reason *
                </label>
                <textarea
                  id="prod-status-reason"
                  rows={2}
                  required
                  maxLength={500}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder={
                    statusModal.mode === 'retire'
                      ? 'e.g. Discontinued by supplier'
                      : 'e.g. Back in stock from supplier'
                  }
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingStatus}
                  onClick={() => setStatusModal(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingStatus || !statusReason.trim()}
                  className={`inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                    statusModal.mode === 'retire'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isSubmittingStatus
                    ? 'Saving...'
                    : statusModal.mode === 'retire'
                      ? 'Retire Product'
                      : 'Reactivate Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
