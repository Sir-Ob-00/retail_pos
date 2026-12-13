import { useContext, useRef, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveProductFormView } from '../components/LiveProductFormView'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CategoryType } from '../../../app/context/workspaceDataDef'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  PlusIcon,
  RefreshCwIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { validCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
import { useSettings } from '../../settings/context/useSettings'

const DEFAULT_IMAGE = '/images/products/generic-product.svg'

const IMAGE_CHOICES: { label: string; src: string }[] = [
  { label: 'Generic Product', src: DEFAULT_IMAGE },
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

function isStrictWholeNumber(raw: string): boolean {
  return /^\d+$/.test(raw.trim())
}

function isValidImageSrc(value: string): boolean {
  const trimmed = value.trim()
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  )
}

function randomDigits(length: number): string {
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => String(b % 10)).join('')
  }
  let out = ''
  for (let i = 0; i < length; i++) out += String((i * 7 + 3) % 10)
  return out
}

function generateUniqueSku(name: string, category: string, existingSkus: Set<string>): string {
  const catClean = category.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'PRD'
  const words = name
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
    .filter(Boolean)
  const namePart =
    words.length >= 2
      ? words
          .slice(0, 3)
          .map((w) => w.slice(0, 2))
          .join('')
          .slice(0, 4)
      : (words[0] || '').slice(0, 4)

  const prefix = namePart ? `${catClean}-${namePart}` : catClean
  for (let attempt = 0; attempt < 50; attempt++) {
    const suffix = randomDigits(3)
    const candidate = `${prefix}-${suffix}`
    if (!existingSkus.has(candidate)) return candidate
  }
  return `${prefix}-${randomDigits(5)}`
}

function generateUniqueEan13(existingBarcodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const body = `200${randomDigits(9)}`
    let sum = 0
    for (let i = 0; i < 12; i++) {
      const digit = Number(body[i])
      sum += i % 2 === 0 ? digit : digit * 3
    }
    const check = (10 - (sum % 10)) % 10
    const candidate = `${body}${check}`
    if (!existingBarcodes.has(candidate)) return candidate
  }
  return `200${randomDigits(10)}`
}

function resizeUploadedImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a PNG, JPG, or WebP image file.'))
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Image is larger than 8 MB. Please choose a smaller file.'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Unable to read the selected image file.'))
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) {
        reject(new Error('Unable to read the selected image file.'))
        return
      }
      const img = new Image()
      img.onerror = () => reject(new Error('The selected file could not be decoded as an image.'))
      img.onload = () => {
        const maxDim = 480
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
        const width = Math.max(1, Math.round(img.width * scale))
        const height = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(dataUrl)
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

function UploadCloudSvg({ className }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
    </svg>
  )
}

function SparklesSvg({ className }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
    </svg>
  )
}

export function ProductFormPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveProductFormView />
  }
  return <LegacyProductFormPage />
}

function LegacyProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  return <ProductFormWorkspace key={`${session?.activeBusiness.businessId}-${id || 'new'}`} />
}

function ProductFormWorkspace() {
  const { settings } = useSettings()
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { session } = useAuth()
  const {
    catalogue = [],
    catalogueCategories = [],
    productUnits = [],
    balances = [],
    addProduct,
    updateProduct,
  } = useWorkspaceData()

  const activeCategories = catalogueCategories.filter((o) => o.status === 'Active')
  const activeUnits = productUnits.filter((o) => o.status === 'Active')
  const currency = session?.activeBusiness.currency || 'GHS'
  const pricingBranches = session?.activeBusiness.branches || []
  const primaryBranchId = session?.activeBranch?.id || pricingBranches[0]?.id || ''

  const existing = id ? catalogue.find((c) => c.id === id) : undefined
  const isEditing = Boolean(existing)

  const buildDefaultBranchStock = () =>
    Object.fromEntries(
      pricingBranches.map((br) => [br.id, br.id === primaryBranchId ? '10' : '0']),
    )

  const prefillCategory = !existing
    ? new URLSearchParams(location.search).get('category') || ''
    : ''
  const matchedPrefillCategory = activeCategories.find(
    (o) => o.name.toLowerCase() === prefillCategory.toLowerCase(),
  )?.name

  const [name, setName] = useState(existing?.name || '')
  const [sku, setSku] = useState(existing?.sku || '')
  const [barcode, setBarcode] = useState(existing?.barcode || '')
  const [category, setCategory] = useState<CategoryType>(
    existing?.category || matchedPrefillCategory || activeCategories[0]?.name || '',
  )
  const [unit, setUnit] = useState(
    existing?.unit || activeUnits.find((o) => o.name === 'Each')?.name || activeUnits[0]?.name || '',
  )
  const [price, setPrice] = useState(existing ? String(existing.price) : '')
  const [costPrice, setCostPrice] = useState(
    existing?.costPrice !== undefined ? String(existing.costPrice) : '',
  )
  const [branchPriceInputs, setBranchPriceInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(existing?.branchPrices || {}).map(([branchId, value]) => [branchId, String(value)]),
    ),
  )
  const [openingStockInputs, setOpeningStockInputs] = useState<Record<string, string>>(buildDefaultBranchStock)
  const [fallbackStock, setFallbackStock] = useState('10')
  const [reorder, setReorder] = useState(
    existing ? String(existing.reorderThreshold) : String(settings.inventory.defaultLowStockThreshold),
  )
  const [trackStock, setTrackStock] = useState(existing?.trackStock ?? true)
  const [image, setImage] = useState<string>(existing?.image || DEFAULT_IMAGE)
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [showStudioGallery, setShowStudioGallery] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Product not found.</Alert>
        <Link
          to="/catalogue"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Catalogue</span>
        </Link>
      </div>
    )
  }

  const existingHasArchivedCategory = Boolean(
    existing?.category && !activeCategories.some((o) => o.name === existing.category),
  )
  const existingHasArchivedUnit = Boolean(
    existing?.unit && !activeUnits.some((o) => o.name === existing.unit),
  )

  const existingBalances = existing
    ? balances.filter((b) => b.productId === existing.id)
    : []

  const totalOpeningStock = !trackStock
    ? 0
    : isEditing
      ? existing?.stock ?? 0
      : pricingBranches.length > 0
        ? pricingBranches.reduce((sum, br) => {
            const raw = (openingStockInputs[br.id] || '').trim()
            return sum + (isStrictWholeNumber(raw) ? Number.parseInt(raw, 10) : 0)
          }, 0)
        : isStrictWholeNumber(fallbackStock)
          ? Number.parseInt(fallbackStock, 10)
          : 0

  const parsedPrice = Number(price)
  const hasValidSellingPrice = price.trim() !== '' && Number.isFinite(parsedPrice) && parsedPrice > 0
  const parsedCost = Number(costPrice)
  const hasValidCost = costPrice.trim() !== '' && Number.isFinite(parsedCost) && parsedCost >= 0
  const unitProfit = hasValidSellingPrice && hasValidCost ? parsedPrice - parsedCost : null
  const profitMarginPct =
    unitProfit !== null && parsedPrice > 0 ? (unitProfit / parsedPrice) * 100 : null
  const markupPct =
    unitProfit !== null && parsedCost > 0 ? (unitProfit / parsedCost) * 100 : null

  const activeBranchOverrides = pricingBranches
    .map((branch) => {
      const raw = (branchPriceInputs[branch.id] || '').trim()
      const amount = Number(raw)
      return raw && Number.isFinite(amount) && amount > 0
        ? { id: branch.id, name: branch.name, price: amount }
        : null
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  const handleGenerateSku = () => {
    const used = new Set(
      catalogue
        .filter((item) => item.id !== existing?.id)
        .map((item) => item.sku.trim().toUpperCase()),
    )
    setSku(generateUniqueSku(name, category, used))
    setError(null)
  }

  const handleGenerateBarcode = () => {
    const used = new Set(
      catalogue
        .filter((item) => item.id !== existing?.id)
        .map((item) => item.barcode.trim()),
    )
    setBarcode(generateUniqueEan13(used))
    setError(null)
  }

  const handleFileChange = async (file: File | null | undefined) => {
    if (!file) return
    setPhotoError(null)
    try {
      const resized = await resizeUploadedImage(file)
      setImage(resized)
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Unable to upload photo.')
    }
  }

  const handleApplyImageUrl = () => {
    const trimmed = imageUrlInput.trim()
    if (!trimmed) return
    if (!isValidImageSrc(trimmed)) {
      setPhotoError('Enter an image URL starting with https://, http://, or /.')
      return
    }
    setPhotoError(null)
    setImage(trimmed)
    setImageUrlInput('')
  }

  const submitProduct = (stayOnPage: boolean) => {
    setError(null)
    setSuccessNotice(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Enter a product name.')
      return
    }
    if (!category) {
      setError('Select a product category.')
      return
    }
    if (!unit) {
      setError('Select a selling unit.')
      return
    }

    const trimmedSku = sku.trim().toUpperCase()
    if (!trimmedSku) {
      setError('Enter a SKU or click Auto to generate one.')
      return
    }
    const duplicateSku = catalogue.find(
      (i) => i.sku.trim().toUpperCase() === trimmedSku && i.id !== existing?.id,
    )
    if (duplicateSku) {
      setError(`SKU ${trimmedSku} is already assigned to ${duplicateSku.name}.`)
      return
    }

    const trimmedBarcode = barcode.trim()
    if (!trimmedBarcode) {
      setError('Enter a barcode or click Auto to generate one.')
      return
    }
    const duplicateBarcode = catalogue.find(
      (i) => i.barcode === trimmedBarcode && i.id !== existing?.id,
    )
    if (duplicateBarcode) {
      setError(`Barcode ${trimmedBarcode} is already assigned to ${duplicateBarcode.name}.`)
      return
    }

    const priceNum = Number(price)
    if (!price.trim() || !validCash(priceNum) || priceNum <= 0) {
      setError('Enter a default selling price greater than 0 with at most two decimal places.')
      return
    }

    let costPriceNum: number | undefined
    if (costPrice.trim() !== '') {
      const parsed = Number(costPrice)
      if (!validCash(parsed)) {
        setError('Enter a valid cost price with at most two decimal places.')
        return
      }
      costPriceNum = parsed
    }

    const branchPrices = { ...existing?.branchPrices }
    for (const branch of pricingBranches) {
      const value = (branchPriceInputs[branch.id] || '').trim()
      if (!value) {
        delete branchPrices[branch.id]
        continue
      }
      const amount = Number(value)
      if (!validCash(amount) || amount <= 0) {
        setError(`Enter a valid price above 0 for ${branch.name}, or leave it blank to use the default.`)
        return
      }
      branchPrices[branch.id] = amount
    }

    let reorderNum = existing?.reorderThreshold ?? settings.inventory.defaultLowStockThreshold
    let openingStockByBranch: Record<string, number> | undefined
    let stockNum = 0

    if (trackStock) {
      if (!isStrictWholeNumber(reorder)) {
        setError('Enter a whole number for the low-stock reorder alert.')
        return
      }
      reorderNum = Number.parseInt(reorder, 10)

      if (!isEditing) {
        if (pricingBranches.length > 0) {
          openingStockByBranch = {}
          for (const branch of pricingBranches) {
            const raw = (openingStockInputs[branch.id] || '').trim()
            if (raw === '') {
              openingStockByBranch[branch.id] = 0
              continue
            }
            if (!isStrictWholeNumber(raw)) {
              setError(`Enter a whole opening stock quantity for ${branch.name}.`)
              return
            }
            const qty = Number.parseInt(raw, 10)
            openingStockByBranch[branch.id] = qty
            stockNum += qty
          }
        } else {
          const raw = fallbackStock.trim()
          if (raw !== '' && !isStrictWholeNumber(raw)) {
            setError('Enter a whole number for opening stock.')
            return
          }
          stockNum = raw === '' ? 0 : Number.parseInt(raw, 10)
        }
      }
    }

    try {
      if (existing) {
        updateProduct(existing.id, {
          name: trimmedName,
          sku: trimmedSku,
          barcode: trimmedBarcode,
          category,
          unit,
          price: priceNum,
          costPrice: costPriceNum,
          branchPrices,
          reorderThreshold: reorderNum,
          trackStock,
          image,
        })
        navigate('/catalogue', { state: { notice: `Updated ${trimmedName}.` } })
      } else {
        const created = addProduct({
          name: trimmedName,
          sku: trimmedSku,
          barcode: trimmedBarcode,
          category,
          unit,
          price: priceNum,
          costPrice: costPriceNum,
          branchPrices,
          stock: stockNum,
          openingStockByBranch,
          reorderThreshold: reorderNum,
          trackStock,
          image,
        })

        if (stayOnPage) {
          setSuccessNotice(`Added "${created.name}" (${created.sku}) to catalogue. Ready for the next item.`)
          setName('')
          setSku('')
          setBarcode('')
          setPrice('')
          setCostPrice('')
          setBranchPriceInputs({})
          setOpeningStockInputs(buildDefaultBranchStock())
          setFallbackStock('10')
          setImage(DEFAULT_IMAGE)
          setImageUrlInput('')
          setPhotoError(null)
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }
          nameInputRef.current?.focus()
        } else {
          navigate('/catalogue', { state: { notice: `Added ${created.name} to catalogue.` } })
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save product.')
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitProduct(false)
  }

  const parsedReorder = isStrictWholeNumber(reorder) ? Number.parseInt(reorder, 10) : 0
  const previewStockBadge = !trackStock
    ? { label: 'Service', tone: 'bg-sky-700/90 text-white' }
    : totalOpeningStock <= 0
      ? { label: 'Out of stock', tone: 'bg-rose-700/90 text-white' }
      : totalOpeningStock <= parsedReorder
        ? { label: `Low · ${totalOpeningStock} left`, tone: 'bg-amber-600/95 text-white' }
        : { label: `${totalOpeningStock} left`, tone: 'bg-black/70 text-white' }

  const isCustomPhoto = !IMAGE_CHOICES.some((choice) => choice.src === image)

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
                {isEditing ? `Edit ${existing?.name}` : 'Add Product'}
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
              Set product details, pricing, shop stock, and photo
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
          {/* Section 1: Basic Details */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div>
                <h2 className="text-sm font-bold text-ink">Basic Details</h2>
                <p className="text-xs text-ink-muted">Name, category, selling unit, and scan codes</p>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  to="/catalogue/categories"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Manage categories
                </Link>
                <span className="text-divider">|</span>
                <Link
                  to="/catalogue/options"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Selling units
                </Link>
              </div>
            </div>

            <div className="p-5 space-y-4">

            <div>
              <label htmlFor="product-name" className="block text-xs font-semibold text-ink mb-1.5">
                Product Name
              </label>
              <input
                ref={nameInputRef}
                id="product-name"
                type="text"
                required
                placeholder="e.g. Organic Peanut Butter 500g"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="product-category" className="block text-xs font-semibold text-ink mb-1.5">
                  Category
                </label>
                <select
                  id="product-category"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryType)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                >
                  <option value="" disabled>
                    Select category
                  </option>
                  {existingHasArchivedCategory && existing && (
                    <option value={existing.category}>{existing.category} (Archived)</option>
                  )}
                  {activeCategories.map((option) => (
                    <option key={option.id} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="product-unit" className="block text-xs font-semibold text-ink mb-1.5">
                  Selling Unit
                </label>
                <select
                  id="product-unit"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                >
                  <option value="" disabled>
                    Select selling unit
                  </option>
                  {existingHasArchivedUnit && existing?.unit && (
                    <option value={existing.unit}>{existing.unit} (Archived)</option>
                  )}
                  {activeUnits.map((option) => (
                    <option key={option.id} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Quantities are sold and counted in whole selling units.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="product-sku" className="text-xs font-semibold text-ink">
                    SKU
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateSku}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                  >
                    <SparklesSvg className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                </div>
                <input
                  id="product-sku"
                  type="text"
                  required
                  placeholder="e.g. GRO-PB5-104"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs uppercase text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="product-barcode" className="text-xs font-semibold text-ink">
                    Barcode
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateBarcode}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                  >
                    <SparklesSvg className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                </div>
                <input
                  id="product-barcode"
                  type="text"
                  required
                  placeholder="Scan or click Auto for EAN-13"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </div>
            </div>
          </section>

          {/* Section 2: Pricing & Margin */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Pricing &amp; Margin</h2>
              <p className="text-xs text-ink-muted">
                Default checkout price, optional cost price, and per-shop overrides
              </p>
            </div>

            <div className="p-5 space-y-4">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="product-price" className="block text-xs font-semibold text-ink mb-1.5">
                  Default Selling Price ({currency})
                </label>
                <input
                  id="product-price"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div>
                <label htmlFor="product-cost" className="block text-xs font-semibold text-ink mb-1.5">
                  Cost Price ({currency}) <span className="font-normal text-ink-muted">(Optional)</span>
                </label>
                <input
                  id="product-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </div>

            {/* Live Profit & Margin Strip */}
            {unitProfit !== null && profitMarginPct !== null && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                  unitProfit < 0
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : profitMarginPct < 15
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Unit Profit:{' '}
                    <strong className="tabular-nums">
                      {unitProfit < 0 ? '-' : '+'}
                      {currency} {formatMoney(Math.abs(unitProfit))}
                    </strong>
                  </span>
                  <span>
                    Margin:{' '}
                    <strong className="tabular-nums">{profitMarginPct.toFixed(1)}%</strong>
                  </span>
                  {markupPct !== null && (
                    <span>
                      Markup:{' '}
                      <strong className="tabular-nums">{markupPct.toFixed(1)}%</strong>
                    </span>
                  )}
                </div>
                <span className="font-semibold">
                  {unitProfit < 0
                    ? 'Selling below cost'
                    : profitMarginPct < 15
                      ? 'Low margin'
                      : 'Healthy margin'}
                </span>
              </div>
            )}

            {/* Branch Prices */}
            {pricingBranches.length > 0 && (
              <div className="pt-3.5 border-t border-divider/60 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-ink">Branch Prices (Optional)</p>
                  <p className="text-xs text-ink-muted">
                    Each override applies only to its named branch. Leave blank to use the default selling price. Saved receipt prices do not change.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pricingBranches.map((branch) => {
                    const rawVal = branchPriceInputs[branch.id] ?? ''
                    const overrideNum = Number(rawVal)
                    const diff =
                      rawVal.trim() !== '' && hasValidSellingPrice && Number.isFinite(overrideNum) && overrideNum > 0
                        ? overrideNum - parsedPrice
                        : null
                    return (
                      <div key={branch.id}>
                        <label
                          htmlFor={`branch-price-${branch.id}`}
                          className="flex items-center justify-between gap-2 text-xs font-semibold text-ink mb-1.5"
                        >
                          <span>
                            {branch.name} ({currency})
                          </span>
                          {diff !== null && diff !== 0 && (
                            <span
                              className={`text-[11px] font-medium tabular-nums ${
                                diff > 0 ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {diff > 0 ? '+' : '-'}
                              {formatMoney(Math.abs(diff))} vs default
                            </span>
                          )}
                        </label>
                        <input
                          id={`branch-price-${branch.id}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="Use default price"
                          value={rawVal}
                          onChange={(e) =>
                            setBranchPriceInputs((previous) => ({
                              ...previous,
                              [branch.id]: e.target.value,
                            }))
                          }
                          className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            </div>
          </section>

          {/* Section 3: Inventory & Stock */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Inventory &amp; Stock</h2>
              <p className="text-xs text-ink-muted">
                Choose whether this product tracks stock quantities across your shops
              </p>
            </div>

            <div className="p-5 space-y-4">

            <label
              htmlFor="product-track-stock"
              className="flex items-start gap-3 rounded-lg border border-divider/80 bg-app/50 p-3 cursor-pointer hover:border-primary/40 transition"
            >
              <input
                id="product-track-stock"
                type="checkbox"
                checked={trackStock}
                onChange={(e) => setTrackStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-divider text-primary focus:ring-primary"
              />
              <div>
                <span className="block text-xs font-semibold text-ink">
                  Track inventory movements for this product
                </span>
                <span className="block text-[11px] text-ink-muted">
                  Uncheck for services, labour, warranties, or delivery fees that do not hold stock.
                </span>
              </div>
            </label>

            {!trackStock ? (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                Marked as a <strong>Service / non-stocked item</strong>. Cashiers can always sell it without stock limits, and no opening stock movement will be posted.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="max-w-xs">
                  <label htmlFor="product-reorder" className="block text-xs font-semibold text-ink mb-1.5">
                    Low-Stock Reorder Alert
                  </label>
                  <input
                    id="product-reorder"
                    type="number"
                    min="0"
                    step="1"
                    value={reorder}
                    onChange={(e) => setReorder(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Flag this item as low stock when a shop drops to or below this quantity.
                  </p>
                </div>

                {isEditing ? (
                  <div className="rounded-lg border border-divider/80 bg-app/40 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-ink">Current Stock by Shop</p>
                        <p className="text-[11px] text-ink-muted">
                          Stock quantities update through deliveries and adjustments so every change stays audited.
                        </p>
                      </div>
                      <span className="rounded-md bg-surface border border-divider px-2.5 py-1 text-xs font-bold text-ink tabular-nums">
                        Total: {existing?.stock ?? 0} {unit || 'Each'}
                      </span>
                    </div>

                    {existingBalances.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {existingBalances.map((bal) => (
                          <div
                            key={bal.id}
                            className="flex items-center justify-between rounded-lg border border-divider bg-surface px-3 py-2 text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium text-ink truncate">
                              <StoreIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                              <span className="truncate">{bal.branchName}</span>
                            </span>
                            <span
                              className={`font-bold tabular-nums shrink-0 ${
                                bal.onHand <= 0
                                  ? 'text-rose-700'
                                  : bal.onHand <= parsedReorder
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {bal.onHand} {unit || 'Each'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        to="/inventory/receive"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                        <span>Receive Stock</span>
                      </Link>
                      <Link
                        to="/inventory/adjust"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
                      >
                        <span>Adjust Stock</span>
                      </Link>
                    </div>
                  </div>
                ) : pricingBranches.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-ink">Opening Stock by Shop</p>
                        <p className="text-[11px] text-ink-muted">
                          Enter initial units on hand for each shop (posts an Opening Stock ledger entry).
                        </p>
                      </div>
                      <span className="rounded-md bg-app border border-divider px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
                        Total: {totalOpeningStock} {unit || 'Each'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {pricingBranches.map((branch) => {
                        const isActiveShop = branch.id === primaryBranchId
                        return (
                          <div key={branch.id}>
                            <label
                              htmlFor={`opening-stock-${branch.id}`}
                              className="flex items-center justify-between gap-2 text-xs font-semibold text-ink mb-1.5"
                            >
                              <span className="truncate">{branch.name}</span>
                              {isActiveShop && (
                                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary shrink-0">
                                  Active shop
                                </span>
                              )}
                            </label>
                            <input
                              id={`opening-stock-${branch.id}`}
                              type="number"
                              min="0"
                              step="1"
                              placeholder="0"
                              value={openingStockInputs[branch.id] ?? '0'}
                              onChange={(e) =>
                                setOpeningStockInputs((prev) => ({
                                  ...prev,
                                  [branch.id]: e.target.value,
                                }))
                              }
                              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-xs">
                    <label htmlFor="product-opening-stock" className="block text-xs font-semibold text-ink mb-1.5">
                      Opening Stock
                    </label>
                    <input
                      id="product-opening-stock"
                      type="number"
                      min="0"
                      step="1"
                      value={fallbackStock}
                      onChange={(e) => setFallbackStock(e.target.value)}
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                  </div>
                )}
              </div>
            )}
            </div>
          </section>

          {/* Section 4: Product Photo */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div>
                <h2 className="text-sm font-bold text-ink">Product Photo</h2>
                <p className="text-xs text-ink-muted">
                  Upload a product image, paste a URL, or choose from studio presets
                </p>
              </div>
              {image !== DEFAULT_IMAGE && (
                <button
                  type="button"
                  onClick={() => {
                    setImage(DEFAULT_IMAGE)
                    setPhotoError(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-divider bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  <XIcon className="h-3 w-3" />
                  <span>Reset Photo</span>
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">

            {photoError && (
              <Alert variant="danger" onDismiss={() => setPhotoError(null)} className="py-2 text-xs">
                {photoError}
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Local Upload */}
              <div>
                <input
                  ref={fileInputRef}
                  id="product-photo-upload"
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleFileChange(e.target.files?.[0])
                    e.target.value = ''
                  }}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    void handleFileChange(e.dataTransfer.files?.[0])
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-dashed border-divider bg-app/40 px-3.5 py-3 text-left hover:border-primary/60 hover:bg-primary/5 transition cursor-pointer"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <UploadCloudSvg className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      {isCustomPhoto ? 'Replace uploaded photo' : 'Upload photo from device'}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate">
                      Click or drop PNG, JPG, WebP (auto-resized)
                    </p>
                  </div>
                </button>
              </div>

              {/* Paste Image URL */}
              <div>
                <label htmlFor="product-image-url" className="block text-xs font-semibold text-ink mb-1.5">
                  Or paste image URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="product-image-url"
                    type="url"
                    placeholder="https://example.com/product.jpg"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleApplyImageUrl()
                      }
                    }}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                  <button
                    type="button"
                    onClick={handleApplyImageUrl}
                    disabled={!imageUrlInput.trim()}
                    className="h-10 shrink-0 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            {/* Collapsible Studio Presets */}
            <div className="rounded-lg border border-divider/70 bg-app/30">
              <button
                type="button"
                onClick={() => setShowStudioGallery((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-app/60 rounded-lg transition cursor-pointer"
              >
                <span>Preset Studio Photos ({IMAGE_CHOICES.length})</span>
                <ChevronDownIcon
                  className={`h-4 w-4 text-ink-muted transition-transform ${
                    showStudioGallery ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showStudioGallery && (
                <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-7 gap-2 px-3.5 pb-3.5 pt-1">
                  {IMAGE_CHOICES.map((img) => (
                    <button
                      key={img.src}
                      type="button"
                      onClick={() => {
                        setImage(img.src)
                        setPhotoError(null)
                      }}
                      title={img.label}
                      className={`group overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                        image === img.src
                          ? 'border-primary ring-2 ring-primary/25'
                          : 'border-divider/60 hover:border-primary/40'
                      }`}
                    >
                      <img src={img.src} alt={img.label} className="h-12 w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            </div>
          </section>

          {/* Form Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-divider bg-surface px-5 py-3.5 shadow-2xs">
            <Link
              to="/catalogue"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => submitProduct(true)}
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
                <span>{isEditing ? 'Save Changes' : 'Create Product'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Live POS Preview Column */}
        <div className="lg:col-span-4 lg:sticky top-4 space-y-4">
          <div className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <span className="text-xs font-bold uppercase tracking-wider text-ink">
                POS Card Preview
              </span>
              <span className="rounded-full bg-surface border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted truncate max-w-[165px]">
                {category || 'Category'} / {unit || 'Each'}
              </span>
            </div>

            <div className="p-5 space-y-3.5">

            <div className="overflow-hidden rounded-xl border border-divider bg-surface">
              <div className="relative h-44 w-full bg-app">
                <img
                  src={image}
                  alt={name || 'Product'}
                  onError={() => setImage(DEFAULT_IMAGE)}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute bottom-2.5 left-2.5 rounded-md px-2 py-0.5 text-[11px] font-bold ${previewStockBadge.tone}`}
                >
                  {previewStockBadge.label}
                </span>
              </div>
              <div className="p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                  <span className="truncate">{sku.trim().toUpperCase() || 'SKU-PREVIEW'}</span>
                  {barcode.trim() && <span className="truncate shrink-0">{barcode.trim()}</span>}
                </div>
                <div className="font-semibold text-ink text-sm truncate">
                  {name.trim() || 'Untitled Product'}
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-heading text-lg font-extrabold text-primary tabular-nums">
                    {currency} {formatMoney(Number.parseFloat(price) || 0)}
                    {unit && unit !== 'Each' ? ` / ${unit}` : ''}
                  </div>
                  {profitMarginPct !== null && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        (unitProfit ?? 0) < 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {profitMarginPct.toFixed(0)}% margin
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Live Pricing & Stock Summary */}
            <div className="space-y-2 pt-1 text-xs">
              {activeBranchOverrides.length > 0 && (
                <div className="rounded-lg border border-divider/70 bg-app/40 p-2.5 space-y-1.5">
                  <p className="text-[11px] font-semibold text-ink-muted">
                    Shop Price Overrides ({activeBranchOverrides.length})
                  </p>
                  {activeBranchOverrides.map((ov) => (
                    <div key={ov.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-ink truncate">{ov.name}</span>
                      <span className="font-bold text-primary tabular-nums shrink-0">
                        {currency} {formatMoney(ov.price)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-ink-muted px-0.5">
                <span>Inventory tracking</span>
                <span className="font-semibold text-ink">
                  {trackStock ? `Tracked · alert ≤ ${parsedReorder}` : 'Service (untracked)'}
                </span>
              </div>
              {hasValidCost && (
                <div className="flex items-center justify-between text-[11px] text-ink-muted px-0.5">
                  <span>Unit cost</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {currency} {formatMoney(parsedCost)}
                  </span>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default ProductFormPage
