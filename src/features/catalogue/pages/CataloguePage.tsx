import { useContext, useEffect, useMemo, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveCatalogueView } from '../components/LiveCatalogueView'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueItem, CategoryType } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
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
import { formatMoney } from '../../sales/data/mockSales'

type CatalogueTab = 'all' | 'active' | 'low' | 'retired'
type CatalogueSortBy = 'recent' | 'name' | 'price_desc' | 'price_asc' | 'stock_asc'
type CatalogueViewMode = 'cards' | 'list'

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

function PencilSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function ArchiveSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
    </svg>
  )
}

export function CataloguePage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveCatalogueView />
  }
  return <LegacyCataloguePage />
}

function LegacyCataloguePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const {
    catalogue,
    catalogueCategories,
    toggleProductStatus,
    deleteProduct,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const canWrite = can(session?.activeBusiness.role, 'catalogue.write')
  const canExport = can(session?.activeBusiness.role, 'export')

  const [viewMode, setViewMode] = useState<CatalogueViewMode>('cards')
  const urlCategory = new URLSearchParams(location.search).get('category')
  const [categorySelection, setCategoryFilter] = useState<'all' | CategoryType>(
    () => urlCategory || 'all',
  )
  const categoryFilter =
    categorySelection === 'all' ||
    catalogue.some((p) => p.category === categorySelection) ||
    catalogueCategories.some((c) => c.name === categorySelection)
      ? categorySelection
      : 'all'
  const [activeTab, setActiveTab] = useState<CatalogueTab>('all')
  const [sortBy, setSortBy] = useState<CatalogueSortBy>('recent')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [deleteTarget, setDeleteTarget] = useState<CatalogueItem | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!deleteTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteTarget])

  const isLowStock = (item: CatalogueItem) =>
    item.status === 'Active' && item.trackStock && item.stock <= item.reorderThreshold

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return catalogue.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [catalogue, categoryFilter, searchQuery])

  const counts = useMemo(() => {
    const active = baseFiltered.filter((i) => i.status === 'Active').length
    const low = baseFiltered.filter((i) => isLowStock(i)).length
    const retired = baseFiltered.filter((i) => i.status === 'Retired').length
    return { all: baseFiltered.length, active, low, retired }
  }, [baseFiltered])

  const visibleItems = useMemo(() => {
    const tabbed =
      activeTab === 'active'
        ? baseFiltered.filter((i) => i.status === 'Active')
        : activeTab === 'low'
          ? baseFiltered.filter((i) => isLowStock(i))
          : activeTab === 'retired'
            ? baseFiltered.filter((i) => i.status === 'Retired')
            : baseFiltered

    if (sortBy === 'recent') return tabbed

    return [...tabbed].sort((a, b) => {
      if (sortBy === 'price_desc') return b.price - a.price
      if (sortBy === 'price_asc') return a.price - b.price
      if (sortBy === 'stock_asc') {
        const aStock = a.trackStock ? a.stock : Number.POSITIVE_INFINITY
        const bStock = b.trackStock ? b.stock : Number.POSITIVE_INFINITY
        return aStock - bStock
      }
      return a.name.localeCompare(b.name)
    })
  }, [baseFiltered, activeTab, sortBy])

  const hasFilters =
    categoryFilter !== 'all' ||
    activeTab !== 'all' ||
    sortBy !== 'recent' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setCategoryFilter('all')
    setActiveTab('all')
    setSortBy('recent')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = visibleItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  // Active tracked stock retail value
  const totalValue = useMemo(
    () =>
      catalogue
        .filter((i) => i.status === 'Active' && i.trackStock)
        .reduce((sum, i) => sum + i.price * Math.max(0, i.stock), 0),
    [catalogue],
  )
  const globalLowCount = useMemo(
    () => catalogue.filter((i) => isLowStock(i)).length,
    [catalogue],
  )
  const activeCategoriesCount = catalogueCategories.filter((o) => o.status === 'Active').length

  const handleToggleStatus = (item: CatalogueItem) => {
    try {
      const next = toggleProductStatus(item.id)
      setFeedback({ variant: 'info', message: `${item.name} marked as ${next}.` })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to change product status.',
      })
    }
  }

  const handleConfirmDelete = () => {
    if (!deleteTarget) return
    const target = deleteTarget
    try {
      deleteProduct(target.id)
      setDeleteTarget(null)
      setFeedback({
        variant: 'success',
        message: `Deleted "${target.name}" (${target.sku}) from catalogue.`,
      })
    } catch (cause) {
      setDeleteTarget(null)
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to delete product.',
      })
    }
  }

  const handleExportCsv = () => {
    if (!canExport) return
    downloadCsvFile(`catalogue_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Name',
        'SKU',
        'Barcode',
        'Category',
        'Unit',
        `Price (${currency})`,
        'Stock',
        'Reorder Threshold',
        'Track Stock',
        'Status',
      ],
      ...visibleItems.map((i) => [
        i.name,
        i.sku,
        i.barcode,
        i.category,
        i.unit || 'Each',
        i.price,
        i.trackStock ? i.stock : 'Service',
        i.reorderThreshold,
        i.trackStock ? 'Yes' : 'No',
        i.status,
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleItems.length} product${visibleItems.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const statusPill = (status: CatalogueItem['status']) =>
    status === 'Active'
      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
      : 'bg-app text-ink-muted border border-divider'

  const stockBadge = (item: CatalogueItem) => {
    if (!item.trackStock) {
      return {
        label: 'Service',
        cls: 'bg-sky-50 text-sky-800 border border-sky-200/80',
      }
    }
    if (item.stock <= 0) {
      return {
        label: 'Out of stock',
        cls: 'bg-rose-50 text-rose-800 border border-rose-200/80',
      }
    }
    if (item.stock <= item.reorderThreshold) {
      return {
        label: `Low (${item.stock})`,
        cls: 'bg-amber-50 text-amber-900 border border-amber-200/80',
      }
    }
    return {
      label: `${item.stock} in stock`,
      cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Product Catalogue
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage retail products, branch prices, stock tracking, and selling categories
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/catalogue/categories"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition whitespace-nowrap"
          >
            <TagIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Categories</span>
          </Link>
          {canWrite && (
            <Link
              to="/catalogue/options"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition whitespace-nowrap"
            >
              <SlidersIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Units</span>
            </Link>
          )}
          {canExport && (
            <button
              type="button"
              disabled={visibleItems.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          {canWrite && (
            <>
              <Link
                to="/catalogue/import"
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app transition whitespace-nowrap"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-ink-muted rotate-180" />
                <span>Import CSV</span>
              </Link>
              <Link
                to="/catalogue/new"
                className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Add Product</span>
              </Link>
            </>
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
          <p className="text-xs sm:text-sm font-bold text-black">Products</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {catalogue.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Total catalogue items</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('active')
            setSortBy('price_desc')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Stock Value</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(totalValue)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active tracked inventory</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab((cur) => (cur === 'low' ? 'all' : 'low'))
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Low Stock</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              globalLowCount > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {globalLowCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">At or below reorder point</p>
        </button>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Categories</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {activeCategoriesCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active retail groups</p>
        </div>
      </div>

      {/* Main Catalogue Container */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Underline Tabs + View Switcher + Filters */}
        <div className="border-b border-divider px-4 pt-2 space-y-2.5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', 'All', counts.all],
                  ['active', 'Active', counts.active],
                  ['low', 'Low Stock', counts.low],
                  ['retired', 'Retired', counts.retired],
                ] as const
              ).map(([key, label, count]) => {
                const active = activeTab === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActiveTab(key)
                      setCurrentPage(1)
                    }}
                    className={`relative flex items-center gap-1.5 pb-3 pt-1 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                      active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`text-[11px] tabular-nums ${
                        key === 'low' && count > 0
                          ? 'font-semibold text-amber-800'
                          : 'text-ink-muted'
                      }`}
                    >
                      {count}
                    </span>
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Filter, Sort, Search & Card/List Toggle */}
            <div className="flex flex-wrap items-center gap-2 pb-2.5 lg:pb-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as 'all' | CategoryType)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="all">All Categories</option>
                {[
                  ...new Set([
                    ...catalogueCategories.map((c) => c.name),
                    ...catalogue.map((p) => p.category),
                  ]),
                ]
                  .sort()
                  .map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
              </select>

              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as CatalogueSortBy)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="recent">Sort: Newest First</option>
                <option value="name">Sort: Name A–Z</option>
                <option value="price_desc">Sort: Price High–Low</option>
                <option value="price_asc">Sort: Price Low–High</option>
                <option value="stock_asc">Sort: Stock Low–High</option>
              </select>

              <div className="relative flex-1 sm:w-52 min-w-[160px]">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search name, SKU, barcode..."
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
                aria-label="Catalogue view mode"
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
        {paginatedItems.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No products found</p>
            <p className="text-xs text-ink-muted">
              {hasFilters
                ? 'Adjust your filters or search query to see matching products.'
                : 'Add your first product or import a CSV to populate your catalogue.'}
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
                  to="/catalogue/new"
                  className="mt-1 inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Product</span>
                </Link>
              )
            )}
          </div>
        ) : viewMode === 'cards' ? (
          /* COMPACT 3-PER-ROW CARD VIEW */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paginatedItems.map((item) => {
              const badge = stockBadge(item)
              return (
                <article
                  key={item.id}
                  className="group flex flex-col justify-between gap-2.5 rounded-xl border border-divider bg-surface p-3 hover:border-primary/40 transition-colors"
                >
                  {/* Essential Info Only: Photo + Name + Category/Unit + Price + Stock */}
                  <div className="flex items-start gap-3 min-w-0">
                    <Link
                      to={`/catalogue/${item.id}`}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-divider/70 bg-app"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/catalogue/${item.id}`}
                          className="min-w-0 font-heading text-sm font-bold text-ink hover:text-primary hover:underline truncate"
                        >
                          {item.name}
                        </Link>
                        <span
                          className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted truncate">
                        {item.category} / {item.unit || 'Each'}
                      </p>
                      <p className="font-heading text-sm font-extrabold text-primary tabular-nums pt-0.5">
                        {currency} {formatMoney(item.price)}
                      </p>
                    </div>
                  </div>

                  {/* Footer: Status + Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(
                        item.status,
                      )}`}
                    >
                      {item.status}
                    </span>

                    <div className="inline-flex items-center gap-1 shrink-0">
                      <Link
                        to={`/catalogue/${item.id}`}
                        title={`View ${item.name}`}
                        aria-label={`View ${item.name}`}
                        className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                      </Link>

                      {canWrite && (
                        <>
                          <Link
                            to={`/catalogue/${item.id}/edit`}
                            title={`Edit ${item.name}`}
                            aria-label={`Edit ${item.name}`}
                            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition"
                          >
                            <PencilSvg className="h-3.5 w-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            title={item.status === 'Active' ? 'Retire product' : 'Restore product'}
                            aria-label={
                              item.status === 'Active'
                                ? `Retire ${item.name}`
                                : `Restore ${item.name}`
                            }
                            className={`flex h-7.5 w-7.5 items-center justify-center rounded-lg border transition cursor-pointer ${
                              item.status === 'Active'
                                ? 'border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:border-amber-300'
                                : 'border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300'
                            }`}
                          >
                            {item.status === 'Active' ? (
                              <ArchiveSvg className="h-3.5 w-3.5" />
                            ) : (
                              <RefreshCwIcon className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title={`Delete ${item.name}`}
                            aria-label={`Delete ${item.name}`}
                            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition cursor-pointer"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          /* SIMPLIFIED LIST (TABLE) VIEW */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-3 text-right">Price ({currency})</th>
                  <th className="py-2.5 px-3 text-center">Stock</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedItems.map((item) => {
                  const badge = stockBadge(item)
                  return (
                    <tr
                      key={item.id}
                      onClick={() => navigate(`/catalogue/${item.id}`)}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage
                            src={item.image}
                            alt={item.name}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[260px]">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-ink-muted mt-0.5">
                              {item.category} / {item.unit || 'Each'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                        {formatMoney(item.price)}
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                            item.status,
                          )}`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/catalogue/${item.id}`}
                            title={`View ${item.name}`}
                            aria-label={`View ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </Link>

                          {canWrite && (
                            <>
                              <Link
                                to={`/catalogue/${item.id}/edit`}
                                title={`Edit ${item.name}`}
                                aria-label={`Edit ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition"
                              >
                                <PencilSvg className="h-4 w-4" />
                              </Link>

                              <button
                                type="button"
                                onClick={() => handleToggleStatus(item)}
                                title={
                                  item.status === 'Active' ? 'Retire product' : 'Restore product'
                                }
                                aria-label={
                                  item.status === 'Active'
                                    ? `Retire ${item.name}`
                                    : `Restore ${item.name}`
                                }
                                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                                  item.status === 'Active'
                                    ? 'border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:border-amber-300'
                                    : 'border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300'
                                }`}
                              >
                                {item.status === 'Active' ? (
                                  <ArchiveSvg className="h-4 w-4" />
                                ) : (
                                  <RefreshCwIcon className="h-4 w-4" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                title={`Delete ${item.name}`}
                                aria-label={`Delete ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition cursor-pointer"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            </>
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

        {visibleItems.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={visibleItems.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="products"
          />
        )}
      </section>

      {/* Delete Confirmation Alert Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="delete-product-title"
                  className="font-heading text-base font-bold text-black"
                >
                  Delete Product
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  This removes the item from Catalogue, Inventory, and POS.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Cancel delete"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-divider/80 bg-app/45 p-3.5 flex items-center gap-3">
              <ThumbnailImage
                src={deleteTarget.image}
                alt={deleteTarget.name}
                className="h-10 w-10 rounded-lg shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink truncate">{deleteTarget.name}</p>
                <p className="font-mono text-xs text-ink-muted">
                  {deleteTarget.sku} &middot; {currency} {formatMoney(deleteTarget.price)}
                </p>
              </div>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Historical sales receipts that already include this product remain intact and
              unaffected.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete Product</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CataloguePage
