import { completeSaleWithReceipt } from '../lib/completeSale'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { STAFF_AVATARS } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
  ShoppingCartIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { useSettings } from '../../settings'
import { ThermalReceiptView } from '../components/ThermalReceiptView'
import { SyncScenarioPanel } from '../../demo/sync/SyncScenarioPanel'
import { useSyncDemo } from '../../demo/sync/useSyncDemo'
import { CashierShiftPanel } from '../components/CashierShiftPanel'
import { roundCash } from '../context/shiftLedger'
import { businessDate } from '../../demo/lib/reporting'
import { useCheckoutBasket } from '../../demo/context/useCheckoutBasket'
import { useDemo } from '../../demo/context/useDemo'
import { approvedRequest, discountNeedsApproval } from '../../demo/lib/approvals'
import { ApprovalPrompt } from '../../demo/components/ApprovalPrompt'
import type { ApprovalPayload, CheckoutBasket } from '../../demo/types'
import type { PosProduct } from '../context/salesContextDef'
import { useSales } from '../context/useSales'
import { formatMoney } from '../data/mockSales'
import { createNextReceiptMeta } from '../data/posCatalog'
import { printSaleReceipt } from '../lib/printReceipt'
import type { PaymentTender, SaleRecord } from '../types'

type ProductCategory = 'All' | PosProduct['category']
type DiscountMode = 'amount' | 'percent'
type CatalogViewMode = 'grid' | 'list'

interface HeldSale {
  id: string
  heldAt: string
  customerName: string
  customerPhone: string
  discountInput: string
  items: CheckoutBasket['items']
}

const HELD_SALES_PREFIX = 'retail_pos.held_sales.v1'

function loadHeldSales(storageKey: string): HeldSale[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as HeldSale[]) : []
  } catch {
    return []
  }
}

function saveHeldSales(storageKey: string, items: HeldSale[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(items))
  } catch {
    // ignore storage quota errors
  }
}

function createHeldSaleRecord(
  items: CheckoutBasket['items'],
  customerName: string,
  customerPhone: string,
  discountInput: string,
): HeldSale {
  return {
    id: `HOLD-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
    heldAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    customerName: customerName.trim(),
    customerPhone: customerPhone.trim(),
    discountInput,
    items,
  }
}

function buildSmartCashPresets(totalDue: number): { label: string; value: string; amount: number }[] {
  if (totalDue <= 0) return []
  const exactVal = roundCash(totalDue)
  const presets: { label: string; value: string; amount: number }[] = [
    { label: 'Exact', value: exactVal.toFixed(2), amount: exactVal },
  ]

  const steps =
    totalDue < 20
      ? [10, 20, 50]
      : totalDue < 100
        ? [50, 100, 200]
        : totalDue < 500
          ? [100, 200, 500]
          : totalDue < 2000
            ? [200, 500, 1000]
            : [500, 1000, 2000]

  const seen = new Set<number>([exactVal])
  for (const step of steps) {
    const rounded = Math.ceil(totalDue / step) * step
    const candidate = rounded <= exactVal ? rounded + step : rounded
    if (!seen.has(candidate)) {
      seen.add(candidate)
      presets.push({ label: formatMoney(candidate), value: String(candidate), amount: candidate })
    }
    if (presets.length >= 4) break
  }
  return presets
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

function PauseSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
    </svg>
  )
}

export function PosPage() {
  const { session, user } = useAuth()
  return (
    <PosWorkspace
      key={`${session?.activeBusiness.businessId}-${session?.activeBranch?.id}-${user?.id}`}
    />
  )
}

function PosWorkspace() {
  const { session, user } = useAuth()
  const [searchParams] = useSearchParams()
  const { settings } = useSettings()
  const { products, addSale, reprintSale, activeShift } = useSales()
  const { subscription, isCheckoutBlocked, customers, upsertCustomerFromSale } = useWorkspaceData()
  const prefillCustomerId = searchParams.get('customer')
  const prefillCustomer = prefillCustomerId
    ? customers.find((c) => c.id === prefillCustomerId)
    : undefined
  const [checkoutError, setCheckoutError] = useState('')

  const activeBusiness = session?.activeBusiness
  const activeBranch = session?.activeBranch || activeBusiness?.branches[0]
  const currency = activeShift?.currency || activeBusiness?.currency || 'GHS'
  const sync = useSyncDemo()
  const taxRate =
    (sync.offline ? sync.till?.taxConfig?.taxRatePercent : settings.receipt.taxRatePercent) ?? 15
  const taxIncluded =
    (sync.offline
      ? sync.till?.taxConfig?.taxIncludedInPrice
      : settings.receipt.taxIncludedInPrice) ?? true

  const heldStorageKey = `${HELD_SALES_PREFIX}:${activeBusiness?.businessId || 'biz'}:${activeBranch?.id || 'br'}:${user?.id || 'usr'}`

  // Catalog filters & view
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [categorySelection, setSelectedCategory] = useState<ProductCategory>('All')
  const selectedCategory =
    categorySelection === 'All' || products.some((p) => p.category === categorySelection)
      ? categorySelection
      : 'All'
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<CatalogViewMode>('grid')
  const [scanFeedback, setScanFeedback] = useState<{
    tone: 'info' | 'warning'
    text: string
  } | null>(null)

  // Active Cart & Checkout State
  const { cart, setCart, discountInput, setDiscountInput, voidBasket } = useCheckoutBasket()
  const { state } = useDemo()
  const [discountMode, setDiscountMode] = useState<DiscountMode>('amount')
  const [discountPctInput, setDiscountPctInput] = useState('')
  const [showVoidApproval, setShowVoidApproval] = useState(false)
  const [tender, setTender] = useState<PaymentTender>('Cash')
  const [tenderedInput, setTenderedInput] = useState('')
  const [customerName, setCustomerName] = useState(() => prefillCustomer?.name || '')
  const [customerPhone, setCustomerPhone] = useState(() => prefillCustomer?.phone || '')
  const [showCustomerFields, setShowCustomerFields] = useState(() => Boolean(prefillCustomer))
  const [showSaleApprovalAlert, setShowSaleApprovalAlert] = useState(false)
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false)
  const [showSyncControls, setShowSyncControls] = useState(false)

  // Held / Parked Sales
  const [heldSales, setHeldSales] = useState<HeldSale[]>(() => loadHeldSales(heldStorageKey))
  const [showHeldTray, setShowHeldTray] = useState(false)

  // Post-sale receipt modal
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null)
  const [printFeedback, setPrintFeedback] = useState('')
  const [reprintNotice, setReprintNotice] = useState(false)

  // Map live stock/product records so cart validation never drifts
  const liveProductById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  )

  const getAvailableStock = (product: PosProduct) => {
    const live = liveProductById.get(product.id) ?? product
    if (live.trackStock === false) return Number.POSITIVE_INFINITY
    return live.stock
  }

  // Keyboard shortcuts: '/' or F2 focuses search; Escape closes modals/drawers
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showSaleApprovalAlert) {
          setShowSaleApprovalAlert(false)
          return
        }
        if (completedSale) {
          setCompletedSale(null)
          return
        }
        if (isMobileCartOpen) {
          setIsMobileCartOpen(false)
          return
        }
        if (showHeldTray) {
          setShowHeldTray(false)
          return
        }
        return
      }

      const target = event.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if ((event.key === '/' && !isTyping) || event.key === 'F2') {
        event.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showSaleApprovalAlert, completedSale, isMobileCartOpen, showHeldTray])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      )
    })
  }, [products, selectedCategory, searchQuery])

  const getCartQty = (productId: string) =>
    cart.find((item) => item.product.id === productId)?.quantity || 0

  const syncPercentDiscountForItems = (nextItems: CheckoutBasket['items']) => {
    if (discountMode !== 'percent') return
    const pct = Math.min(100, Math.max(0, Number.parseFloat(discountPctInput) || 0))
    if (pct <= 0) {
      setDiscountInput('')
      return
    }
    const nextSubtotal = roundCash(
      nextItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    )
    const computed = roundCash(nextSubtotal * (pct / 100))
    setDiscountInput(computed > 0 ? computed.toFixed(2) : '')
  }

  const addToCart = (product: PosProduct, scanned = false) => {
    const maxStock = getAvailableStock(product)
    if (maxStock <= 0) {
      setScanFeedback({ tone: 'warning', text: `Out of stock: ${product.name}` })
      return
    }

    const existing = cart.find((item) => item.product.id === product.id)
    if (existing) {
      if (scanned && !settings.inventory.barcodeAutoAddQuantity) {
        setScanFeedback({
          tone: 'info',
          text: `${product.name} is already in the cart (auto-increment disabled in settings).`,
        })
        return
      }
      if (existing.quantity >= maxStock) {
        setScanFeedback({
          tone: 'warning',
          text: `Max available stock (${maxStock}) reached for ${product.name}.`,
        })
        return
      }
    }

    const nextItems = existing
      ? cart.map((item) =>
          item.product.id === product.id
            ? { ...item, product, quantity: item.quantity + 1 }
            : item,
        )
      : [...cart, { product, quantity: 1 }]

    setCart(nextItems)
    syncPercentDiscountForItems(nextItems)
    if (scanned) {
      setScanFeedback({ tone: 'info', text: `Added ${product.name} to cart.` })
    } else {
      setScanFeedback(null)
    }
  }

  const updateCartQty = (productId: string, delta: number) => {
    try {
      const target = cart.find((item) => item.product.id === productId)
      if (!target) return
      const maxStock = getAvailableStock(target.product)
      if (delta > 0 && target.quantity >= maxStock) {
        setScanFeedback({
          tone: 'warning',
          text: `Max available stock (${maxStock}) reached for ${target.product.name}.`,
        })
        return
      }
      const nextItems = cart
        .map((item) => {
          if (item.product.id !== productId) return item
          const next = Math.min(maxStock, item.quantity + delta)
          return { ...item, quantity: next }
        })
        .filter((item) => item.quantity > 0)
      setCart(nextItems)
      syncPercentDiscountForItems(nextItems)
      setScanFeedback(null)
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not update basket.')
      setShowVoidApproval(true)
    }
  }

  const removeFromCart = (productId: string) => {
    try {
      const nextItems = cart.filter((item) => item.product.id !== productId)
      setCart(nextItems)
      syncPercentDiscountForItems(nextItems)
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not remove product.')
      setShowVoidApproval(true)
    }
  }

  const clearCart = () => {
    try {
      voidBasket()
      setTenderedInput('')
      setDiscountMode('amount')
      setDiscountPctInput('')
      setCustomerName('')
      setCustomerPhone('')
      setShowCustomerFields(false)
      setShowVoidApproval(false)
      setCheckoutError('')
      setScanFeedback(null)
    } catch (err) {
      setShowVoidApproval(true)
      setCheckoutError(err instanceof Error ? err.message : 'Could not clear basket.')
    }
  }

  const handleHoldSale = () => {
    if (cart.length === 0) return
    const parked = createHeldSaleRecord(cart, customerName, customerPhone, discountInput)
    try {
      voidBasket()
      const nextHeld = [parked, ...heldSales]
      setHeldSales(nextHeld)
      saveHeldSales(heldStorageKey, nextHeld)
      setTenderedInput('')
      setDiscountMode('amount')
      setDiscountPctInput('')
      setCustomerName('')
      setCustomerPhone('')
      setShowCustomerFields(false)
      setCheckoutError('')
      setScanFeedback({
        tone: 'info',
        text: `Sale parked (${parked.items.reduce((s, i) => s + i.quantity, 0)} items). Resume anytime from Held.`,
      })
    } catch (err) {
      setShowVoidApproval(true)
      setCheckoutError(
        err instanceof Error ? err.message : 'Manager approval required before parking this basket.',
      )
    }
  }

  const handleResumeHeld = (held: HeldSale) => {
    try {
      // If there's an active cart, park it first so nothing is lost
      let nextHeld = heldSales.filter((h) => h.id !== held.id)
      if (cart.length > 0) {
        const swapped = createHeldSaleRecord(cart, customerName, customerPhone, discountInput)
        nextHeld = [swapped, ...nextHeld]
      }
      // Re-clamp resumed quantities against current live stock
      const restoredItems = held.items
        .map((item) => {
          const live = liveProductById.get(item.product.id) ?? item.product
          const maxStock = live.trackStock === false ? Number.POSITIVE_INFINITY : live.stock
          const qty = Math.min(item.quantity, maxStock)
          return { product: live, quantity: qty }
        })
        .filter((item) => item.quantity > 0)

      setCart(restoredItems)
      setDiscountMode('amount')
      setDiscountPctInput('')
      setDiscountInput(held.discountInput)
      setCustomerName(held.customerName)
      setCustomerPhone(held.customerPhone)
      setShowCustomerFields(Boolean(held.customerName || held.customerPhone))
      setTenderedInput('')
      setHeldSales(nextHeld)
      saveHeldSales(heldStorageKey, nextHeld)
      setShowHeldTray(false)
      setCheckoutError('')
      setScanFeedback({
        tone: 'info',
        text: `Resumed held sale${held.customerName ? ` for ${held.customerName}` : ''}.`,
      })
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not resume held sale.')
    }
  }

  const handleDiscardHeld = (id: string) => {
    const nextHeld = heldSales.filter((h) => h.id !== id)
    setHeldSales(nextHeld)
    saveHeldSales(heldStorageKey, nextHeld)
  }

  // Pressing Enter in search bar acts like a barcode scanner
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const raw = searchQuery.trim()
    const q = raw.toLowerCase()
    if (!q) return

    const exact = products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q,
    )
    const match = exact || (filteredProducts.length === 1 ? filteredProducts[0] : null)
    if (!match) {
      setScanFeedback({ tone: 'warning', text: `No product found matching "${raw}".` })
      return
    }
    if (getAvailableStock(match) <= 0) {
      setScanFeedback({ tone: 'warning', text: `Out of stock: ${match.name}` })
      return
    }
    addToCart(match, true)
    setSearchQuery('')
  }

  // Live financial calculations
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = roundCash(
    cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
  )
  const rawDiscount = roundCash(Math.max(0, Number.parseFloat(discountInput) || 0))
  const discountAmount = Math.min(subtotal, rawDiscount)
  const discountedAmount = Math.max(0, subtotal - discountAmount)

  const actor =
    activeBusiness && user
      ? {
          id: user.id,
          name: user.fullName,
          role: activeBusiness.role,
          businessId: activeBusiness.businessId,
          branchIds: activeBusiness.branches.map((b) => b.id),
          checkoutPolicy: settings.posCheckout,
        }
      : undefined
  const approvalLines = cart.map((item) => ({
    productId: item.product.id,
    name: item.product.name,
    quantity: item.quantity,
    unitPrice: item.product.price,
  }))
  const discountPayload: ApprovalPayload = {
    kind: 'discount',
    lines: approvalLines,
    discountAmount,
  }
  const voidPayload: ApprovalPayload = {
    kind: 'basket_void',
    lines: approvalLines,
    discountAmount,
  }
  const needsDiscountApproval = Boolean(
    actor && discountNeedsApproval(actor, subtotal, discountAmount),
  )
  const hasDiscountApproval = Boolean(
    actor && approvedRequest(state, discountPayload, actor, activeBranch?.id || ''),
  )

  const taxAmount = roundCash(
    taxIncluded
      ? discountedAmount - discountedAmount / (1 + taxRate / 100)
      : discountedAmount * (taxRate / 100),
  )

  const totalDue = roundCash(taxIncluded ? discountedAmount : discountedAmount + taxAmount)

  const parsedTendered =
    tender === 'Cash' ? Number.parseFloat(tenderedInput) || 0 : totalDue
  const changeDue =
    tender === 'Cash' ? roundCash(Math.max(0, parsedTendered - totalDue)) : 0
  const isCashShort = tender === 'Cash' && totalDue > 0 && parsedTendered < totalDue
  const currencyChanged =
    !sync.offline && Boolean(activeShift && activeShift.currency !== activeBusiness?.currency)

  const canComplete =
    !currencyChanged &&
    !isCheckoutBlocked &&
    sync.canCheckout &&
    (!sync.offline || tender === 'Cash') &&
    Boolean(activeShift) &&
    cart.length > 0 &&
    totalDue > 0 &&
    !isCashShort &&
    Number.isFinite(parsedTendered) &&
    (!needsDiscountApproval || hasDiscountApproval)

  // Clear single-line checkout blocker hint
  const checkoutBlockerHint = (() => {
    if (cart.length === 0) return null
    if (isCheckoutBlocked) return 'Checkout suspended — update billing in Subscriptions.'
    if (!sync.canCheckout) return 'New checkout is blocked — renew till permit or reconnect.'
    if (currencyChanged) return 'Close the current shift before selling in the new currency.'
    if (!activeShift) return 'Open your cashier shift above to complete this sale.'
    if (sync.offline && tender !== 'Cash') return 'Select Cash to complete checkout while offline.'
    if (needsDiscountApproval && !hasDiscountApproval) {
      return 'Discount requires manager approval above before completing.'
    }
    if (isCashShort) {
      return `Enter at least ${currency} ${formatMoney(totalDue)} in Cash Received.`
    }
    return null
  })()

  // Smart scaling cash preset buttons (Exact decimals + scaled denominations)
  const cashPresets = buildSmartCashPresets(totalDue)

  const handleDiscountPctChange = (pctRaw: string) => {
    setDiscountPctInput(pctRaw)
    const parsed = Number.parseFloat(pctRaw)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDiscountInput('')
      return
    }
    const clampedPct = Math.min(100, parsed)
    const computed = roundCash(subtotal * (clampedPct / 100))
    setDiscountInput(computed > 0 ? computed.toFixed(2) : '')
  }

  const handleToggleDiscountMode = (nextMode: DiscountMode) => {
    if (nextMode === discountMode) return
    setDiscountMode(nextMode)
    if (nextMode === 'percent') {
      if (subtotal > 0 && discountAmount > 0) {
        const pct = roundCash((discountAmount / subtotal) * 100)
        setDiscountPctInput(String(pct))
      } else {
        setDiscountPctInput('')
      }
    }
  }

  const handleCompleteSale = () => {
    if (!canComplete || !activeShift || completedSale) return
    setCheckoutError('')

    const branchCode = activeBranch?.code || 'OSU-01'
    const prefix = branchCode.split('-')[0] || 'OSU'
    const meta = createNextReceiptMeta(prefix)
    const activeTz = sync.offline
      ? activeShift?.timezone || activeBusiness?.timezone
      : activeBusiness?.timezone

    const newSale: SaleRecord = {
      currency,
      timezone: activeTz,
      postedAt: new Date().toISOString(),
      businessId: activeBusiness?.businessId,
      id: meta.receiptId,
      saleUuid: meta.saleUuid,
      branchId: activeBranch?.id || 'br_osu',
      branchName: activeBranch?.name || 'Osu Flagship',
      branchCode,
      tillName: `${activeBranch?.name || 'Main'} POS Counter`,
      tillCode: activeShift.tillCode,
      shiftId: activeShift.id,
      cashierName: user?.fullName || 'Store Owner',
      cashierAvatar: STAFF_AVATARS.kofi,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      date: businessDate(new Date(), activeTz),
      dateLabel: 'Today',
      time: new Date().toLocaleTimeString('en-GB', {
        timeZone: activeTz,
        hour: '2-digit',
        minute: '2-digit',
      }),
      dateGroup: 'today',
      tender,
      amountTendered: tender === 'Cash' ? parsedTendered : totalDue,
      changeGiven: changeDue,
      subtotal,
      discountAmount,
      taxAmount,
      taxIncludedInPrice: taxIncluded,
      totalAmount: totalDue,
      refundedAmount: 0,
      status: 'Confirmed',
      syncState: 'synced',
      syncedAt: meta.time,
      reprintCount: 0,
      lines: cart.map((item, idx) => ({
        id: `ln_${meta.seq}_${idx}`,
        productId: item.product.id,
        category: item.product.category,
        unit: item.product.unit || 'Each',
        name: item.product.name,
        sku: item.product.sku,
        image: item.product.image,
        quantity: item.quantity,
        refundedQty: 0,
        unitPrice: item.product.price,
        taxRatePercent: taxRate,
      })),
      refunds: [],
    }

    try {
      const completed = completeSaleWithReceipt(newSale, addSale, currency, settings)
      if (customerName.trim()) {
        upsertCustomerFromSale(customerName.trim(), customerPhone.trim() || undefined)
      }
      setCompletedSale(completed.sale)
      setPrintFeedback(completed.printMessage)
      // Reset per-sale checkout fields so nothing leaks into the next customer's sale
      setTenderedInput('')
      setDiscountMode('amount')
      setDiscountPctInput('')
      setCustomerName('')
      setCustomerPhone('')
      setShowCustomerFields(false)
      setShowSaleApprovalAlert(false)
      setScanFeedback(null)
    } catch (err) {
      setShowSaleApprovalAlert(false)
      setCheckoutError(err instanceof Error ? err.message : 'Could not complete sale.')
      return
    }
    setReprintNotice(false)
    setIsMobileCartOpen(false)
  }

  const handlePrintCompleted = () => {
    if (!completedSale) return
    const nextCount = reprintSale(completedSale.id)
    const updated = { ...completedSale, reprintCount: nextCount }
    setCompletedSale(updated)
    setReprintNotice(true)
    try {
      printSaleReceipt(updated, currency, settings)
      setPrintFeedback('Receipt print dialog requested.')
    } catch {
      setPrintFeedback('Sale saved. Printing could not open; try again.')
    }
  }

  // Reusable Checkout Panel Content (Desktop right column + Mobile drawer)
  const renderCartPanel = () => (
    <div className="flex h-full flex-col rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Cart Header */}
      <div className="shrink-0 flex items-center justify-between border-b border-divider px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">Current Sale</h2>
          <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[11px] font-bold text-ink tabular-nums">
            {totalItems}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleHoldSale}
                title="Park this cart and serve the next customer"
                className="inline-flex items-center gap-1 rounded-md border border-divider bg-surface px-2 py-1 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
              >
                <PauseSvg className="h-3 w-3" />
                <span>Hold</span>
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-semibold text-ink-muted hover:text-rose-700 transition cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 lg:hidden cursor-pointer"
            aria-label="Close cart"
          >
            <XIcon className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Optional Customer Section */}
      <div className="shrink-0 border-b border-divider/70 bg-app/25 px-3.5 py-2">
        {!showCustomerFields && !customerName && !customerPhone ? (
          <button
            type="button"
            onClick={() => setShowCustomerFields(true)}
            className="text-xs font-medium text-ink-muted hover:text-primary transition cursor-pointer"
          >
            + Add customer (optional)
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-ink">Customer (Optional)</span>
              <button
                type="button"
                onClick={() => {
                  setCustomerName('')
                  setCustomerPhone('')
                  setShowCustomerFields(false)
                }}
                className="text-ink-muted hover:text-rose-700 cursor-pointer"
              >
                Remove
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <input
                type="text"
                list="pos-saved-customers"
                aria-label="Customer name"
                placeholder="Search or enter name"
                maxLength={80}
                value={customerName}
                onChange={(e) => {
                  const val = e.target.value
                  setCustomerName(val)
                  const matched = customers.find(
                    (c) => c.name.toLowerCase() === val.trim().toLowerCase(),
                  )
                  if (matched?.phone) setCustomerPhone(matched.phone)
                }}
                className="h-8 w-full rounded-md border border-divider bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
              />
              <datalist id="pos-saved-customers">
                {customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <input
                type="tel"
                aria-label="Customer phone"
                placeholder="Phone (optional)"
                maxLength={30}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="h-8 w-full rounded-md border border-divider bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Cart Items (bounded on desktop & mobile so footer stays pinned) */}
      <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-divider/50 max-h-[300px] lg:max-h-none">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted mb-2.5">
              <ShoppingCartIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-ink">Cart is empty</p>
            <p className="text-xs text-ink-muted mt-0.5">
              Tap any product or press <kbd className="rounded border border-divider bg-app px-1 font-mono text-[10px]">/</kbd> to scan
            </p>
          </div>
        ) : (
          cart.map(({ product, quantity }) => {
            const maxStock = getAvailableStock(product)
            const lineTotal = roundCash(product.price * quantity)
            return (
              <div
                key={product.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 even:bg-selected/15"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ThumbnailImage
                    src={product.image}
                    alt={product.name}
                    className="h-9 w-9 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-ink truncate">
                      {product.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-ink-muted tabular-nums">
                      <span>
                        {currency} {formatMoney(product.price)}
                        {product.unit && product.unit !== 'Each' ? ` / ${product.unit}` : ''}
                      </span>
                      <span>&middot;</span>
                      <span className="font-bold text-ink">
                        {currency} {formatMoney(lineTotal)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, -1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-divider bg-surface text-xs font-bold text-ink hover:bg-app cursor-pointer"
                    aria-label={`Remove one ${product.name}`}
                  >
                    &minus;
                  </button>
                  <span className="w-6 text-center text-xs font-bold tabular-nums text-ink">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= maxStock}
                    onClick={() => updateCartQty(product.id, 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-divider bg-surface text-xs font-bold text-ink hover:bg-app disabled:opacity-40 cursor-pointer"
                    aria-label={`Add one ${product.name}`}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromCart(product.id)}
                    className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    aria-label={`Delete ${product.name}`}
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Pinned Checkout Footer */}
      <div className="shrink-0 border-t border-divider bg-app/30 p-3.5 sm:p-4 space-y-3">
        {/* Discount + Totals */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-ink-muted">
            <span>Subtotal</span>
            <span className="font-semibold text-ink tabular-nums">
              {currency} {formatMoney(subtotal)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-ink-muted">
              <div className="flex items-center gap-1.5">
                <label htmlFor="pos-discount-input">Discount</label>
                <div className="inline-flex rounded-md border border-divider bg-surface p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => handleToggleDiscountMode('amount')}
                    className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                      discountMode === 'amount'
                        ? 'bg-primary text-on-primary'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {currency}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleDiscountMode('percent')}
                    className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                      discountMode === 'percent'
                        ? 'bg-primary text-on-primary'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    %
                  </button>
                </div>
              </div>

              {discountMode === 'amount' ? (
                <input
                  id="pos-discount-input"
                  type="number"
                  min="0"
                  step="10"
                  placeholder="0.00"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="h-7 w-24 rounded-md border border-divider bg-surface px-2 text-right text-xs font-semibold text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              ) : (
                <input
                  id="pos-discount-input"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  placeholder="0%"
                  value={discountPctInput}
                  onChange={(e) => handleDiscountPctChange(e.target.value)}
                  className="h-7 w-24 rounded-md border border-divider bg-surface px-2 text-right text-xs font-semibold text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              )}
            </div>

            {discountMode === 'percent' && subtotal > 0 && (
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  {[5, 10, 15].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleDiscountPctChange(String(pct))}
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                        discountPctInput === String(pct)
                          ? 'border-primary bg-selected/60 text-primary'
                          : 'border-divider bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                {discountAmount > 0 && (
                  <span className="text-[11px] font-semibold text-rose-700 tabular-nums">
                    -{currency} {formatMoney(discountAmount)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-ink-muted">
            <span>
              {taxIncluded ? 'Incl. Tax' : 'Tax'} ({taxRate}%)
            </span>
            <span className="tabular-nums">
              {currency} {formatMoney(taxAmount)}
            </span>
          </div>

          <div className="flex items-baseline justify-between pt-2 border-t border-divider/70">
            <span className="text-sm font-bold text-ink">Total</span>
            <span className="font-heading text-lg font-extrabold text-primary tabular-nums">
              {currency} {formatMoney(totalDue)}
            </span>
          </div>
        </div>

        {sync.offline && (
          <p className="text-xs text-amber-700">
            Cash only during offline or reconnecting checkout. Select Cash to continue.
          </p>
        )}

        {/* Payment Method */}
        <div className="grid grid-cols-3 gap-1.5">
          {(['Cash', 'Mobile Money', 'Card'] as PaymentTender[]).map((method) => (
            <button
              key={method}
              type="button"
              disabled={sync.offline && method !== 'Cash'}
              onClick={() => setTender(method)}
              className={`h-8.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                tender === method
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'border border-divider bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {method === 'Mobile Money' ? 'MoMo' : method}
            </button>
          ))}
        </div>

        {/* Cash Tendered & Change */}
        {tender === 'Cash' && totalDue > 0 && (
          <div className="space-y-2 rounded-lg border border-divider/80 bg-surface p-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pos-cash-tendered" className="text-xs font-semibold text-ink">
                Cash Received
              </label>
              <input
                id="pos-cash-tendered"
                type="number"
                min="0"
                step="0.01"
                placeholder={totalDue.toFixed(2)}
                value={tenderedInput}
                onChange={(e) => setTenderedInput(e.target.value)}
                className="h-8 w-32 rounded-md border border-divider bg-app/30 px-2.5 text-right text-sm font-bold text-ink tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Quick Cash Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {cashPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setTenderedInput(preset.value)}
                  className="flex-1 rounded-md border border-divider/80 bg-app/50 px-2 py-1 text-[11px] font-semibold text-ink hover:border-primary/40 hover:bg-selected/50 transition cursor-pointer tabular-nums whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-divider/50">
              <span className="text-ink-muted">Change</span>
              <span
                className={`font-bold tabular-nums ${
                  isCashShort ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {isCashShort
                  ? `Short ${currency} ${formatMoney(totalDue - parsedTendered)}`
                  : `${currency} ${formatMoney(changeDue)}`}
              </span>
            </div>
          </div>
        )}

        {/* Approval Prompts & Clear Blocker Hint */}
        {needsDiscountApproval && (
          <ApprovalPrompt
            branchId={activeBranch?.id || ''}
            payload={discountPayload}
            summary={`Approve ${currency} ${formatMoney(discountAmount)} discount on this basket.`}
          />
        )}
        {showVoidApproval && cart.length > 0 && (
          <ApprovalPrompt
            branchId={activeBranch?.id || ''}
            payload={voidPayload}
            summary="Approve clearing this unpaid basket."
          />
        )}

        {checkoutBlockerHint && (
          <p className="text-[11px] font-medium text-amber-800 text-center">
            {checkoutBlockerHint}
          </p>
        )}

        {/* Complete Sale CTA */}
        <button
          type="button"
          disabled={!canComplete}
          onClick={() => setShowSaleApprovalAlert(true)}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-on-primary shadow-xs hover:bg-primary-hover transition disabled:opacity-40 cursor-pointer"
        >
          <CheckCircleIcon className="h-4.5 w-4.5" />
          <span>
            {activeShift ? 'Complete Sale' : 'Open Shift to Sell'}
            {totalDue > 0 ? ` · ${currency} ${formatMoney(totalDue)}` : ''}
          </span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="pb-24 lg:pb-4">
      {isCheckoutBlocked && (
        <Alert variant="danger" className="mb-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Checkout suspended:</strong> Subscription is{' '}
              <strong>{subscription.status}</strong>.
            </span>
            <Link to="/subscriptions" className="font-bold underline shrink-0">
              Manage subscription &rarr;
            </Link>
          </div>
        </Alert>
      )}
      {!isCheckoutBlocked &&
        (subscription.status === 'Past Due' || subscription.status === 'Grace Period') && (
          <Alert variant="warning" className="mb-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Subscription {subscription.status}:</strong> Grace window ends{' '}
                {new Date(subscription.graceEndsAt).toLocaleDateString()}.
              </span>
              <Link to="/subscriptions" className="font-bold underline shrink-0">
                Review billing &rarr;
              </Link>
            </div>
          </Alert>
        )}

      {!sync.canCheckout && (
        <Alert variant="danger" className="mb-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>New checkout is blocked:</strong> Offline till permit expired or device was
              revoked. Reconnect to sync before continuing.
            </span>
            <Link to="/sync" className="font-bold underline shrink-0">
              Open Sync &rarr;
            </Link>
          </div>
        </Alert>
      )}

      {showSyncControls && <SyncScenarioPanel />}
      {currencyChanged && (
        <Alert variant="warning" className="mb-3 text-sm">
          Currency changed to {activeBusiness?.currency}. Close the current {activeShift?.currency}{' '}
          shift and open a new shift.
        </Alert>
      )}
      <CashierShiftPanel
        key={`${activeBusiness?.businessId}-${activeBranch?.id}-${user?.id}`}
        hasBasket={cart.length > 0}
      />
      {checkoutError && (
        <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {checkoutError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* LEFT PANE: Product Search, Categories & Product Grid/List */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3 min-w-0">
          {/* Sticky Search & Category Filter Bar */}
          <div className="sticky -top-4 sm:-top-5 lg:-top-6 z-20 -mx-1 px-1 pt-2 pb-2.5 bg-app/95 backdrop-blur-xs space-y-2.5 border-b border-divider/50">
            {/* Search & Actions Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search products, SKU, or scan barcode... ( / )"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface pl-9.5 pr-8 text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:bg-app hover:text-ink cursor-pointer"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Grid / List View Switcher */}
              <div
                role="group"
                aria-label="Product layout view"
                className="inline-flex items-center rounded-lg border border-divider bg-surface p-0.5 h-9.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid view"
                  aria-label="Grid view"
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-primary text-on-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <GridSvg className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Compact list view"
                  aria-label="Compact list view"
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-primary text-on-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <ListSvg className="h-4 w-4" />
                </button>
              </div>

              {/* Held Sales Toggle */}
              {heldSales.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHeldTray((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 h-9.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    showHeldTray
                      ? 'border-primary bg-selected/60 text-primary'
                      : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100/70'
                  }`}
                >
                  <PauseSvg className="h-3.5 w-3.5" />
                  <span>Held ({heldSales.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSyncControls((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 h-9.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  sync.offline
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-divider bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <span>{sync.offline ? 'Offline' : 'Till Online'}</span>
                <span className="text-[10px] opacity-70">{showSyncControls ? '▲' : '▼'}</span>
              </button>

              <Link
                to="/sales"
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition shrink-0 whitespace-nowrap"
              >
                <ReceiptIcon className="h-3.5 w-3.5 text-ink-muted" />
                <span className="hidden sm:inline">Sales</span>
              </Link>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['All', ...new Set(products.map((p) => p.category))] as ProductCategory[]).map(
                (category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedCategory === category
                        ? 'bg-primary text-on-primary shadow-2xs'
                        : 'border border-divider/80 bg-surface text-ink-muted hover:text-ink hover:border-primary/30'
                    }`}
                  >
                    {category}
                  </button>
                ),
              )}
            </div>
          </div>

          {/* Held / Parked Sales Drawer */}
          {showHeldTray && heldSales.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-surface p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-xs sm:text-sm font-bold text-black">
                  Held Sales ({heldSales.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHeldTray(false)}
                  aria-label="Close held sales"
                  className="text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="divide-y divide-divider/60">
                {heldSales.map((held) => {
                  const qty = held.items.reduce((s, i) => s + i.quantity, 0)
                  const heldSub = roundCash(
                    held.items.reduce((s, i) => s + i.product.price * i.quantity, 0),
                  )
                  return (
                    <div
                      key={held.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                          <span className="font-mono text-[11px] text-ink-muted">{held.id}</span>
                          <span>{held.customerName || 'Walk-in Customer'}</span>
                          <span className="text-ink-muted">&middot; {held.heldAt}</span>
                        </div>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          {qty} {qty === 1 ? 'item' : 'items'} &middot; {currency}{' '}
                          {formatMoney(heldSub)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResumeHeld(held)}
                          className="inline-flex items-center gap-1 h-7.5 rounded-lg bg-primary px-2.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                        >
                          <RefreshCwIcon className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDiscardHeld(held.id)}
                          title="Discard held sale"
                          aria-label={`Discard held sale ${held.id}`}
                          className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Instant Scan / Stock Feedback */}
          {scanFeedback && (
            <Alert
              variant={scanFeedback.tone}
              onDismiss={() => setScanFeedback(null)}
              className="text-xs sm:text-sm"
            >
              {scanFeedback.text}
            </Alert>
          )}

          {/* Product Grid or Compact List */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
              No products match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
              {filteredProducts.map((product) => {
                const inCartQty = getCartQty(product.id)
                const tracksStock = product.trackStock !== false
                const isOut = tracksStock && product.stock <= 0
                const isMaxed = tracksStock && inCartQty >= product.stock && !isOut

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => addToCart(product)}
                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-surface text-left shadow-2xs transition hover:shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      inCartQty > 0
                        ? 'border-primary ring-1 ring-primary/30'
                        : 'border-divider/90 hover:border-primary/40'
                    }`}
                  >
                    {/* Product Image */}
                    <div className="relative h-28 sm:h-32 w-full bg-app overflow-hidden">
                      <img
                        src={product.image}
                        alt={product.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />

                      {/* In-Cart Quantity Badge */}
                      {inCartQty > 0 && (
                        <span className="absolute top-2 right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-extrabold text-on-primary shadow-sm tabular-nums">
                          {inCartQty}
                        </span>
                      )}

                      {/* Stock Pill */}
                      <span
                        className={`absolute bottom-2 left-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-xs ${
                          !tracksStock
                            ? 'bg-sky-700/85 text-white'
                            : isOut
                              ? 'bg-rose-600/90 text-white'
                              : isMaxed
                                ? 'bg-amber-600/90 text-white'
                                : product.stock <= 4
                                  ? 'bg-amber-500/90 text-white'
                                  : 'bg-black/60 text-white'
                        }`}
                      >
                        {!tracksStock
                          ? 'Service'
                          : isOut
                            ? 'Out'
                            : isMaxed
                              ? `Max (${product.stock})`
                              : `${product.stock} left`}
                      </span>
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3 gap-1">
                      <div className="space-y-0.5">
                        <div className="font-mono text-[10px] text-ink-muted truncate">
                          {product.sku}
                        </div>
                        <div className="font-semibold text-ink text-xs sm:text-sm leading-snug line-clamp-2">
                          {product.name}
                        </div>
                      </div>
                      <div className="font-heading text-sm sm:text-base font-extrabold text-primary tabular-nums pt-0.5">
                        {currency} {formatMoney(product.price)}
                        {product.unit && product.unit !== 'Each' ? ` / ${product.unit}` : ''}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-divider bg-surface divide-y divide-divider/60 overflow-hidden">
              {filteredProducts.map((product) => {
                const inCartQty = getCartQty(product.id)
                const tracksStock = product.trackStock !== false
                const isOut = tracksStock && product.stock <= 0
                const isMaxed = tracksStock && inCartQty >= product.stock && !isOut

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => addToCart(product)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      inCartQty > 0 ? 'bg-selected/25' : 'hover:bg-app/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <ThumbnailImage
                        src={product.image}
                        alt={product.name}
                        className="h-10 w-10 rounded-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs sm:text-sm text-ink truncate">
                            {product.name}
                          </span>
                          {inCartQty > 0 && (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-on-primary tabular-nums">
                              {inCartQty}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate">
                          <span className="font-mono">{product.sku}</span> &middot; {product.category}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          !tracksStock
                            ? 'bg-sky-50 text-sky-800 border border-sky-200/80'
                            : isOut
                              ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                              : isMaxed || product.stock <= 4
                                ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {!tracksStock ? 'Service' : isOut ? 'Out' : `${product.stock} left`}
                      </span>

                      <span className="font-heading text-sm font-extrabold text-primary tabular-nums whitespace-nowrap">
                        {currency} {formatMoney(product.price)}
                        {product.unit && product.unit !== 'Each' ? ` / ${product.unit}` : ''}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* RIGHT PANE: Viewport-Clamped Persistent Desktop Cart & Checkout */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 sticky top-0 lg:h-[calc(100dvh-7.5rem)]">
          {renderCartPanel()}
        </div>
      </div>

      {/* MOBILE / TABLET FLOATING CART BAR (< lg) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-surface/95 backdrop-blur-sm p-3 shadow-lg lg:hidden">
        <button
          type="button"
          onClick={() => setIsMobileCartOpen(true)}
          className="flex h-11 w-full items-center justify-between rounded-xl bg-primary px-4 text-sm font-bold text-on-primary shadow-xs cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingCartIcon className="h-4.5 w-4.5" />
            <span>Cart ({totalItems})</span>
          </span>
          <span className="tabular-nums">
            {currency} {formatMoney(totalDue)} &rarr;
          </span>
        </button>
      </div>

      {/* MOBILE / TABLET CART SHEET (< lg) */}
      {isMobileCartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Current Sale Cart"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setIsMobileCartOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg max-h-[90dvh] p-2">
            {renderCartPanel()}
          </div>
        </div>
      )}

      {/* SALE APPROVAL CONFIRMATION ALERT DIALOG */}
      {showSaleApprovalAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="approve-sale-title"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setShowSaleApprovalAlert(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="approve-sale-title"
                  className="font-heading text-base font-bold text-black"
                >
                  Confirm &amp; Approve Sale
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Verify payment details before issuing receipt and deducting stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSaleApprovalAlert(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-app cursor-pointer"
                aria-label="Cancel sale approval"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-divider/80 bg-app/45 p-3.5 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Customer</span>
                <span className="font-semibold text-ink">
                  {customerName.trim() || 'Walk-in Customer'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Items</span>
                <span className="font-semibold text-ink tabular-nums">
                  {totalItems} {totalItems === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Payment Method</span>
                <span className="font-semibold text-ink">{tender}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">Discount</span>
                  <span className="font-semibold text-rose-700 tabular-nums">
                    -{currency} {formatMoney(discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-2 border-t border-divider/70 text-sm">
                <span className="font-bold text-black">Total Due</span>
                <span className="font-heading font-extrabold text-primary tabular-nums">
                  {currency} {formatMoney(totalDue)}
                </span>
              </div>
              {tender === 'Cash' && (
                <div className="flex justify-between gap-2 text-xs pt-1 text-ink-muted tabular-nums">
                  <span>
                    Received: {currency} {formatMoney(parsedTendered)}
                  </span>
                  <span className="font-semibold text-emerald-700">
                    Change: {currency} {formatMoney(changeDue)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSaleApprovalAlert(false)}
                className="h-9.5 rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCompleteSale}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Approve &amp; Complete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POST-SALE COMPLETED RECEIPT MODAL */}
      {completedSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sale Completed Receipt"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setCompletedSale(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-divider bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-200/70 bg-emerald-50/80 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="h-5 w-5 text-emerald-700" />
                <div>
                  <h3 className="font-heading text-sm sm:text-base font-bold text-emerald-950">
                    {completedSale.syncState === 'queued'
                      ? 'Sale Saved · Awaiting Sync'
                      : 'Sale Completed'}
                  </h3>
                  <p className="text-xs text-emerald-800/80 font-mono">{completedSale.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-900/70 hover:bg-black/5 cursor-pointer"
                aria-label="Close receipt modal"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-app/50 p-4 space-y-3">
              {printFeedback && <Alert variant="info">{printFeedback}</Alert>}
              {reprintNotice && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-center text-xs font-semibold text-emerald-800">
                  Receipt copy prepared (Copy #{completedSale.reprintCount})
                </div>
              )}
              <ThermalReceiptView sale={completedSale} currency={currency} />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-divider bg-surface px-4 py-3">
              <button
                type="button"
                onClick={handlePrintCompleted}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                <PrinterIcon className="h-4 w-4 text-primary" />
                <span>Print</span>
              </button>

              <div className="flex items-center gap-2">
                <Link
                  to="/sales"
                  onClick={() => setCompletedSale(null)}
                  className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition"
                >
                  View Sales
                </Link>
                <button
                  type="button"
                  onClick={() => setCompletedSale(null)}
                  className="inline-flex h-9.5 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                >
                  New Sale
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PosPage
