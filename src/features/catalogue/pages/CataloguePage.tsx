import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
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
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { saveProduct } from '../../demo/lib/operations'
import type { DemoProduct } from '../../demo/types'
import { can } from '../../auth/lib/permissions'
import { formatMoney } from '../../sales/data/mockSales'

type CategoryType = 'Laptops' | 'Desktops' | 'Monitors' | 'Accessories'
type CatalogueTab = 'all' | 'active' | 'low' | 'retired'

type CatalogueItem = DemoProduct & { stock: number }

const IMAGE_CHOICES: { label: string; src: string }[] = [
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

const SAMPLE_CSV_PREVIEW = [
  { sku: 'SKU-LPT-MBP14', barcode: '8901001001', name: 'MacBook Pro 14" M3', price: 18500, action: 'Update' as const, error: null },
  { sku: 'SKU-LPT-ASUSG14', barcode: '8901001009', name: 'ASUS ROG Zephyrus G14', price: 16800, action: 'Create' as const, error: null },
  { sku: 'SKU-MON-SAM32', barcode: '8901003001', name: 'Samsung 32" Smart Monitor', price: 4200, action: 'Error' as const, error: 'Duplicate barcode (8901003001)' },
]


export function CataloguePage() {
  const { session } = useAuth()
  return <CatalogueWorkspace key={session?.activeBusiness.businessId} />
}

function CatalogueWorkspace() {
  const { session } = useAuth()
  const currency = session?.activeBusiness.currency || 'GHS'
  const canWrite = can(session?.activeBusiness.role, 'catalogue.write')

  const { state, mutate } = useDemo()
  const branch = session?.activeBranch || session?.activeBusiness.branches[0]
  const items: CatalogueItem[] = useMemo(() => state.products.map((p) => ({
    ...p, stock: state.balances.find((b) => b.productId === p.id && b.branchId === branch?.id)?.onHand ?? 0,
  })), [state.products, state.balances, branch])
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryType>('all')
  const [activeTab, setActiveTab] = useState<CatalogueTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info' | 'danger'; message: string } | null>(
    null,
  )

  // Add/Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formName, setFormName] = useState('')
  const [formSku, setFormSku] = useState('')
  const [formBarcode, setFormBarcode] = useState('')
  const [formCategory, setFormCategory] = useState<CategoryType>('Laptops')
  const [formPrice, setFormPrice] = useState('')
  const [formReorder, setFormReorder] = useState('5')
  const [formImage, setFormImage] = useState<string>(PRODUCT_IMAGES.macbook)
  const [formError, setFormError] = useState<string | null>(null)

  // CSV Import Preview Modal
  const [showCsvModal, setShowCsvModal] = useState(false)

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q)
      )
    })
  }, [items, categoryFilter, searchQuery])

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
    () => items.reduce((sum, i) => sum + i.price * i.stock, 0),
    [items],
  )

  const openCreateModal = () => {
    setEditingId(null)
    setFormName('')
    setFormSku('')
    setFormBarcode('')
    setFormCategory('Laptops')
    setFormPrice('')
    setFormReorder('5')
    setFormImage(PRODUCT_IMAGES.macbook)
    setFormError(null)
    setModalOpen(true)
  }

  const openEditModal = (item: CatalogueItem) => {
    setEditingId(item.id)
    setFormName(item.name)
    setFormSku(item.sku)
    setFormBarcode(item.barcode)
    setFormCategory(item.category)
    setFormPrice(String(item.price))
    setFormReorder(String(item.reorderThreshold))
    setFormImage(item.image)
    setFormError(null)
    setModalOpen(true)
  }

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const id = editingId || `prod_${crypto.randomUUID()}`
    try {
      mutate((current, actor) => {
        const existing = current.products.find((p) => p.id === id)
        return saveProduct(current, {
          id, name: formName.trim(), sku: formSku.trim() || `SKU-${id.slice(-8)}`,
          barcode: formBarcode.trim() || `BC-${id.slice(-8)}`,
          category: formCategory, price: Number(formPrice),
          reorderThreshold: Number(formReorder), image: formImage,
          trackStock: existing?.trackStock ?? true, status: existing?.status ?? 'Active',
        }, actor)
      })
      setModalOpen(false)
      setFeedback({ variant: 'success', message: `${editingId ? 'Updated' : 'Added'} ${formName.trim()}. Changes are shared with checkout and inventory.` })
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Could not save product.') }
  }

  const handleToggleStatus = (item: CatalogueItem) => {
    try {
      mutate((current, actor) => {
        const product = current.products.find((p) => p.id === item.id)
        if (!product) throw new Error('Product no longer exists.')
        return saveProduct(current, { ...product, status: product.status === 'Active' ? 'Retired' : 'Active' }, actor)
      })
      setFeedback({ variant: 'info', message: `${item.name} status updated across the catalogue and checkout.` })
    } catch (err) { setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Could not update product.' }) }
  }

  const handleApplyCsvImport = () => {
    let created = 0
    let updated = 0
    try {
      mutate((current, actor) => {
        let next = current
        for (const row of SAMPLE_CSV_PREVIEW.filter((r) => !r.error)) {
          const existing = next.products.find((p) => p.sku === row.sku)
          next = saveProduct(next, {
            id: existing?.id ?? `prod_${crypto.randomUUID()}`, name: row.name,
            sku: row.sku, barcode: row.barcode, price: row.price,
            category: existing?.category ?? 'Laptops', reorderThreshold: existing?.reorderThreshold ?? 5,
            image: existing?.image ?? PRODUCT_IMAGES.dellXps, trackStock: true, status: existing?.status ?? 'Active',
          }, actor)
          if (existing) updated += 1
          else created += 1
        }
        return next
      })
      setShowCsvModal(false)
      setFeedback({ variant: 'success', message: `Sample import: ${created} created, ${updated} updated, 1 invalid sample row skipped. Add opening stock in inventory for new products.` })
    } catch (err) { setShowCsvModal(false); setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Import failed.' }) }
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
      <p className="text-sm text-ink-muted">Stock shown for {branch?.name || 'the selected shop'}. Manage opening stock, receipts and counts in Inventory; quantities are shared with checkout.</p>
      {!canWrite && <Alert variant="info">Catalogue access is read-only for your role. The business owner manages products, prices and imports.</Alert>}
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
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex items-center flex-1 sm:flex-none sm:w-44">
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
              <option value="Laptops">Laptops</option>
              <option value="Desktops">Desktops</option>
              <option value="Monitors">Monitors</option>
              <option value="Accessories">Accessories</option>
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
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            disabled={!canWrite}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 transition cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-4 w-4 text-ink-muted rotate-180" />
            <span>Import CSV</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={!canWrite}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Products
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <PackageIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {items.length}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Stock Value
            </span>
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
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Low Stock
            </span>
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
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Categories
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <SlidersIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            4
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
                  <div className="text-xs text-ink-muted">{item.stock} in stock</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="rounded bg-surface border border-divider/70 px-2 py-0.5 font-medium text-ink">
                  {item.category}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                  disabled={!canWrite}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item)}
                  disabled={!canWrite}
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
                        {item.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">
                      {item.barcode}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <div className="font-bold text-ink text-sm">{formatMoney(item.price)}</div>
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
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          disabled={!canWrite}
                          className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          disabled={!canWrite}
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

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleSaveProduct}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-divider bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">
                {editingId ? 'Edit Product' : 'Add Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && <Alert variant="danger" className="py-2 text-xs">{formError}</Alert>}

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MacBook Air 15 M3"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    placeholder="SKU-LPT-MBA15"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Barcode</label>
                  <input
                    type="text"
                    required
                    placeholder="8901001015"
                    value={formBarcode}
                    onChange={(e) => setFormBarcode(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as CategoryType)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="Laptops">Laptops</option>
                    <option value="Desktops">Desktops</option>
                    <option value="Monitors">Monitors</option>
                    <option value="Accessories">Accessories</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Selling Price ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">On hand (selected shop)</label>
                  <input
                    type="number"
                    min="0"
                    value={editingId ? items.find((item) => item.id === editingId)?.stock ?? 0 : 0}
                    readOnly
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  <Link to="/inventory/opening-stock" className="mt-1 inline-block text-xs text-primary underline">Enter opening stock in inventory</Link>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Low-Stock Alert</label>
                  <input
                    type="number"
                    min="1"
                    value={formReorder}
                    onChange={(e) => setFormReorder(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Product Photo</label>
                <div className="grid grid-cols-7 gap-1.5">
                  {IMAGE_CHOICES.map((img) => (
                    <button
                      key={img.src}
                      type="button"
                      onClick={() => setFormImage(img.src)}
                      title={img.label}
                      className={`overflow-hidden rounded-lg border-2 transition cursor-pointer ${
                        formImage === img.src ? 'border-primary ring-2 ring-primary/25' : 'border-transparent'
                      }`}
                    >
                      <img src={img.src} alt={img.label} className="h-10 w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-divider bg-app/30 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9.5 rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                {editingId ? 'Save Changes' : 'Add Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Preview Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setShowCsvModal(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">CSV Import Preview</h2>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="divide-y divide-divider/60 rounded-xl border border-divider overflow-hidden text-xs">
                {SAMPLE_CSV_PREVIEW.map((row) => (
                  <div key={row.sku} className="flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">{row.name}</div>
                      <div className="font-mono text-ink-muted">{row.sku} &middot; {row.barcode}</div>
                      {row.error && <div className="text-rose-700 font-medium mt-0.5">{row.error}</div>}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold shrink-0 ${
                        row.action === 'Create'
                          ? 'bg-emerald-100 text-emerald-800'
                          : row.action === 'Update'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {row.action}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyCsvImport}
                  className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Import Valid Rows (2)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CataloguePage
