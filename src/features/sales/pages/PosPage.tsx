import { completeSaleWithReceipt } from '../lib/completeSale'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { STAFF_AVATARS } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  PrinterIcon,
  ReceiptIcon,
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
import type { ApprovalPayload } from '../../demo/types'
import type { PosProduct } from '../context/salesContextDef'
import { useSales } from '../context/useSales'
import { formatMoney } from '../data/mockSales'
import { createNextReceiptMeta } from '../data/posCatalog'
import { printSaleReceipt } from '../lib/printReceipt'
import type { PaymentTender, SaleRecord } from '../types'

type ProductCategory = 'All' | PosProduct['category']


export function PosPage() {
  const { session, user } = useAuth()
  return <PosWorkspace key={`${session?.activeBusiness.businessId}-${session?.activeBranch?.id}-${user?.id}`} />
}

function PosWorkspace() {
  const { session, user } = useAuth()
  const { settings } = useSettings()
  const { products, addSale, reprintSale, activeShift } = useSales()
  const { subscription, isCheckoutBlocked, customers, upsertCustomerFromSale } = useWorkspaceData()
  const [checkoutError, setCheckoutError] = useState('')

  const activeBusiness = session?.activeBusiness
  const activeBranch = session?.activeBranch || activeBusiness?.branches[0]
  const currency = activeShift?.currency || activeBusiness?.currency || 'GHS'
  const sync = useSyncDemo()
  const taxRate = (sync.offline ? sync.till?.taxConfig?.taxRatePercent : settings.receipt.taxRatePercent) ?? 15
  const taxIncluded = (sync.offline ? sync.till?.taxConfig?.taxIncludedInPrice : settings.receipt.taxIncludedInPrice) ?? true

  // Catalog filters
  const [categorySelection, setSelectedCategory] = useState<ProductCategory>('All')
  const selectedCategory = categorySelection === 'All' || products.some((p) => p.category === categorySelection) ? categorySelection : 'All'
  const [searchQuery, setSearchQuery] = useState('')

  // Active Cart & Checkout State
  const { cart, setCart, discountInput, setDiscountInput, voidBasket } = useCheckoutBasket()
  const { state } = useDemo()
  const [showVoidApproval, setShowVoidApproval] = useState(false)
  const [tender, setTender] = useState<PaymentTender>('Cash')
  const [tenderedInput, setTenderedInput] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [showCustomerFields, setShowCustomerFields] = useState(false)
  const [showSaleApprovalAlert, setShowSaleApprovalAlert] = useState(false)
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false)
  const [showSyncControls, setShowSyncControls] = useState(false)

  // Post-sale receipt modal
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null)
  const [printFeedback, setPrintFeedback] = useState('')
  const [reprintNotice, setReprintNotice] = useState(false)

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

  const addToCart = (product: PosProduct, scanned = false) => {
    if (product.stock <= 0) return
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id)
      if (existing) {
        if (scanned && !settings.inventory.barcodeAutoAddQuantity) return prev
        if (existing.quantity >= product.stock) return prev
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }
      return [...prev, { product, quantity: 1 }]
    })
  }

  const updateCartQty = (productId: string, delta: number) => {
    try { setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item
          const next = Math.min(item.product.stock, item.quantity + delta)
          return { ...item, quantity: next }
        })
        .filter((item) => item.quantity > 0),
    ) } catch (err) { setCheckoutError(err instanceof Error ? err.message : 'Could not update basket.'); setShowVoidApproval(true) }
  }

  const removeFromCart = (productId: string) => {
    try { setCart((prev) => prev.filter((item) => item.product.id !== productId)) }
    catch (err) { setCheckoutError(err instanceof Error ? err.message : 'Could not remove product.'); setShowVoidApproval(true) }
  }

  const clearCart = () => {
    try {
      voidBasket()
      setTenderedInput('')
      setCustomerName('')
      setCustomerPhone('')
      setShowCustomerFields(false)
      setShowVoidApproval(false)
      setCheckoutError('')
    } catch (err) {
      setShowVoidApproval(true)
      setCheckoutError(err instanceof Error ? err.message : 'Could not clear basket.')
    }
  }

  // Pressing Enter in search bar acts like a barcode scanner
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const q = searchQuery.trim().toLowerCase()
    if (!q) return

    const exact = products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q,
    )
    const match = exact || (filteredProducts.length === 1 ? filteredProducts[0] : null)
    if (match && match.stock > 0) {
      addToCart(match, true)
      setSearchQuery('')
    }
  }

  // Live financial calculations
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = roundCash(cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0))
  const rawDiscount = roundCash(Math.max(0, Number.parseFloat(discountInput) || 0))
  const discountAmount = Math.min(subtotal, rawDiscount)
  const discountedAmount = Math.max(0, subtotal - discountAmount)
  const actor = activeBusiness && user ? { id: user.id, name: user.fullName, role: activeBusiness.role, businessId: activeBusiness.businessId, branchIds: activeBusiness.branches.map((b) => b.id), checkoutPolicy: settings.posCheckout } : undefined
  const approvalLines = cart.map((item) => ({ productId: item.product.id, name: item.product.name, quantity: item.quantity, unitPrice: item.product.price }))
  const discountPayload: ApprovalPayload = { kind: 'discount', lines: approvalLines, discountAmount }
  const voidPayload: ApprovalPayload = { kind: 'basket_void', lines: approvalLines, discountAmount }
  const needsDiscountApproval = Boolean(actor && discountNeedsApproval(actor, subtotal, discountAmount))
  const hasDiscountApproval = Boolean(actor && approvedRequest(state, discountPayload, actor, activeBranch?.id || ''))

  const taxAmount = roundCash(taxIncluded
    ? discountedAmount - discountedAmount / (1 + taxRate / 100)
    : discountedAmount * (taxRate / 100))

  const totalDue = roundCash(taxIncluded ? discountedAmount : discountedAmount + taxAmount)

  const parsedTendered =
    tender === 'Cash'
      ? Number.parseFloat(tenderedInput) || 0
      : totalDue
  const changeDue = tender === 'Cash' ? roundCash(Math.max(0, parsedTendered - totalDue)) : 0
  const isCashShort = tender === 'Cash' && totalDue > 0 && parsedTendered < totalDue
  const currencyChanged = !sync.offline && Boolean(activeShift && activeShift.currency !== activeBusiness?.currency)
  const canComplete = !currencyChanged && !isCheckoutBlocked && sync.canCheckout && (!sync.offline || tender === 'Cash') && Boolean(activeShift) && cart.length > 0 && totalDue > 0 && !isCashShort && Number.isFinite(parsedTendered) && (!needsDiscountApproval || hasDiscountApproval)

  // Quick cash preset buttons (Exact + rounded bills)
  const cashPresets = (() => {
    if (totalDue <= 0) return []
    const exact = Math.ceil(totalDue)
    const round500 = Math.ceil(totalDue / 500) * 500
    const round1000 = Math.ceil(totalDue / 1000) * 1000
    return Array.from(new Set([exact, round500, round1000])).slice(0, 3)
  })()

  const handleCompleteSale = () => {
    if (!canComplete || !activeShift || completedSale) return
    setCheckoutError('')

    const branchCode = activeBranch?.code || 'OSU-01'
    const prefix = branchCode.split('-')[0] || 'OSU'
    const meta = createNextReceiptMeta(prefix)

    const newSale: SaleRecord = {
      currency,
      timezone: sync.offline ? activeShift?.timezone || activeBusiness?.timezone : activeBusiness?.timezone,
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
      date: businessDate(new Date(), sync.offline ? activeShift?.timezone || activeBusiness?.timezone : activeBusiness?.timezone),
      dateLabel: 'Today',
      time: new Date().toLocaleTimeString('en-GB', { timeZone: sync.offline ? activeShift?.timezone || activeBusiness?.timezone : activeBusiness?.timezone, hour: '2-digit', minute: '2-digit' }),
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
      setCustomerName('')
      setCustomerPhone('')
      setShowCustomerFields(false)
      setShowSaleApprovalAlert(false)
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
    try { printSaleReceipt(updated, currency, settings); setPrintFeedback('Receipt print dialog requested.') }
    catch { setPrintFeedback('Sale saved. Printing could not open; try again.') }
  }

  // Reusable Checkout Panel Content (Desktop right column + Mobile drawer)
  const renderCartPanel = () => (
    <div className="flex h-full flex-col rounded-xl border border-divider bg-surface overflow-hidden">
      {/* Cart Header */}
      <div className="flex items-center justify-between border-b border-divider px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">Current Sale</h2>
          <span className="rounded-full bg-app border border-divider px-2 py-0.5 text-[11px] font-bold text-ink tabular-nums">
            {totalItems}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-ink-muted hover:text-rose-700 transition cursor-pointer"
            >
              Clear
            </button>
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
      <div className="border-b border-divider/70 bg-app/25 px-3.5 py-2">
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

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-divider/50 min-h-[180px] max-h-[340px] lg:max-h-none">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted mb-2.5">
              <ShoppingCartIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-ink">Cart is empty</p>
            <p className="text-xs text-ink-muted mt-0.5">Tap any product or scan a barcode</p>
          </div>
        ) : (
          cart.map(({ product, quantity }) => (
            <div
              key={product.id}
              className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 even:bg-selected/15"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ThumbnailImage
                  src={product.image}
                  alt={product.name}
                  className="h-9 w-9 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-ink truncate">
                    {product.name}
                  </div>
                  <div className="text-xs text-ink-muted tabular-nums">
                    {currency} {formatMoney(product.price)}
                    {product.unit && product.unit !== 'Each' ? ` / ${product.unit}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
                  disabled={quantity >= product.stock}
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
          ))
        )}
      </div>

      {/* Checkout Footer */}
      <div className="border-t border-divider bg-app/30 p-4 space-y-3.5">
        {/* Discount + Totals */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-ink-muted">
            <span>Subtotal</span>
            <span className="font-semibold text-ink tabular-nums">
              {currency} {formatMoney(subtotal)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-ink-muted">
            <label htmlFor="pos-discount-input">Discount ({currency})</label>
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

        {sync.offline && <p className="text-xs text-amber-700">Cash only during offline or reconnecting checkout. Select Cash to continue.</p>}
        {/* Payment Method */}
        <div className="grid grid-cols-3 gap-1.5">
          {(['Cash', 'Mobile Money', 'Card'] as PaymentTender[]).map((method) => (
            <button
              key={method}
              type="button"
              disabled={sync.offline && method !== 'Cash'}
              onClick={() => setTender(method)}
              className={`h-8.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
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
                step="10"
                placeholder={totalDue.toFixed(2)}
                value={tenderedInput}
                onChange={(e) => setTenderedInput(e.target.value)}
                className="h-8 w-32 rounded-md border border-divider bg-app/30 px-2.5 text-right text-sm font-bold text-ink tabular-nums focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Quick Cash Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {cashPresets.map((amt, i) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTenderedInput(String(amt))}
                  className="flex-1 rounded-md border border-divider/80 bg-app/50 px-2 py-1 text-[11px] font-semibold text-ink hover:border-primary/40 hover:bg-selected/50 transition cursor-pointer tabular-nums whitespace-nowrap"
                >
                  {i === 0 ? 'Exact' : formatMoney(amt)}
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

        {/* Complete Sale CTA */}
        {needsDiscountApproval && <ApprovalPrompt branchId={activeBranch?.id || ''} payload={discountPayload} summary={`Approve ${currency} ${formatMoney(discountAmount)} discount on this basket.`} />}
        {showVoidApproval && cart.length > 0 && <ApprovalPrompt branchId={activeBranch?.id || ''} payload={voidPayload} summary="Approve clearing this unpaid basket." />}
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
    <div className="pb-24 lg:pb-6">
      {isCheckoutBlocked && (
        <Alert variant="danger" className="mb-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Checkout suspended:</strong> Subscription is <strong>{subscription.status}</strong>.
            </span>
            <Link to="/subscriptions" className="font-bold underline shrink-0">
              Manage subscription →
            </Link>
          </div>
        </Alert>
      )}
      {!isCheckoutBlocked && (subscription.status === 'Past Due' || subscription.status === 'Grace Period') && (
        <Alert variant="warning" className="mb-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Subscription {subscription.status}:</strong> Grace window ends{' '}
              {new Date(subscription.graceEndsAt).toLocaleDateString()}.
            </span>
            <Link to="/subscriptions" className="font-bold underline shrink-0">
              Review billing →
            </Link>
          </div>
        </Alert>
      )}

      {showSyncControls && <SyncScenarioPanel />}
      {currencyChanged && (
        <Alert variant="warning" className="mb-3 text-sm">
          Currency changed to {activeBusiness?.currency}. Close the current {activeShift?.currency} shift and open a new shift.
        </Alert>
      )}
      <CashierShiftPanel key={`${activeBusiness?.businessId}-${activeBranch?.id}-${user?.id}`} hasBasket={cart.length > 0} />
      {checkoutError && <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">{checkoutError}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* LEFT PANE: Product Search, Categories & Product Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3 min-w-0">
          {/* Sticky Search & Category Filter Bar */}
          <div className="sticky -top-4 sm:-top-5 lg:-top-6 z-20 -mx-1 px-1 pt-2 pb-2.5 bg-app/95 backdrop-blur-xs space-y-2.5 border-b border-divider/50">
            {/* Search & Actions Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search laptops, PCs, SKU or scan barcode..."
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
              {(['All', ...new Set(products.map((p) => p.category))] as ProductCategory[]).map((category) => (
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
              ))}
            </div>
          </div>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
              No products match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
              {filteredProducts.map((product) => {
                const inCartQty = getCartQty(product.id)
                const isOut = product.stock <= 0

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
                          isOut
                            ? 'bg-rose-600/90 text-white'
                            : product.stock <= 4
                              ? 'bg-amber-500/90 text-white'
                              : 'bg-black/60 text-white'
                        }`}
                      >
                        {isOut ? 'Out' : `${product.stock} left`}
                      </span>
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3 gap-1.5">
                      <div className="font-semibold text-ink text-xs sm:text-sm leading-snug line-clamp-2">
                        {product.name}
                      </div>
                      <div className="font-heading text-sm sm:text-base font-extrabold text-primary tabular-nums">
                        {currency} {formatMoney(product.price)}
                        {product.unit && product.unit !== 'Each' ? ` / ${product.unit}` : ''}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* RIGHT PANE: Persistent Desktop Cart & Checkout */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 sticky top-4">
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
            <span>
              Cart ({totalItems})
            </span>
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
                <h3 id="approve-sale-title" className="font-heading text-base font-bold text-black">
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
                  <span>Received: {currency} {formatMoney(parsedTendered)}</span>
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
                    {completedSale.syncState === 'queued' ? 'Sale Saved Â· Awaiting Sync' : 'Sale Completed'}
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
