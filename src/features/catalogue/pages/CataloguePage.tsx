import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueItem, CategoryType } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DownloadIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { formatMoney } from '../../sales/data/mockSales'

type CatalogueTab = 'all' | 'active' | 'low' | 'retired'

export function CataloguePage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const { catalogue, catalogueCategories, toggleProductStatus } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const [categorySelection, setCategoryFilter] = useState<'all' | CategoryType>('all')
  const categoryFilter = categorySelection === 'all' || catalogue.some((p) => p.category === categorySelection) ? categorySelection : 'all'
  const [activeTab, setActiveTab] = useState<CatalogueTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info' | 'warning'; message: string } | null>(
    navNotice ? { variant: 'success', message: navNotice } : null,
  )

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return catalogue.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q)
      )
    })
  }, [catalogue, categoryFilter, searchQuery])

  const counts = useMemo(() => {
    const active = baseFiltered.filter((i) => i.status === 'Active').length
    const low = baseFiltered.filter(
      (i) => i.status === 'Active' && i.stock <= i.reorderThreshold,
    ).length
    const retired = baseFiltered.filter((i) => i.status === 'Retired').length
    return { all: baseFiltered.length, active, low, retired }
  }, [baseFiltered])

  const visibleItems = useMemo(() => {
    if (activeTab === 'active') return baseFiltered.filter((i) => i.status === 'Active')
    if (activeTab === 'low') {
      return baseFiltered.filter((i) => i.status === 'Active' && i.stock <= i.reorderThreshold)
    }
    if (activeTab === 'retired') return baseFiltered.filter((i) => i.status === 'Retired')
    return baseFiltered
  }, [baseFiltered, activeTab])

  const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = visibleItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalValue = useMemo(
    () => catalogue.reduce((sum, i) => sum + i.price * i.stock, 0),
    [catalogue],
  )

  const handleToggleStatus = (item: CatalogueItem) => {
    let next
    try { next = toggleProductStatus(item.id) }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to change product status.' }); return }
    setFeedback({ variant: 'info', message: `${item.name} marked as ${next}.` })
  }

  const tabTheme: Record<
    CatalogueTab,
    { card: string; headerBar: string; thead: string; row: string; activeTab: string; badge: string }
  > = {
    all: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      activeTab: 'bg-primary text-on-primary shadow-xs',
      badge: 'bg-white/20 text-on-primary',
    },
    active: {
      card: 'border-emerald-200/80 bg-surface',
      headerBar: 'bg-emerald-50/75 border-emerald-200/60',
      thead: 'bg-emerald-50 text-emerald-900 border-emerald-200/60',
      row: 'even:bg-emerald-50/35 hover:bg-emerald-50/70',
      activeTab: 'bg-emerald-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    low: {
      card: 'border-amber-200/80 bg-surface',
      headerBar: 'bg-amber-50/75 border-amber-200/60',
      thead: 'bg-amber-50 text-amber-900 border-amber-200/60',
      row: 'even:bg-amber-50/35 hover:bg-amber-50/70',
      activeTab: 'bg-amber-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    retired: {
      card: 'border-slate-200 bg-surface',
      headerBar: 'bg-slate-100/75 border-slate-200/80',
      thead: 'bg-slate-100 text-slate-700 border-slate-200/80',
      row: 'even:bg-slate-50/70 hover:bg-slate-100/60',
      activeTab: 'bg-slate-700 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
  }

  const theme = tabTheme[activeTab]

  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {/* Simple Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex items-center sm:w-44">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'all' | CategoryType)
              setCurrentPage(1)
            }}
            className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs focus:border-primary focus:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            {[...new Set(catalogue.map((p) => p.category))].sort().map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <svg
            className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {can(session?.activeBusiness.role, 'catalogue.write') && <Link to="/catalogue/options" className="rounded-lg border border-divider px-3 py-2 text-xs font-semibold text-primary">Categories &amp; Units</Link>}
          <Link
            to="/catalogue/import"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 transition whitespace-nowrap"
          >
            <DownloadIcon className="h-4 w-4 text-ink-muted rotate-180" />
            <span>Import CSV</span>
          </Link>

          <Link
            to="/catalogue/new"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Products</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <PackageIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {catalogue.length}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Stock Value</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(totalValue)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Low Stock</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <AlertTriangleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {counts.low}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Categories</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <SlidersIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {catalogueCategories.filter((option) => option.status === 'Active').length}
          </span>
        </div>
      </div>

      {/* Dynamic-Tinted Catalogue Table */}
      <div className={`rounded-xl border shadow-2xs overflow-hidden transition-colors ${theme.card}`}>
        <div
          className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors ${theme.headerBar}`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ['all', 'All', counts.all],
              ['active', 'Active', counts.active],
              ['low', 'Low Stock', counts.low],
              ['retired', 'Retired', counts.retired],
            ] as const).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab(key)
                  setCurrentPage(1)
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? tabTheme[key].activeTab
                    : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    activeTab === key ? tabTheme[key].badge : 'bg-app text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full xl:w-60 shrink-0">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginatedItems.map((item) => (
            <div key={item.id} className={`p-3.5 space-y-2 ${theme.row}`}>
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ThumbnailImage src={item.image} alt={item.name} className="h-10 w-10 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{item.name}</div>
                    <div className="font-mono text-xs text-ink-muted mt-0.5">{item.sku}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-ink text-sm tabular-nums">
                    {currency} {formatMoney(item.price)}
                  </div>
                  <div className="text-xs text-ink-muted">{item.stock} {item.unit || 'Each'} in stock</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="rounded bg-surface border border-divider/70 px-2 py-0.5 font-medium text-ink">
                  {item.category} / {item.unit || 'Each'}
                </span>
                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/catalogue/${item.id}/edit`}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink"
                  >
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item)}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer"
                  >
                    {item.status === 'Active' ? 'Retire' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                <th className="py-3 px-4 font-bold">Product</th>
                <th className="py-3 px-3 font-bold">Category</th>
                <th className="py-3 px-3 font-bold">Barcode</th>
                <th className="py-3 px-3 font-bold text-right">Price ({currency})</th>
                <th className="py-3 px-3 font-bold text-center">Stock</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginatedItems.map((item) => {
                const isLow = item.stock <= item.reorderThreshold
                return (
                  <tr key={item.id} className={`transition-colors ${theme.row}`}>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <ThumbnailImage src={item.image} alt={item.name} className="h-9 w-9 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-ink text-sm truncate max-w-[200px]">
                            {item.name}
                          </div>
                          <div className="font-mono text-xs text-ink-muted mt-0.5">{item.sku}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="rounded-md bg-surface border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                        {item.category} / {item.unit || 'Each'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">
                      {item.barcode}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <div className="font-bold text-ink text-sm">{formatMoney(item.price)}</div>
                      {item.branchOverridePrice !== undefined && (
                        <div className="text-[11px] text-primary font-medium">
                          Current branch: {formatMoney(item.branchOverridePrice)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          isLow
                            ? 'bg-rose-100/90 text-rose-800'
                            : 'bg-emerald-100/80 text-emerald-800'
                        }`}
                      >
                        {item.stock}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.status === 'Active'
                            ? 'bg-emerald-100/90 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === 'Active' ? 'bg-emerald-600' : 'bg-slate-500'
                          }`}
                        />
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/catalogue/${item.id}/edit`}
                          className="inline-flex h-8 items-center rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 transition cursor-pointer"
                        >
                          {item.status === 'Active' ? 'Retire' : 'Restore'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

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
      </div>
    </div>
  )
}

export default CataloguePage
