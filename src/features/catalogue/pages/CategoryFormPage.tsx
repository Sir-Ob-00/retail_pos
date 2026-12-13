import { useContext, useRef, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveCategoryFormView } from '../components/LiveCategoryFormView'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  RefreshCwIcon,
  TagIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import { CATEGORY_COLOR_TOKENS, resolveCategoryColor } from '../lib/categoryColors'

const CATEGORY_SUGGESTIONS: { name: string; description: string; color: string }[] = [
  { name: 'Beverages', description: 'Bottled water, soft drinks, juices, and hot beverages', color: 'sky' },
  { name: 'Groceries', description: 'Packaged pantry staples, grains, oils, and dry goods', color: 'emerald' },
  { name: 'Snacks & Bakery', description: 'Biscuits, crisps, pastries, and ready-to-eat snacks', color: 'amber' },
  { name: 'Personal Care', description: 'Toiletries, skincare, soaps, and everyday cosmetics', color: 'rose' },
  { name: 'Household', description: 'Cleaning supplies, detergents, paper goods, and home essentials', color: 'plum' },
  { name: 'Electronics', description: 'Phones, chargers, cables, audio, and consumer tech', color: 'indigo' },
  { name: 'Apparel', description: 'Clothing, footwear, bags, and fashion accessories', color: 'violet' },
  { name: 'Stationery', description: 'Notebooks, pens, office supplies, and packaging materials', color: 'slate' },
]

export function CategoryFormPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveCategoryFormView />
  }
  return <LegacyCategoryFormPage />
}

function LegacyCategoryFormPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  return <CategoryFormWorkspace key={`${session?.activeBusiness.businessId}-${id || 'new'}`} />
}

function CategoryFormWorkspace() {
  const { id } = useParams<{ id: string }>()
  const decodedId = id ? decodeURIComponent(id) : undefined
  const navigate = useNavigate()
  const { session } = useAuth()
  const {
    catalogue = [],
    catalogueCategories = [],
    saveCatalogueOption,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const existing = decodedId ? catalogueCategories.find((c) => c.id === decodedId) : undefined
  const isEditing = Boolean(existing)

  const [name, setName] = useState(existing?.name || '')
  const [description, setDescription] = useState(existing?.description || '')
  const [color, setColor] = useState(
    existing?.color || resolveCategoryColor(existing?.color, existing?.name || 'plum').id,
  )
  const [error, setError] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const nameInputRef = useRef<HTMLInputElement | null>(null)

  if (decodedId && !existing) {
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

  const trimmedName = name.trim()
  const isReserved = trimmedName.toLowerCase() === 'all'
  const duplicate = trimmedName
    ? catalogueCategories.find(
        (c) => c.id !== existing?.id && c.name.toLowerCase() === trimmedName.toLowerCase(),
      )
    : undefined

  const linkedProducts = existing
    ? catalogue.filter((p) => p.category === existing.name)
    : []
  const linkedActiveCount = linkedProducts.filter((p) => p.status === 'Active').length
  const linkedStockValue = linkedProducts.reduce(
    (sum, p) => sum + (p.status === 'Active' && p.trackStock ? p.price * Math.max(0, p.stock) : 0),
    0,
  )

  const activeColorToken = resolveCategoryColor(color, trimmedName || 'Category')

  const availableSuggestions = CATEGORY_SUGGESTIONS.filter(
    (s) => !catalogueCategories.some((c) => c.name.toLowerCase() === s.name.toLowerCase()),
  )

  const submitCategory = (stayOnPage: boolean) => {
    setError(null)
    setSuccessNotice(null)

    if (!trimmedName) {
      setError('Enter a category name.')
      return
    }
    if (trimmedName.length > 60) {
      setError('Category name must be 60 characters or fewer.')
      return
    }
    if (isReserved) {
      setError('"All" is reserved for filtering. Choose a different category name.')
      return
    }
    if (duplicate) {
      setError(
        duplicate.status === 'Archived'
          ? `"${duplicate.name}" already exists as an archived category. Restore it from the Categories list instead.`
          : `Category "${duplicate.name}" already exists.`,
      )
      return
    }

    try {
      saveCatalogueOption('categories', trimmedName, existing?.id, {
        description: description.trim(),
        color,
      })

      if (existing) {
        navigate('/catalogue/categories', {
          state: { notice: `Updated category "${trimmedName}".` },
        })
      } else if (stayOnPage) {
        setSuccessNotice(`Added category "${trimmedName}". Ready for the next one.`)
        setName('')
        setDescription('')
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
        nameInputRef.current?.focus()
      } else {
        navigate('/catalogue/categories', {
          state: { notice: `Added category "${trimmedName}".` },
        })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save category.')
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitCategory(false)
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue/categories"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to categories"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
                {isEditing ? `Edit ${existing?.name}` : 'Add Category'}
              </h1>
              {existing && (
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    existing.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {existing.status}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted">
              Create and style product categories for your catalogue, POS checkout, and reports
            </p>
          </div>
        </div>
      </div>

      {successNotice && (
        <Alert variant="success" onDismiss={() => setSuccessNotice(null)} className="py-2.5 text-sm">
          {successNotice}
        </Alert>
      )}

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="py-2.5 text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Card 1: Category Details */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Category Details</h2>
              <p className="text-xs text-ink-muted">
                Name and optional description shown across product management
              </p>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="category-name" className="text-xs font-semibold text-ink">
                    Category Name
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {name.length} / 60
                  </span>
                </div>
                <input
                  ref={nameInputRef}
                  id="category-name"
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g. Groceries, Beverages, Electronics"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                {duplicate && (
                  <p className="mt-1.5 text-xs font-medium text-rose-700">
                    {duplicate.status === 'Archived'
                      ? `"${duplicate.name}" already exists as an archived category.`
                      : `"${duplicate.name}" is already in your categories list.`}
                  </p>
                )}
                {isReserved && (
                  <p className="mt-1.5 text-xs font-medium text-rose-700">
                    &ldquo;All&rdquo; is reserved for filtering and cannot be used as a category name.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="category-description" className="text-xs font-semibold text-ink">
                    Description <span className="font-normal text-ink-muted">(Optional)</span>
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {description.length} / 200
                  </span>
                </div>
                <textarea
                  id="category-description"
                  rows={3}
                  maxLength={200}
                  placeholder="Short note describing which products belong in this category..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-divider bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 resize-none"
                />
              </div>

              {isEditing && linkedProducts.length > 0 && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                  Renaming this category automatically updates all{' '}
                  <strong>
                    {linkedProducts.length} linked{' '}
                    {linkedProducts.length === 1 ? 'product' : 'products'}
                  </strong>{' '}
                  without altering historical sales receipts.
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Appearance & Quick Presets / Linked Products */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">
                {isEditing ? 'Appearance & Linked Products' : 'Appearance & Quick Presets'}
              </h2>
              <p className="text-xs text-ink-muted">
                Pick a badge color for quick visual recognition across the workspace
              </p>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <p className="text-xs font-semibold text-ink mb-2.5">Category Badge Color</p>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {CATEGORY_COLOR_TOKENS.map((token) => {
                    const selected = color === token.id
                    return (
                      <button
                        key={token.id}
                        type="button"
                        onClick={() => setColor(token.id)}
                        aria-pressed={selected}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition cursor-pointer ${
                          selected
                            ? 'border-primary bg-selected/40 ring-2 ring-primary/20'
                            : 'border-divider bg-surface hover:bg-app/50'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${token.swatch} text-white`}
                        >
                          {selected && <CheckIcon className="h-3.5 w-3.5" />}
                        </span>
                        <span className="text-[11px] font-medium text-ink">{token.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {!isEditing && availableSuggestions.length > 0 && (
                <div className="pt-4 border-t border-divider/60 space-y-2.5">
                  <div>
                    <p className="text-xs font-semibold text-ink">Common Retail Categories</p>
                    <p className="text-[11px] text-ink-muted">
                      Click a preset to pre-fill the name, description, and color
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availableSuggestions.map((preset) => {
                      const presetToken = resolveCategoryColor(preset.color, preset.name)
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setName(preset.name)
                            setDescription(preset.description)
                            setColor(preset.color)
                            setError(null)
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition hover:opacity-90 cursor-pointer ${presetToken.pillBg} ${presetToken.pillText} ${presetToken.border}`}
                        >
                          <TagIcon className="h-3 w-3" />
                          <span>{preset.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {isEditing && existing && (
                <div className="pt-4 border-t border-divider/60">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-divider/80 bg-app/40 p-3.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-ink">
                        {linkedProducts.length}{' '}
                        {linkedProducts.length === 1 ? 'Product Assigned' : 'Products Assigned'}
                      </p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {linkedActiveCount} active · Stock value {currency}{' '}
                        {formatMoney(linkedStockValue)}
                      </p>
                    </div>
                    <Link
                      to={`/catalogue?category=${encodeURIComponent(existing.name)}`}
                      className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app transition"
                    >
                      View Products
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Form Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-divider bg-surface px-5 py-3.5 shadow-2xs">
            <Link
              to="/catalogue/categories"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => submitCategory(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-4 text-sm font-semibold text-primary hover:bg-primary/10 transition cursor-pointer"
                >
                  <RefreshCwIcon className="h-4 w-4" />
                  <span>Save &amp; Add Another</span>
                </button>
              )}
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>{isEditing ? 'Save Changes' : 'Create Category'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Live Preview Column */}
        <div className="lg:col-span-4 lg:sticky top-4 space-y-4">
          <div className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <span className="text-xs font-bold uppercase tracking-wider text-ink">
                Live Preview
              </span>
              <span className="rounded-full bg-surface border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                {existing?.status || 'Active'}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Category Card Preview */}
              <div className="rounded-xl border border-divider bg-surface p-3.5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${activeColorToken.iconBg} ${activeColorToken.iconText} ${activeColorToken.border}`}
                  >
                    <TagIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-heading text-sm font-bold text-ink truncate">
                        {trimmedName || 'Untitled Category'}
                      </p>
                      <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {existing?.status || 'Active'}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted line-clamp-2">
                      {description.trim() || 'Short description will appear here.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-divider/60 text-[11px] text-ink-muted">
                  <span className="font-semibold text-ink tabular-nums">
                    {linkedProducts.length} {linkedProducts.length === 1 ? 'product' : 'products'}
                  </span>
                  <span>Ready for POS</span>
                </div>
              </div>

              {/* POS Filter Chip Preview */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-ink-muted">POS Filter Tab Preview</p>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-divider/70 bg-app/40 p-2.5">
                  <span className="rounded-full border border-divider bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                    All
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${activeColorToken.pillBg} ${activeColorToken.pillText} ${activeColorToken.border}`}
                  >
                    {trimmedName || 'New Category'}
                  </span>
                </div>
              </div>

              {/* Validation Checklist */}
              <div className="space-y-1.5 pt-1 border-t border-divider/60 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Valid name (1–60 chars)</span>
                  <span
                    className={`font-semibold ${
                      trimmedName.length > 0 && trimmedName.length <= 60
                        ? 'text-emerald-700'
                        : 'text-ink-muted'
                    }`}
                  >
                    {trimmedName.length > 0 && trimmedName.length <= 60 ? 'Ready' : 'Required'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Unique &amp; not reserved</span>
                  <span
                    className={`font-semibold ${
                      !duplicate && !isReserved ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {!duplicate && !isReserved ? 'OK' : 'Conflict'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">CSV import &amp; product forms</span>
                  <span className="font-semibold text-emerald-700">Synced</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default CategoryFormPage
