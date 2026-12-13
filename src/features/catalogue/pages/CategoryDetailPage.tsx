import { useContext, useEffect, useMemo, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveCategoryDetailView } from '../components/LiveCategoryDetailView'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueItem } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowLeftIcon,
  EyeIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  TagIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { formatMoney } from '../../sales/data/mockSales'
import { resolveCategoryColor } from '../lib/categoryColors'

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function ArchiveSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
    </svg>
  )
}

function productStockPill(item: CatalogueItem) {
  if (!item.trackStock) {
    return { label: 'Service', cls: 'bg-sky-50 text-sky-700 border border-sky-200/80' }
  }
  if (item.stock <= 0) {
    return { label: 'Out of stock', cls: 'bg-rose-50 text-rose-700 border border-rose-200/80' }
  }
  if (item.stock <= item.reorderThreshold) {
    return { label: `Low (${item.stock})`, cls: 'bg-amber-50 text-amber-800 border border-amber-200/80' }
  }
  return { label: `${item.stock} in stock`, cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80' }
}

export function CategoryDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveCategoryDetailView />
  }
  return <LegacyCategoryDetailPage />
}

function LegacyCategoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const decodedId = id ? decodeURIComponent(id) : undefined
  const navigate = useNavigate()
  const { session } = useAuth()
  const {
    catalogue = [],
    catalogueCategories = [],
    toggleCatalogueOption,
    deleteCatalogueOption,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const canWrite = can(session?.activeBusiness.role, 'catalogue.write')

  const category = decodedId
    ? catalogueCategories.find((c) => c.id === decodedId)
    : undefined

  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(null)

  useEffect(() => {
    if (!confirmDelete) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmDelete])

  const assignedProducts = useMemo(() => {
    if (!category) return []
    return catalogue.filter((p) => p.category === category.name)
  }, [category, catalogue])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return assignedProducts
    return assignedProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q),
    )
  }, [assignedProducts, searchQuery])

  if (!category) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Category not found.</Alert>
        <Link
          to="/catalogue/categories"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Categories</span>
        </Link>
      </div>
    )
  }

  const tone = resolveCategoryColor(category.color, category.name)
  const activeProducts = assignedProducts.filter((p) => p.status === 'Active')
  const totalUnits = activeProducts.reduce(
    (sum, p) => sum + (p.trackStock ? Math.max(0, p.stock) : 0),
    0,
  )
  const stockValue = activeProducts.reduce(
    (sum, p) => sum + (p.trackStock ? p.price * Math.max(0, p.stock) : 0),
    0,
  )
  const lowStockCount = activeProducts.filter(
    (p) => p.trackStock && p.stock <= p.reorderThreshold,
  ).length

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedProducts = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleToggleArchive = () => {
    try {
      toggleCatalogueOption('categories', category.id)
      setFeedback({
        variant: category.status === 'Active' ? 'info' : 'success',
        message:
          category.status === 'Active'
            ? `Archived "${category.name}". It is hidden from new products.`
            : `Restored "${category.name}" to Active.`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to update category status.',
      })
    }
  }

  const handleConfirmDelete = () => {
    try {
      deleteCatalogueOption('categories', category.id)
      navigate('/catalogue/categories', { state: { notice: `Deleted category "${category.name}".` } })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to delete category.',
      })
      setConfirmDelete(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/catalogue/categories"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to categories"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${tone.iconBg} ${tone.iconText} ${tone.border}`}
          >
            <TagIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink truncate">
                {category.name}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  category.status === 'Active'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {category.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              {category.description || 'Retail catalogue category'}
            </p>
          </div>
        </div>

        {canWrite && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {category.status === 'Active' && (
              <Link
                to={`/catalogue/new?category=${encodeURIComponent(category.name)}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs sm:text-sm font-semibold text-emerald-700 hover:bg-emerald-100 transition"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Add Product</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleToggleArchive}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                category.status === 'Active'
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {category.status === 'Active' ? (
                <>
                  <ArchiveSvg className="h-3.5 w-3.5" />
                  <span>Archive</span>
                </>
              ) : (
                <>
                  <RefreshCwIcon className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
            <Link
              to={`/catalogue/categories/${encodeURIComponent(category.id)}/edit`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <PencilSvg className="h-3.5 w-3.5" />
              <span>Edit Category</span>
            </Link>
          </div>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Products</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {assignedProducts.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {activeProducts.length} active · {assignedProducts.length - activeProducts.length} retired
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Stock Units</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {totalUnits}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Tracked units across shops</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Stock Value</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(stockValue)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active tracked inventory</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Low Stock</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {lowStockCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Items at or below reorder</p>
        </div>
      </div>

      {/* Products in Category */}
      <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <div>
            <h2 className="text-sm font-bold text-ink">Products in {category.name}</h2>
            <p className="text-xs text-ink-muted">
              All catalogue items currently assigned to this category
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search products..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Link
              to={`/catalogue?category=${encodeURIComponent(category.name)}`}
              className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app transition whitespace-nowrap"
            >
              Open in Catalogue
            </Link>
          </div>
        </div>

        {paginatedProducts.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">
              {searchQuery ? 'No matching products' : 'No products in this category yet'}
            </p>
            <p className="text-xs text-ink-muted">
              {searchQuery
                ? 'Try a different product name, SKU, or barcode.'
                : 'Add a product to start tracking stock and sales under this category.'}
            </p>
            {!searchQuery && canWrite && category.status === 'Active' && (
              <Link
                to={`/catalogue/new?category=${encodeURIComponent(category.name)}`}
                className="mt-1 inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Add Product</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3 text-right">Price ({currency})</th>
                  <th className="py-2.5 px-3 text-center">Stock</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedProducts.map((product) => {
                  const stockBadge = productStockPill(product)
                  return (
                    <tr
                      key={product.id}
                      onClick={() => navigate(`/catalogue/${product.id}`)}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <ThumbnailImage
                            src={product.image}
                            alt={product.name}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-ink text-sm truncate max-w-[240px]">
                              {product.name}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              Unit: {product.unit || 'Each'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">
                        {product.sku}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                        {formatMoney(product.price)}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${stockBadge.cls}`}
                        >
                          {stockBadge.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            product.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {product.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/catalogue/${product.id}`}
                            title={`View ${product.name}`}
                            aria-label={`View ${product.name}`}
                            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                          </Link>
                          {canWrite && (
                            <Link
                              to={`/catalogue/${product.id}/edit`}
                              title={`Edit ${product.name}`}
                              aria-label={`Edit ${product.name}`}
                              className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
                            >
                              <PencilSvg className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <TablePagination
          totalItems={filteredProducts.length}
          currentPage={safePage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(next) => {
            setPageSize(next)
            setCurrentPage(1)
          }}
          itemLabel="products"
          pageSizeOptions={[10, 20, 50]}
        />
      </section>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-category-detail-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-divider bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-divider bg-gray-200/80 px-5 py-3.5">
              <h2 id="delete-category-detail-title" className="font-heading text-sm font-bold text-ink">
                Delete Category
              </h2>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label="Close dialog"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-divider text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs sm:text-sm text-ink">
              {assignedProducts.length > 0 ? (
                <>
                  <p>
                    <strong>{category.name}</strong> still has{' '}
                    <strong>
                      {assignedProducts.length}{' '}
                      {assignedProducts.length === 1 ? 'product' : 'products'}
                    </strong>{' '}
                    assigned to it.
                  </p>
                  <p className="text-xs text-ink-muted">
                    Reassign or delete those products first before permanently deleting this category.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Permanently delete <strong>{category.name}</strong>?
                  </p>
                  <p className="text-xs text-ink-muted">
                    This category has no assigned products. Past receipt records remain unchanged.
                  </p>
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-divider bg-app/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              {assignedProducts.length > 0 ? (
                <Link
                  to={`/catalogue?category=${encodeURIComponent(category.name)}`}
                  onClick={() => setConfirmDelete(false)}
                  className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                >
                  View Assigned Products
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Delete Category</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CategoryDetailPage
