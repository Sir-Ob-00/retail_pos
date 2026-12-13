import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  archiveCategory,
  listCategories,
  reactivateCategory,
  type CatalogueStatusFilter,
  type LiveCategory,
} from '../api/catalogueApi'
import { getCategoryImage } from '../lib/categoryImages'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, EyeIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'

export function LiveCategoriesView() {
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const canSeeArchived = role !== 'cashier'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [categories, setCategories] = useState<LiveCategory[]>([])
  const [activeCategories, setActiveCategories] = useState<LiveCategory[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [statusFilter, setStatusFilter] = useState<CatalogueStatusFilter>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Archive modal
  const [archiveTarget, setArchiveTarget] = useState<LiveCategory | null>(null)
  const [archiveReason, setArchiveReason] = useState('')
  const [reassignId, setReassignId] = useState('')
  const [archiveError, setArchiveError] = useState<string | null>(null)
  const [isArchiving, setIsArchiving] = useState(false)

  // Reactivate modal
  const [reactivateTarget, setReactivateTarget] = useState<LiveCategory | null>(null)
  const [reactivateReason, setReactivateReason] = useState('')
  const [reactivateError, setReactivateError] = useState<string | null>(null)
  const [isReactivating, setIsReactivating] = useState(false)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listCategories(token, businessId, {
          status: canSeeArchived ? statusFilter : 'active',
          limit: 50,
          signal: controller.signal,
        })
        if (!active) return
        setCategories(res.categories)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        if (statusFilter === 'active') {
          setActiveCategories(res.categories)
        }
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load categories.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, canSeeArchived, statusFilter, refreshTick])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return categories
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q),
    )
  }, [categories, searchQuery])

  const handleLoadMore = async () => {
    if (!token || !businessId || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    try {
      const res = await listCategories(token, businessId, {
        status: canSeeArchived ? statusFilter : 'active',
        cursor: nextCursor,
        limit: 50,
      })
      setCategories((prev) => [...prev, ...res.categories])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load more categories.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const openArchiveModal = async (cat: LiveCategory) => {
    setArchiveTarget(cat)
    setArchiveReason('')
    setArchiveError(null)
    let pool = activeCategories.filter((c) => c.id !== cat.id && (c.status ?? 'active') === 'active')
    if (pool.length === 0 && cat.productCount > 0) {
      try {
        const res = await listCategories(token, businessId, { status: 'active', limit: 100 })
        setActiveCategories(res.categories)
        pool = res.categories.filter((c) => c.id !== cat.id)
      } catch {
        // Ignore
      }
    }
    setReassignId(pool[0]?.id || '')
  }

  const handleConfirmArchive = async (e: FormEvent) => {
    e.preventDefault()
    if (!archiveTarget) return
    const reason = archiveReason.trim()
    if (!reason || reason.length > 500) {
      setArchiveError('Enter a reason between 1 and 500 characters.')
      return
    }
    if (archiveTarget.productCount > 0 && !reassignId) {
      setArchiveError(
        `This category has ${archiveTarget.productCount} active products. Select another active category to move them to.`,
      )
      return
    }
    setIsArchiving(true)
    setArchiveError(null)
    try {
      await archiveCategory(token, businessId, archiveTarget.id, {
        reason,
        reassignToCategoryId: archiveTarget.productCount > 0 ? reassignId : undefined,
      })
      setNotice(`Archived category "${archiveTarget.name}".`)
      setArchiveTarget(null)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CATEGORY_IN_USE') {
        setArchiveError(err.message)
      } else {
        setArchiveError(extractErrorMessage(err, 'Could not archive category.'))
      }
    } finally {
      setIsArchiving(false)
    }
  }

  const handleConfirmReactivate = async (e: FormEvent) => {
    e.preventDefault()
    if (!reactivateTarget) return
    const reason = reactivateReason.trim()
    if (!reason || reason.length > 500) {
      setReactivateError('Enter a reason between 1 and 500 characters.')
      return
    }
    setIsReactivating(true)
    setReactivateError(null)
    try {
      await reactivateCategory(token, businessId, reactivateTarget.id, reason)
      setNotice(`Reactivated category "${reactivateTarget.name}".`)
      setReactivateTarget(null)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      setReactivateError(extractErrorMessage(err, 'Could not reactivate category.'))
    } finally {
      setIsReactivating(false)
    }
  }

  const reassignOptions = activeCategories.filter(
    (c) => c.id !== archiveTarget?.id && (c.status ?? 'active') === 'active',
  )

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Categories
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Organize products with display colors, sort order, and safe archiving with product
            reassignment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/catalogue/options"
            className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition"
          >
            Selling Units
          </Link>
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
            <Link
              to="/catalogue/categories/new"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap ${
                isRestricted ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add Category</span>
            </Link>
          )}
        </div>
      </div>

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

      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {canSeeArchived ? (
            <select
              aria-label="Filter categories by status"
              value={statusFilter}
              onChange={(e) => {
                setIsLoading(true)
                setStatusFilter(e.target.value as CatalogueStatusFilter)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="active">Active Categories</option>
              <option value="archived">Archived Categories</option>
              <option value="all">All Categories</option>
            </select>
          ) : (
            <span className="text-xs font-semibold text-ink-muted">Active Categories</span>
          )}

          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              Loading categories...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              No categories match the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((cat) => {
                const status = cat.status ?? 'active'
                const coverImage = getCategoryImage(businessId, cat.id)
                const accent = cat.color || '#6B336F'
                return (
                  <article
                    key={cat.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-divider bg-surface shadow-xs hover:border-primary/40 hover:shadow-md transition-all"
                  >
                    {/* Cover Image / Color Banner */}
                    <Link
                      to={`/catalogue/categories/${cat.id}`}
                      className="relative block h-32 w-full overflow-hidden"
                      style={{ backgroundColor: coverImage ? undefined : accent }}
                    >
                      {coverImage ? (
                        <>
                          <img
                            src={coverImage}
                            alt={cat.name}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
                        </>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/15 to-black/20">
                          <span className="text-2xl font-bold tracking-tight text-white/90 select-none">
                            {cat.name.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      )}

                      {/* Top overlay badges */}
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2">
                        {cat.code ? (
                          <span className="rounded-md bg-black/55 backdrop-blur-xs px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                            {cat.code}
                          </span>
                        ) : (
                          <span />
                        )}
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize shadow-xs ${
                            status === 'active'
                              ? 'bg-emerald-50/95 text-emerald-800 border border-emerald-200'
                              : 'bg-surface/95 text-ink-muted border border-divider'
                          }`}
                        >
                          {status}
                        </span>
                      </div>

                      {/* Bottom-left product count badge */}
                      <div className="absolute bottom-2 left-2">
                        <span className="inline-flex items-center rounded-md bg-black/60 backdrop-blur-xs px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {cat.productCount} {cat.productCount === 1 ? 'product' : 'products'}
                        </span>
                      </div>
                    </Link>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: accent }}
                          />
                          <Link
                            to={`/catalogue/categories/${cat.id}`}
                            className="font-semibold text-sm text-ink hover:text-primary hover:underline truncate"
                          >
                            {cat.name}
                          </Link>
                        </div>
                        <span className="shrink-0 text-[10px] text-ink-muted">
                          #{cat.sortOrder}
                        </span>
                      </div>

                      {cat.description && (
                        <p className="mt-1 text-xs text-ink-muted line-clamp-1">
                          {cat.description}
                        </p>
                      )}

                      {/* Card Footer Actions */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-divider/70 pt-2.5">
                        {canSeeArchived && (
                          <Link
                            to={`/catalogue/categories/${cat.id}`}
                            className="inline-flex h-7.5 flex-1 items-center justify-center gap-1 rounded-lg border border-divider bg-app/60 px-2 text-xs font-semibold text-ink hover:text-primary hover:border-primary/40 transition"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>View</span>
                          </Link>
                        )}
                        {isOwner && !isRestricted && status === 'active' && (
                          <>
                            <Link
                              to={`/catalogue/categories/${cat.id}/edit`}
                              className="inline-flex h-7.5 flex-1 items-center justify-center rounded-lg border border-divider bg-surface px-2 text-xs font-semibold text-ink hover:bg-app transition"
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => void openArchiveModal(cat)}
                              className="inline-flex h-7.5 items-center justify-center rounded-lg border border-divider bg-surface px-2 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                            >
                              Archive
                            </button>
                          </>
                        )}
                        {isOwner && !isRestricted && status === 'archived' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReactivateTarget(cat)
                              setReactivateReason('')
                              setReactivateError(null)
                            }}
                            className="inline-flex h-7.5 flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                          >
                            <CheckCircleIcon className="h-3.5 w-3.5" />
                            <span>Reactivate</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>

        {hasMore && nextCursor && (
          <div className="px-4 py-3.5 border-t border-divider/80 flex justify-center bg-app/30">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMore()}
              className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? 'Loading more...' : 'Load More Categories'}
            </button>
          </div>
        )}
      </section>

      {/* Archive Category Modal */}
      {archiveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Archive &ldquo;{archiveTarget.name}&rdquo;?
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {archiveTarget.productCount > 0
                  ? `This category has ${archiveTarget.productCount} active products. Choose another active category to move them to in the same transaction.`
                  : 'Archived categories cannot be assigned to new products, but can be reactivated later.'}
              </p>
            </div>

            {archiveError && (
              <Alert variant="danger" className="text-xs">
                {archiveError}
              </Alert>
            )}

            <form onSubmit={handleConfirmArchive} className="space-y-4">
              {archiveTarget.productCount > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="cat-reassign" className="text-xs font-semibold text-ink">
                    Move {archiveTarget.productCount} Active Products To *
                  </label>
                  <select
                    id="cat-reassign"
                    required
                    value={reassignId}
                    onChange={(e) => setReassignId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                  >
                    <option value="">Select destination category...</option>
                    {reassignOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="cat-archive-reason" className="text-xs font-semibold text-ink">
                  Reason *
                </label>
                <textarea
                  id="cat-archive-reason"
                  rows={2}
                  required
                  maxLength={500}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  placeholder="e.g. Merged into Food"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isArchiving}
                  onClick={() => setArchiveTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isArchiving || !archiveReason.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isArchiving ? 'Archiving...' : 'Archive Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reactivate Modal */}
      {reactivateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Reactivate &ldquo;{reactivateTarget.name}&rdquo;?
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Makes this category usable for products again (products moved away stay where they
                are).
              </p>
            </div>
            {reactivateError && (
              <Alert variant="danger" className="text-xs">
                {reactivateError}
              </Alert>
            )}
            <form onSubmit={handleConfirmReactivate} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="cat-reactivate-reason" className="text-xs font-semibold text-ink">
                  Reason *
                </label>
                <textarea
                  id="cat-reactivate-reason"
                  rows={2}
                  required
                  maxLength={500}
                  value={reactivateReason}
                  onChange={(e) => setReactivateReason(e.target.value)}
                  placeholder="e.g. Seasonal line returning"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isReactivating}
                  onClick={() => setReactivateTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReactivating || !reactivateReason.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                >
                  {isReactivating ? 'Reactivating...' : 'Reactivate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
