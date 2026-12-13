import { useContext, useEffect, useMemo, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveCategoriesView } from '../components/LiveCategoriesView'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueItem, CatalogueOption } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersIcon,
  TagIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { resolveCategoryColor } from '../lib/categoryColors'

type CategoryTab = 'all' | 'active' | 'archived'
type CategorySortBy = 'name' | 'products_desc' | 'value_desc' | 'empty_first'
type CategoryViewMode = 'cards' | 'list'

interface CategoryRow extends CatalogueOption {
  products: CatalogueItem[]
  activeProductsCount: number
  totalUnits: number
  stockValue: number
}

function GridSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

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

function statusPill(status: CatalogueOption['status']) {
  return status === 'Active'
    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    : 'bg-slate-100 text-slate-600 border border-slate-200'
}

export function CategoriesPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveCategoriesView />
  }
  return <LegacyCategoriesPage />
}

function LegacyCategoriesPage() {
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice
  const {
    catalogue = [],
    catalogueCategories = [],
    toggleCatalogueOption,
    deleteCatalogueOption,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const canWrite = can(session?.activeBusiness.role, 'catalogue.write')
  const canExport = can(session?.activeBusiness.role, 'export')

  const [viewMode, setViewMode] = useState<CategoryViewMode>('cards')
  const [activeTab, setActiveTab] = useState<CategoryTab>('all')
  const [sortBy, setSortBy] = useState<CategorySortBy>('name')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [deleteTarget, setDeleteTarget] = useState<CategoryRow | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  const categoryRows: CategoryRow[] = useMemo(() => {
    return catalogueCategories.map((cat) => {
      const products = catalogue.filter((p) => p.category === cat.name)
      const activeProducts = products.filter((p) => p.status === 'Active')
      const totalUnits = activeProducts.reduce(
        (sum, p) => sum + (p.trackStock ? Math.max(0, p.stock) : 0),
        0,
      )
      const stockValue = activeProducts.reduce(
        (sum, p) => sum + (p.trackStock ? p.price * Math.max(0, p.stock) : 0),
        0,
      )
      return {
        ...cat,
        products,
        activeProductsCount: activeProducts.length,
        totalUnits,
        stockValue,
      }
    })
  }, [catalogueCategories, catalogue])

  useEffect(() => {
    if (!deleteTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteTarget])

  const searchedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return categoryRows
    return categoryRows.filter(
      (cat) =>
        cat.name.toLowerCase().includes(q) ||
        (cat.description || '').toLowerCase().includes(q),
    )
  }, [categoryRows, searchQuery])

  const counts = useMemo(() => {
    const active = searchedRows.filter((c) => c.status === 'Active').length
    const archived = searchedRows.filter((c) => c.status === 'Archived').length
    return { all: searchedRows.length, active, archived }
  }, [searchedRows])

  const visibleRows = useMemo(() => {
    const tabbed =
      activeTab === 'active'
        ? searchedRows.filter((c) => c.status === 'Active')
        : activeTab === 'archived'
          ? searchedRows.filter((c) => c.status === 'Archived')
          : searchedRows

    return [...tabbed].sort((a, b) => {
      if (sortBy === 'products_desc') return b.products.length - a.products.length || a.name.localeCompare(b.name)
      if (sortBy === 'value_desc') return b.stockValue - a.stockValue || a.name.localeCompare(b.name)
      if (sortBy === 'empty_first') return a.products.length - b.products.length || a.name.localeCompare(b.name)
      return a.name.localeCompare(b.name)
    })
  }, [searchedRows, activeTab, sortBy])

  const hasFilters = activeTab !== 'all' || sortBy !== 'name' || searchQuery.trim() !== ''

  const resetFilters = () => {
    setActiveTab('all')
    setSortBy('name')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedRows = visibleRows.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalCategoriesCount = categoryRows.length
  const activeCategoriesCount = categoryRows.filter((c) => c.status === 'Active').length
  const archivedCategoriesCount = categoryRows.filter((c) => c.status === 'Archived').length
  const categorisedProductsCount = catalogue.length

  const handleToggleArchive = (cat: CategoryRow) => {
    try {
      toggleCatalogueOption('categories', cat.id)
      setFeedback({
        variant: cat.status === 'Active' ? 'info' : 'success',
        message:
          cat.status === 'Active'
            ? `Archived "${cat.name}". It is hidden from new products.`
            : `Restored "${cat.name}" to Active.`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to update category status.',
      })
    }
  }

  const handleConfirmDelete = () => {
    if (!deleteTarget) return
    try {
      deleteCatalogueOption('categories', deleteTarget.id)
      setFeedback({
        variant: 'info',
        message: `Deleted category "${deleteTarget.name}".`,
      })
      setDeleteTarget(null)
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to delete category.',
      })
      setDeleteTarget(null)
    }
  }

  const handleExportCsv = () => {
    if (visibleRows.length === 0) return
    downloadCsvFile('product_categories.csv', [
      ['Category Name', 'Status', 'Description', 'Products', 'Active Products', 'Stock Units', `Stock Value (${currency})`],
      ...visibleRows.map((row) => [
        row.name,
        row.status,
        row.description || '',
        row.products.length,
        row.activeProductsCount,
        row.totalUnits,
        row.stockValue.toFixed(2),
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleRows.length} categor${visibleRows.length === 1 ? 'y' : 'ies'} to CSV.`,
    })
  }

  const renderRowActions = (cat: CategoryRow) => {
    const viewHref = `/catalogue/categories/${encodeURIComponent(cat.id)}`
    return (
      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <Link
          to={viewHref}
          title={`View ${cat.name}`}
          aria-label={`View ${cat.name}`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
        >
          <EyeIcon className="h-3.5 w-3.5" />
        </Link>
        {canWrite && (
          <>
            <Link
              to={`${viewHref}/edit`}
              title={`Edit ${cat.name}`}
              aria-label={`Edit ${cat.name}`}
              className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
            >
              <PencilSvg className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => handleToggleArchive(cat)}
              title={cat.status === 'Active' ? 'Archive category' : 'Restore category'}
              aria-label={cat.status === 'Active' ? `Archive ${cat.name}` : `Restore ${cat.name}`}
              className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border transition cursor-pointer ${
                cat.status === 'Active'
                  ? 'border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {cat.status === 'Active' ? (
                <ArchiveSvg className="h-3.5 w-3.5" />
              ) : (
                <RefreshCwIcon className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(cat)}
              title={`Delete ${cat.name}`}
              aria-label={`Delete ${cat.name}`}
              className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Categories
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Organize products into retail categories for checkout filters, inventory, and sales reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canWrite && (
            <Link
              to="/catalogue/options"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition whitespace-nowrap"
            >
              <SlidersIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Selling Units</span>
            </Link>
          )}
          {canExport && (
            <button
              type="button"
              disabled={visibleRows.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          {canWrite && (
            <Link
              to="/catalogue/categories/new"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add Category</span>
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={resetFilters}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Total Categories</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {totalCategoriesCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Configured in catalogue</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('active')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Active Categories</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {activeCategoriesCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Available at POS &amp; forms</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('all')
            setSortBy('products_desc')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Categorised Products</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums">
            {categorisedProductsCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Across all categories</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('archived')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Archived</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-amber-700 tabular-nums">
            {archivedCategoriesCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Hidden from new products</p>
        </button>
      </div>

      {/* Main Content Container */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Tabs & Filter Toolbar */}
        <div className="border-b border-divider px-4 pt-2.5 pb-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* Neutral Underline Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px">
              {(
                [
                  { id: 'all', label: 'All', count: counts.all },
                  { id: 'active', label: 'Active', count: counts.active },
                  { id: 'archived', label: 'Archived', count: counts.archived },
                ] as { id: CategoryTab; label: string; count: number }[]
              ).map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id)
                      setCurrentPage(1)
                    }}
                    className={`relative px-3 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                      isActive ? 'text-primary' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-selected text-primary' : 'bg-app text-ink-muted'
                      }`}
                    >
                      {tab.count}
                    </span>
                    {isActive && (
                      <span className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-primary" />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Sort, Search, Clear, Card/List Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Sort categories"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as CategorySortBy)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="name">Sort: Name A–Z</option>
                <option value="products_desc">Sort: Most Products</option>
                <option value="value_desc">Sort: Stock Value High–Low</option>
                <option value="empty_first">Sort: Empty First</option>
              </select>

              <div className="relative flex-1 sm:w-56 min-w-[165px]">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search categories..."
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

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8.5 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
                >
                  Clear
                </button>
              )}

              {/* Card / List Switcher */}
              <div
                role="group"
                aria-label="Categories view mode"
                className="inline-flex items-center rounded-lg border border-divider bg-app/50 p-0.5 h-8.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  title="Card view"
                  aria-label="Card view"
                  aria-pressed={viewMode === 'cards'}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <GridSvg className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <ListSvg className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {paginatedRows.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No categories found</p>
            <p className="text-xs text-ink-muted">
              {hasFilters
                ? 'Try clearing your search or switching tabs.'
                : 'Add your first product category to organize your catalogue.'}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
              >
                Reset Filters
              </button>
            ) : (
              canWrite && (
                <Link
                  to="/catalogue/categories/new"
                  className="mt-1 inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Category</span>
                </Link>
              )
            )}
          </div>
        ) : viewMode === 'cards' ? (
          /* SIMPLIFIED COMPACT 3-PER-ROW CARD VIEW */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paginatedRows.map((cat) => {
              const tone = resolveCategoryColor(cat.color, cat.name)
              const viewHref = `/catalogue/categories/${encodeURIComponent(cat.id)}`
              return (
                <article
                  key={cat.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Link
                      to={viewHref}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${tone.iconBg} ${tone.iconText} ${tone.border}`}
                      aria-label={`Open ${cat.name}`}
                    >
                      <TagIcon className="h-4.5 w-4.5" />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        to={viewHref}
                        className="block font-heading text-sm font-bold text-ink hover:text-primary hover:underline truncate"
                      >
                        {cat.name}
                      </Link>
                      <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                        {cat.products.length} {cat.products.length === 1 ? 'product' : 'products'}
                      </p>
                    </div>
                  </div>

                  {/* Footer: Status + Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(
                        cat.status,
                      )}`}
                    >
                      {cat.status}
                    </span>
                    {renderRowActions(cat)}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          /* SIMPLIFIED LIST VIEW */
          <>
            {/* Mobile List */}
            <div className="divide-y divide-divider md:hidden">
              {paginatedRows.map((cat) => {
                const tone = resolveCategoryColor(cat.color, cat.name)
                const viewHref = `/catalogue/categories/${encodeURIComponent(cat.id)}`
                return (
                  <div key={cat.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={viewHref} className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${tone.iconBg} ${tone.iconText} ${tone.border}`}
                        >
                          <TagIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-heading text-sm font-bold text-ink truncate">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            {cat.products.length} {cat.products.length === 1 ? 'product' : 'products'}
                          </p>
                        </div>
                      </Link>
                      <span
                        className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(
                          cat.status,
                        )}`}
                      >
                        {cat.status}
                      </span>
                    </div>
                    <div className="flex justify-end">{renderRowActions(cat)}</div>
                  </div>
                )
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-divider bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 pl-4 pr-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Products</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60 text-xs sm:text-sm">
                  {paginatedRows.map((cat) => {
                    const tone = resolveCategoryColor(cat.color, cat.name)
                    const viewHref = `/catalogue/categories/${encodeURIComponent(cat.id)}`
                    return (
                      <tr
                        key={cat.id}
                        onClick={() => navigate(viewHref)}
                        className="hover:bg-app/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${tone.iconBg} ${tone.iconText} ${tone.border}`}
                            >
                              <TagIcon className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-ink truncate">
                              {cat.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                          {cat.products.length}{' '}
                          <span className="font-normal text-ink-muted">
                            {cat.products.length === 1 ? 'product' : 'products'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                              cat.status,
                            )}`}
                          >
                            {cat.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          {renderRowActions(cat)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <TablePagination
          totalItems={visibleRows.length}
          currentPage={safePage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(next) => {
            setPageSize(next)
            setCurrentPage(1)
          }}
          itemLabel="categories"
          pageSizeOptions={[9, 18, 27]}
        />
      </div>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-category-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-divider bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-divider bg-gray-200/80 px-5 py-3.5">
              <h2 id="delete-category-title" className="font-heading text-sm font-bold text-ink">
                Delete Category
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close dialog"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-divider text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs sm:text-sm text-ink">
              {deleteTarget.products.length > 0 ? (
                <>
                  <p>
                    <strong>{deleteTarget.name}</strong> currently has{' '}
                    <strong>
                      {deleteTarget.products.length}{' '}
                      {deleteTarget.products.length === 1 ? 'product' : 'products'}
                    </strong>{' '}
                    assigned to it.
                  </p>
                  <p className="text-xs text-ink-muted">
                    Reassign or delete those products before permanently deleting this category, or
                    retire those products and archive the category instead.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Permanently delete <strong>{deleteTarget.name}</strong>?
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
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              {deleteTarget.products.length > 0 ? (
                <Link
                  to={`/catalogue/categories/${encodeURIComponent(deleteTarget.id)}`}
                  onClick={() => setDeleteTarget(null)}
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

export default CategoriesPage
