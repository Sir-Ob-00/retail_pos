import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  formatMinorMoney,
  fromMinorUnits,
  listProducts,
  toMinorUnits,
  type LiveProduct,
} from '../../catalogue/api/catalogueApi'
import { createApprovalRequest } from '../../inventory/api/approvalsApi'
import {
  getCurrentShift,
  type LiveShift,
} from '../../pos/api/tillsAndShiftsApi'
import {
  getBranchConfiguration,
  type LiveBranchConfiguration,
} from '../../settings/api/businessGovernanceApi'
import {
  completeSale,
  generateSalesIdempotencyKey,
  getCurrentBasket,
  getSaleReceipt,
  quoteBasket,
  startBasket,
  updateBasket,
  voidBasket,
  type LiveBasket,
  type LivePaymentMethod,
  type LiveSale,
  type LiveSaleReceipt,
} from '../api/posSalesApi'
import { can } from '../../auth/lib/permissions'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  CheckCircleIcon,
  PrinterIcon,
  SearchIcon,
  ShoppingCartIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'

function printReceiptHtml(receipt: LiveSaleReceipt) {
  const sale = receipt.sale
  const cur = sale.currency
  const exp = sale.currencyExponent
  const rows = (sale.lines || [])
    .map(
      (l) => `
      <tr>
        <td>${escapeHtml(l.productName)}<br/><span class="muted">${l.quantity} x ${escapeHtml(formatMinorMoney(l.unitPriceMinor, cur, exp))}</span></td>
        <td class="right">${escapeHtml(formatMinorMoney(l.totalMinor, cur, exp))}</td>
      </tr>`,
    )
    .join('')

  printHtmlDocument(
    `Receipt ${sale.receiptNumber}`,
    `
    <div class="doc">
      <h1>${escapeHtml(receipt.settings.heading || receipt.business.name)}</h1>
      ${receipt.settings.tagline ? `<p class="muted">${escapeHtml(receipt.settings.tagline)}</p>` : ''}
      <p><strong>Receipt:</strong> ${escapeHtml(sale.receiptNumber)}${receipt.copyNumber > 0 ? ` (COPY #${receipt.copyNumber})` : ''}</p>
      <p><strong>Branch:</strong> ${escapeHtml(receipt.branch.name)} | <strong>Till:</strong> ${escapeHtml(sale.till.name)}</p>
      ${receipt.settings.showCashierName ? `<p><strong>Cashier:</strong> ${escapeHtml(sale.cashier.name)}</p>` : ''}
      <table>
        <thead><tr><th>Item</th><th class="right">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="right">Subtotal: ${escapeHtml(formatMinorMoney(sale.subtotalMinor, cur, exp))}</p>
      ${sale.discountMinor > 0 ? `<p class="right">Discount: -${escapeHtml(formatMinorMoney(sale.discountMinor, cur, exp))}</p>` : ''}
      <p class="right">${escapeHtml(sale.tax.label)}: ${escapeHtml(formatMinorMoney(sale.taxMinor, cur, exp))}</p>
      <p class="right bold">Total: ${escapeHtml(formatMinorMoney(sale.totalMinor, cur, exp))}</p>
      <p class="right">Paid (${escapeHtml(sale.payment.method)}): ${escapeHtml(formatMinorMoney(sale.payment.amountTenderedMinor, cur, exp))} | Change: ${escapeHtml(formatMinorMoney(sale.payment.changeMinor, cur, exp))}</p>
      ${receipt.settings.footer ? `<p class="muted">${escapeHtml(receipt.settings.footer)}</p>` : ''}
    </div>`,
  )
}

const MAX_PRODUCT_PAGES = 10

type ProductStockStatus =
  | { sellable: true; maxQty: number }
  | { sellable: false; label: string; hint: string }

/**
 * Whether the product belongs on this branch's POS: sold there and, when it tracks stock,
 * stocked there at least once. Products never stocked at the branch are hidden, not faded.
 * (Cashiers get no stock fields; the server already limits their list to available products.)
 */
function isStockedAtBranch(prod: LiveProduct, branchId: string): boolean {
  const row = prod.branches?.find((b) => b.branchId === branchId)
  if (!row || row.available === false) return false
  if (!prod.trackStock) return true
  return row.initialized !== false && row.stockState !== 'uninitialized'
}

/** Whether a product on this branch's POS can go in the basket now, and how many. */
function productStockStatus(prod: LiveProduct, branchId: string): ProductStockStatus {
  if (!prod.trackStock) return { sellable: true, maxQty: Number.POSITIVE_INFINITY }
  const row = prod.branches?.find((b) => b.branchId === branchId)
  if (typeof row?.onHand !== 'number') return { sellable: true, maxQty: Number.POSITIVE_INFINITY }
  if (row.onHand <= 0) {
    return { sellable: false, label: 'Out of stock', hint: 'Out of stock at this branch.' }
  }
  return { sellable: true, maxQty: row.onHand }
}

const BASKET_LINE_REASONS: Record<string, string> = {
  no_opening_stock: 'is out of stock',
  not_sold_at_branch: 'is not sold at this branch',
  product_retired: 'is no longer sold',
  unknown_product: 'could not be found',
}

/** Turns basket stock errors into a message that names the products. */
function describeBasketError(err: unknown, nameOf: (productId: string) => string): string {
  if (err instanceof ApiError) {
    const lines = Array.isArray(err.details?.lines)
      ? (err.details.lines as Array<Record<string, unknown>>)
      : []
    if (err.code === 'INSUFFICIENT_STOCK' && lines.length) {
      return lines
        .map((l) => {
          const available = Number(l.available ?? 0)
          const name = nameOf(String(l.productId ?? ''))
          return available > 0 ? `Only ${available} ${name} left in stock.` : `${name} is out of stock.`
        })
        .join(' ')
    }
    if (err.code === 'INVALID_BASKET_LINES') {
      const parts = lines.map((l) => {
        const reason = BASKET_LINE_REASONS[String(l.reason ?? '')] ?? 'cannot be sold here'
        return `${nameOf(String(l.productId ?? ''))} ${reason}.`
      })
      return parts.length ? parts.join(' ') : 'A product in the basket is out of stock or not sold here.'
    }
  }
  return extractErrorMessage(err, 'Unable to update basket.')
}

export function LivePosView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)
  const canManageTills = can(session?.activeBusiness.role, 'tills.manage', session?.activeBusiness.capabilities)

  const [branchId, setBranchId] = useState(session?.activeBranch?.id || branches[0]?.id || '')
  const [tills, setTills] = useState<LiveBranchConfiguration['tills']>([])
  const [tillId, setTillId] = useState('')
  const [tillsLoading, setTillsLoading] = useState(true)
  const [activeShift, setActiveShift] = useState<LiveShift | null>(null)
  // Only trust a shift that belongs to the branch and till on screen.
  const currentShift =
    activeShift && activeShift.branch.id === branchId && activeShift.till.id === tillId ? activeShift : null
  const [basket, setBasket] = useState<LiveBasket | null>(null)
  // ?customer=<id> (from a customer profile) attaches that customer to the basket.
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedCustomerId = searchParams.get('customer') || ''

  // Catalogue
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [products, setProducts] = useState<LiveProduct[]>([])
  const [productsLoading, setProductsLoading] = useState(true)

  // Basket controls
  const [discountInput, setDiscountInput] = useState('0.00')
  const [paymentMethod, setPaymentMethod] = useState<LivePaymentMethod>('cash')
  const [tenderedInput, setTenderedInput] = useState('')
  const [paymentRef, setPaymentRef] = useState('')
  const [saleIdemKey, setSaleIdemKey] = useState(() => generateSalesIdempotencyKey('sale'))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Void modal
  const [voidOpen, setVoidOpen] = useState(false)
  const [voidReason, setVoidReason] = useState('')

  // Completed sale receipt modal
  const [completedSale, setCompletedSale] = useState<LiveSale | null>(null)
  const [completedReceipt, setCompletedReceipt] = useState<LiveSaleReceipt | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(t)
  }, [search])

  // Load active tills from branch checkout configuration (works for all selling roles)
  useEffect(() => {
    if (!token || !businessId || !branchId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const cfg = await getBranchConfiguration(token, businessId, branchId, controller.signal)
        if (controller.signal.aborted) return
        const nextTills = Array.isArray(cfg.tills) ? cfg.tills : []
        setTills(nextTills)
        setTillId((prev) =>
          prev && nextTills.some((t) => t.id === prev) ? prev : nextTills[0]?.id || '',
        )
      } catch {
        if (!controller.signal.aborted) setTills([])
      } finally {
        if (!controller.signal.aborted) setTillsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId])

  // Load current shift & active basket for selected branch+till
  useEffect(() => {
    if (!token || !businessId || !branchId || !tillId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const [shiftRes, basketRes] = await Promise.all([
          getCurrentShift(token, businessId, branchId, tillId, controller.signal).catch(() => null),
          getCurrentBasket(token, businessId, branchId, tillId, controller.signal).catch(() => null),
        ])
        if (controller.signal.aborted) return
        setActiveShift(shiftRes)
        setBasket(basketRes)
        if (basketRes) {
          setDiscountInput(fromMinorUnits(basketRes.discountMinor, basketRes.currencyExponent))
          setTenderedInput(fromMinorUnits(basketRes.totalMinor, basketRes.currencyExponent))
        }
      } catch {
        // Non-blocking
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, tillId])

  // Load the active products stocked at this branch. The list is filtered here, so page
  // through it (capped) instead of trusting the first page to hold the branch's products.
  useEffect(() => {
    if (!token || !businessId || !branchId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const collected: LiveProduct[] = []
        let cursor: string | undefined
        for (let page = 0; page < MAX_PRODUCT_PAGES; page += 1) {
          const res = await listProducts(token, businessId, {
            branchId,
            status: 'active',
            search: debouncedSearch || undefined,
            limit: 100,
            cursor,
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          collected.push(...res.products.filter((p) => isStockedAtBranch(p, branchId)))
          if (!res.hasMore || !res.nextCursor) break
          cursor = res.nextCursor
        }
        setProducts(collected)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load products.'))
        }
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, debouncedSearch])

  const ensureBasket = async (): Promise<LiveBasket> => {
    if (basket && basket.status === 'active') return basket
    const started = await startBasket(token, businessId, branchId, tillId)
    setBasket(started)
    return started
  }

  const syncBasketLines = async (
    nextLines: Array<{ productId: string; quantity: number }>,
    nextDiscountMinor?: number,
  ) => {
    if (restricted || !branchId || !tillId) return
    setError(null)
    setBusy('update')
    try {
      const current = await ensureBasket()
      const updated = await updateBasket(token, businessId, current.id, current.version, {
        lines: nextLines,
        discountMinor: nextDiscountMinor ?? current.discountMinor,
        customerId:
          requestedCustomerId && current.customer?.id !== requestedCustomerId
            ? requestedCustomerId
            : undefined,
      })
      setBasket(updated)
      setDiscountInput(fromMinorUnits(updated.discountMinor, updated.currencyExponent))
      setTenderedInput(fromMinorUnits(updated.totalMinor, updated.currencyExponent))
      setSaleIdemKey(generateSalesIdempotencyKey('sale'))
    } catch (err) {
      setError(describeBasketError(err, productName))
    } finally {
      setBusy(null)
    }
  }

  const productName = (productId: string) =>
    products.find((p) => p.id === productId)?.name ||
    basket?.lines.find((l) => l.productId === productId)?.name ||
    'This product'

  /** Blocks adding past what is on hand; returns false (and explains) when blocked. */
  const canAddOneMore = (productId: string, currentQty: number) => {
    const prod = products.find((p) => p.id === productId)
    if (!prod) return true // not in the current search results: let the server decide
    const status = productStockStatus(prod, branchId)
    if (!status.sellable) {
      setError(`${prod.name}: ${status.hint}`)
      return false
    }
    if (currentQty + 1 > status.maxQty) {
      setError(`Only ${status.maxQty} ${prod.name} in stock.`)
      return false
    }
    return true
  }

  /** Forget the till's shift and basket; they reload for the newly selected till. */
  const resetTillSession = () => {
    setActiveShift(null)
    setBasket(null)
    setDiscountInput('0.00')
    setTenderedInput('')
    setPaymentRef('')
  }

  const handleBranchChange = (nextBranchId: string) => {
    if (nextBranchId === branchId) return
    setBranchId(nextBranchId)
    setProductsLoading(true)
    // The previous branch's tills, shift and basket do not apply here.
    setTills([])
    setTillId('')
    setTillsLoading(true)
    resetTillSession()
  }

  const handleTillChange = (nextTillId: string) => {
    if (nextTillId === tillId) return
    setTillId(nextTillId)
    resetTillSession()
  }

  const clearCustomer = async () => {
    const next = new URLSearchParams(searchParams)
    next.delete('customer')
    setSearchParams(next, { replace: true })
    if (!basket?.customer || basket.status !== 'active') return
    setBusy('update')
    setError(null)
    try {
      const updated = await updateBasket(token, businessId, basket.id, basket.version, {
        lines: basket.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        discountMinor: basket.discountMinor,
        customerId: null,
      })
      setBasket(updated)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to remove the customer.'))
    } finally {
      setBusy(null)
    }
  }

  const handleAddProduct = (productId: string) => {
    const existing = basket?.lines ?? []
    const found = existing.find((l) => l.productId === productId)
    if (!canAddOneMore(productId, found?.quantity ?? 0)) return
    const nextLines = found
      ? existing.map((l) =>
          l.productId === productId
            ? { productId: l.productId, quantity: l.quantity + 1 }
            : { productId: l.productId, quantity: l.quantity },
        )
      : [...existing.map((l) => ({ productId: l.productId, quantity: l.quantity })), { productId, quantity: 1 }]
    void syncBasketLines(nextLines)
  }

  const handleStepQty = (productId: string, delta: number) => {
    const existing = basket?.lines ?? []
    if (delta > 0) {
      const current = existing.find((l) => l.productId === productId)?.quantity ?? 0
      if (!canAddOneMore(productId, current)) return
    }
    const nextLines = existing
      .map((l) =>
        l.productId === productId
          ? { productId: l.productId, quantity: l.quantity + delta }
          : { productId: l.productId, quantity: l.quantity },
      )
      .filter((l) => l.quantity > 0)
    void syncBasketLines(nextLines)
  }

  const handleRemoveLine = (productId: string) => {
    const existing = basket?.lines ?? []
    // Emptying the basket through an update may need approval; use the void flow instead.
    if (existing.length <= 1) {
      setVoidOpen(true)
      return
    }
    void syncBasketLines(
      existing
        .filter((l) => l.productId !== productId)
        .map((l) => ({ productId: l.productId, quantity: l.quantity })),
    )
  }

  const handleApplyDiscount = () => {
    if (!basket) return
    const minor = toMinorUnits(discountInput, basket.currencyExponent)
    if (minor === null || minor < 0) {
      setError('Discount must be 0 or greater.')
      return
    }
    const currentLines = basket.lines.map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
    }))
    void syncBasketLines(currentLines, minor)
  }

  const handleQuote = async () => {
    if (!basket || busy) return
    setError(null)
    setBusy('quote')
    try {
      const quoted = await quoteBasket(token, businessId, basket.id)
      setBasket(quoted)
      setTenderedInput(fromMinorUnits(quoted.totalMinor, quoted.currencyExponent))
      setNotice('Basket quoted and total locked for 15 minutes.')
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to quote basket.'))
    } finally {
      setBusy(null)
    }
  }

  const handleRequestBasketApproval = async (kind: 'discount' | 'basket_void') => {
    if (!basket || busy) return
    setError(null)
    setBusy('approval')
    try {
      await createApprovalRequest(token, businessId, {
        branchId,
        kind,
        reason:
          kind === 'discount'
            ? `POS discount of ${formatMinorMoney(basket.discountMinor, basket.currency, basket.currencyExponent)}`
            : voidReason.trim() || 'Clear POS basket',
        expectedVersion: basket.version,
        target: { basketId: basket.id },
      })
      const fresh = await getCurrentBasket(token, businessId, branchId, tillId)
      setBasket(fresh)
      if (kind === 'discount') {
        setNotice('Discount approval requested. Ask a manager to approve it in Approvals.')
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to request manager approval.'))
    } finally {
      setBusy(null)
    }
  }

  const approvedDiscountId = useMemo(
    () =>
      basket?.approvals.find((a) => a.kind === 'discount' && a.status === 'approved')?.id || null,
    [basket],
  )
  const approvedVoidId = useMemo(
    () =>
      basket?.approvals.find((a) => a.kind === 'basket_void' && a.status === 'approved')?.id ||
      null,
    [basket],
  )

  const pendingVoidApproval = useMemo(
    () => basket?.approvals.find((a) => a.kind === 'basket_void' && a.status === 'pending') || null,
    [basket],
  )
  // Clearing waits for a manager when the basket needs it and no approval has come through.
  const voidBlocked = Boolean(basket?.voidApprovalRequired && !approvedVoidId)

  const refreshBasket = async () => {
    if (!branchId || !tillId) return
    try {
      const fresh = await getCurrentBasket(token, businessId, branchId, tillId)
      setBasket(fresh)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to refresh the basket.'))
    }
  }

  // While the Clear Basket window waits on a manager, check the basket every 10 seconds.
  const waitingForVoidApproval = voidOpen && Boolean(pendingVoidApproval) && !approvedVoidId
  useEffect(() => {
    if (!waitingForVoidApproval || !token || !businessId || !branchId || !tillId) return
    const controller = new AbortController()
    const timer = window.setInterval(() => {
      void getCurrentBasket(token, businessId, branchId, tillId, controller.signal)
        .then((fresh) => {
          if (!controller.signal.aborted) setBasket(fresh)
        })
        .catch(() => {
          // Keep waiting; the manual Check again button reports errors.
        })
    }, 10_000)
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [waitingForVoidApproval, token, businessId, branchId, tillId])

  const handleCompleteSale = async (e: FormEvent) => {
    e.preventDefault()
    if (!basket || !basket.quote || !currentShift || busy) return
    setError(null)

    const tenderedMinor = toMinorUnits(tenderedInput, basket.currencyExponent)
    if (tenderedMinor === null || tenderedMinor < basket.totalMinor) {
      setError('Amount tendered must be at least the basket total.')
      return
    }

    setBusy('complete')
    try {
      const sale = await completeSale(
        token,
        businessId,
        {
          basketId: basket.id,
          basketVersion: basket.version,
          quoteId: basket.quote.id,
          branchId,
          tillId,
          shiftId: currentShift.id,
          approvalRequestId: approvedDiscountId,
          payment: {
            method: paymentMethod,
            amountTenderedMinor: tenderedMinor,
            reference: paymentRef.trim() || null,
          },
        },
        saleIdemKey,
      )
      setCompletedSale(sale)
      setBasket(null)
      if (requestedCustomerId) {
        const next = new URLSearchParams(searchParams)
        next.delete('customer')
        setSearchParams(next, { replace: true })
      }
      setPaymentRef('')
      setDiscountInput('0.00')
      setSaleIdemKey(generateSalesIdempotencyKey('sale'))
      setNotice(`Sale ${sale.receiptNumber} completed!`)
      try {
        const rcpt = await getSaleReceipt(token, businessId, sale.id)
        setCompletedReceipt(rcpt)
      } catch {
        setCompletedReceipt(null)
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setSaleIdemKey(generateSalesIdempotencyKey('sale'))
      }
      setError(extractErrorMessage(err, 'Unable to complete sale.'))
    } finally {
      setBusy(null)
    }
  }

  const handleVoidSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!basket || busy || voidBlocked) return
    setError(null)
    setBusy('void')
    try {
      await voidBasket(token, businessId, basket.id, {
        reason: voidReason.trim() || null,
        approvalRequestId: approvedVoidId,
      })
      setBasket(null)
      setVoidOpen(false)
      setVoidReason('')
      setNotice('Basket cleared.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'APPROVAL_REQUIRED') {
        await refreshBasket()
        setError('A manager needs to approve clearing this basket first. Request approval in the Clear Basket window.')
      } else {
        setError(extractErrorMessage(err, 'Unable to clear basket.'))
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-divider bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchId}
            onChange={(e) => handleBranchChange(e.target.value)}
            aria-label="POS branch"
            className="h-9 rounded-lg border border-divider bg-app px-3 text-sm font-medium text-ink"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {tillsLoading ? (
            <span className="inline-flex h-9 items-center rounded-lg border border-divider bg-app px-3 text-xs text-ink-muted">
              Loading tills…
            </span>
          ) : tills.length > 0 ? (
            <select
              value={tillId}
              onChange={(e) => handleTillChange(e.target.value)}
              aria-label="POS till"
              className="h-9 rounded-lg border border-divider bg-app px-3 text-sm font-medium text-ink"
            >
              {tills.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.receiptPrefix})
                </option>
              ))}
            </select>
          ) : canManageTills ? (
            <Link
              to="/tills"
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              No till at this branch — Set up a till
            </Link>
          ) : (
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-xs font-semibold text-amber-900">
              No till at this branch — ask a manager to set one up
            </span>
          )}

          {!tillId ? null : currentShift ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-3 py-1 text-xs font-semibold text-emerald-800">
              Shift Open · {currentShift.till.name}
            </span>
          ) : (
            <Link
              to="/shifts"
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              No open shift on this till — Open Shift
            </Link>
          )}
        </div>

        <Link
          to="/sales"
          className="text-xs font-semibold text-primary hover:underline"
        >
          View Sales & Receipts →
        </Link>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. POS sales are disabled.
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Split Layout: Catalogue (left) + Basket (right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Product Catalogue */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setProductsLoading(true)
              }}
              placeholder="Search products by name, SKU, or barcode..."
              className="h-10 w-full rounded-xl border border-divider bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
            />
          </div>

          {productsLoading ? (
            <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
              Loading products...
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-xl border border-divider bg-surface p-10 text-center">
              {debouncedSearch ? (
                <p className="text-sm text-ink-muted">No products at this branch match “{debouncedSearch}”.</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-ink">No products</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {branches.find((b) => b.id === branchId)?.name || 'This branch'} has no products in stock yet. Add
                    opening stock to a product for this branch to sell it here.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {products.map((prod) => {
                const branchRow = prod.branches?.find((b) => b.branchId === branchId)
                const displayPrice = branchRow?.priceMinor ?? prod.defaultPriceMinor
                const stock = productStockStatus(prod, branchId)
                const unavailable = !stock.sellable
                return (
                  <button
                    key={prod.id}
                    type="button"
                    disabled={unavailable || restricted || !tillId || Boolean(busy)}
                    aria-disabled={unavailable || undefined}
                    title={unavailable ? stock.hint : undefined}
                    onClick={() => handleAddProduct(prod.id)}
                    className={`relative flex flex-col overflow-hidden rounded-xl border bg-surface text-left transition-all ${
                      unavailable
                        ? 'border-divider cursor-not-allowed'
                        : 'border-divider hover:border-primary hover:shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                    }`}
                  >
                    {unavailable && (
                      <span className="absolute left-2 top-2 z-10 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
                        {stock.label}
                      </span>
                    )}
                    <div className={`relative aspect-[4/3] w-full shrink-0 border-b border-divider bg-app ${unavailable ? 'opacity-50 grayscale' : ''}`}>
                      {prod.image?.thumbnailUrl || prod.image?.url ? (
                        <img
                          src={prod.image.thumbnailUrl || prod.image.url}
                          alt={prod.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-lg font-bold uppercase text-ink-muted/70">
                          {prod.name.trim().slice(0, 2) || '?'}
                        </div>
                      )}
                    </div>
                    <div className={`relative flex flex-1 flex-col justify-between p-3 ${unavailable ? 'opacity-60' : ''}`}>
                    <div>
                      <div className="font-semibold text-sm text-ink line-clamp-1">
                        {prod.name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {prod.sku ? `${prod.sku} · ` : ''}{prod.unit?.name || 'Each'}
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-sm font-bold tabular-nums text-primary">
                        {formatMinorMoney(displayPrice, currency, currencyExponent)}
                      </span>
                      {unavailable ? (
                        <span className="text-[11px] font-semibold text-rose-700">
                          {typeof branchRow?.onHand === 'number' ? `Stock: ${branchRow.onHand}` : stock.label}
                        </span>
                      ) : (
                        typeof branchRow?.onHand === 'number' && (
                          <span className="text-[11px] font-medium text-ink-muted">
                            Stock: {branchRow.onHand}
                          </span>
                        )
                      )}
                    </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Active Basket & Checkout */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-divider bg-surface p-4 space-y-4 sticky top-4">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCartIcon className="h-4.5 w-4.5 text-primary" />
                <h2 className="text-sm font-semibold text-ink">
                  Current Basket ({basket?.lines.length ?? 0})
                </h2>
              </div>
              {basket && basket.lines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setVoidOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {(basket?.customer || requestedCustomerId) && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-divider bg-app/50 px-3 py-2 text-xs">
                <span className="text-ink">
                  {basket?.customer ? (
                    <>
                      Customer: <strong>{basket.customer.name}</strong>
                      {basket.customer.phone ? ` · ${basket.customer.phone}` : ''}
                    </>
                  ) : (
                    'The selected customer is attached when you add the first item.'
                  )}
                </span>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void clearCustomer()}
                  className="font-semibold text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
            )}

            {!basket || basket.lines.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-muted">
                Tap any product on the left to add it to the basket.
              </div>
            ) : (
              <>
                <div className="max-h-72 overflow-y-auto overflow-x-hidden divide-y divide-divider">
                  {basket.lines.map((ln) => (
                    <div key={ln.productId} className="py-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink truncate">
                            {ln.name || ln.productId}
                          </div>
                          <div className="text-xs text-ink-muted">
                            {formatMinorMoney(ln.unitPriceMinor, basket.currency, basket.currencyExponent)} each
                            {ln.problem && (
                              <span className="ml-1.5 font-semibold text-rose-700">({ln.problem})</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => handleRemoveLine(ln.productId)}
                          aria-label={`Remove ${ln.name || 'item'} from basket`}
                          title="Remove from basket"
                          className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-md text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() => handleStepQty(ln.productId, -1)}
                            aria-label={`Decrease ${ln.name || 'item'} quantity`}
                            className="h-7 w-7 rounded-md border border-divider bg-app text-sm font-bold text-ink cursor-pointer"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums text-ink">
                            {ln.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() => handleStepQty(ln.productId, 1)}
                            aria-label={`Increase ${ln.name || 'item'} quantity`}
                            className="h-7 w-7 rounded-md border border-divider bg-app text-sm font-bold text-ink cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-ink">
                          {formatMinorMoney(ln.totalMinor, basket.currency, basket.currencyExponent)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Discount */}
                <div className="flex items-end gap-2 border-t border-divider pt-3">
                  <div className="flex-1">
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      Basket Discount ({basket.currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={basket.currencyExponent === 0 ? 1 : 0.01}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="h-9 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={handleApplyDiscount}
                    className="h-9 rounded-lg border border-divider bg-app px-3 text-xs font-semibold text-ink hover:border-primary cursor-pointer"
                  >
                    Apply
                  </button>
                </div>

                {basket.discountApprovalRequired && !approvedDiscountId && (
                  <Alert variant="warning">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span>Discount requires manager approval before sale.</span>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void handleRequestBasketApproval('discount')}
                        className="rounded-md bg-primary px-2.5 py-1 font-semibold text-on-primary cursor-pointer"
                      >
                        Request Approval
                      </button>
                    </div>
                  </Alert>
                )}

                {/* Totals */}
                <div className="rounded-lg bg-app p-3 space-y-1 text-xs">
                  <div className="flex justify-between text-ink-muted">
                    <span>Subtotal</span>
                    <span className="tabular-nums">
                      {formatMinorMoney(basket.subtotalMinor, basket.currency, basket.currencyExponent)}
                    </span>
                  </div>
                  {basket.discountMinor > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Discount</span>
                      <span className="tabular-nums">
                        -{formatMinorMoney(basket.discountMinor, basket.currency, basket.currencyExponent)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-ink-muted">
                    <span>
                      {basket.tax.label} ({(basket.tax.rateBasisPoints / 100).toFixed(2)}%)
                    </span>
                    <span className="tabular-nums">
                      {formatMinorMoney(basket.taxMinor, basket.currency, basket.currencyExponent)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-divider pt-1.5 text-base font-bold text-ink">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatMinorMoney(basket.totalMinor, basket.currency, basket.currencyExponent)}
                    </span>
                  </div>
                </div>

                {/* Quote & Pay */}
                {!basket.quote ? (
                  <button
                    type="button"
                    disabled={Boolean(busy) || restricted}
                    onClick={() => void handleQuote()}
                    className="w-full h-10 rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {busy === 'quote' ? 'Quoting basket...' : 'Quote & Lock Total'}
                  </button>
                ) : (
                  <form onSubmit={handleCompleteSale} className="space-y-3 border-t border-divider pt-3">
                    <div className="text-xs font-medium text-emerald-700">
                      Quote locked (expires {new Date(basket.quote.expiresAt).toLocaleTimeString()})
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(['cash', 'mobile_money', 'card'] as LivePaymentMethod[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`h-9 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            paymentMethod === m
                              ? 'bg-primary text-on-primary'
                              : 'border border-divider bg-app text-ink'
                          }`}
                        >
                          {m.replace('_', ' ')}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-medium text-ink-muted mb-1">
                          Tendered ({basket.currency}) *
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={basket.currencyExponent === 0 ? 1 : 0.01}
                          required
                          value={tenderedInput}
                          onChange={(e) => setTenderedInput(e.target.value)}
                          className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                        />
                      </div>
                      {paymentMethod !== 'cash' && (
                        <div>
                          <label className="block text-[11px] font-medium text-ink-muted mb-1">
                            Payment Reference
                          </label>
                          <input
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder="e.g. MP261212"
                            className="h-9.5 w-full rounded-lg border border-divider bg-app px-2.5 text-sm text-ink"
                          />
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={Boolean(busy) || !currentShift || restricted}
                      className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircleIcon className="h-4 w-4" />
                      <span>
                        {busy === 'complete'
                          ? 'Completing Sale...'
                          : !currentShift
                            ? 'Open a Shift First'
                            : 'Complete Sale'}
                      </span>
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Void Basket Modal */}
      {voidOpen && basket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Clear basket"
        >
          <form
            onSubmit={handleVoidSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold text-ink">Clear Active Basket</h3>
              <button
                type="button"
                onClick={() => setVoidOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            {voidBlocked && !pendingVoidApproval && (
              <Alert variant="warning">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span>A manager must approve clearing this basket. Add a reason, then request approval.</span>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleRequestBasketApproval('basket_void')}
                    className="shrink-0 rounded-md bg-primary px-2.5 py-1 font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                  >
                    {busy === 'approval' ? 'Requesting…' : 'Request approval'}
                  </button>
                </div>
              </Alert>
            )}
            {voidBlocked && pendingVoidApproval && (
              <Alert variant="info">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span>
                    Waiting for a manager to approve this in <strong>Approvals</strong>. You can clear the basket
                    once it is approved.
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void refreshBasket()}
                    className="shrink-0 rounded-md border border-divider bg-surface px-2.5 py-1 font-semibold text-ink disabled:opacity-50 cursor-pointer"
                  >
                    Check again
                  </button>
                </div>
              </Alert>
            )}
            {basket.voidApprovalRequired && approvedVoidId && (
              <Alert variant="success">A manager approved this. You can clear the basket now.</Alert>
            )}
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Reason (optional)
              </label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Customer changed mind"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidOpen(false)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
              >
                Keep Basket
              </button>
              <button
                type="submit"
                disabled={Boolean(busy) || voidBlocked}
                title={voidBlocked ? 'Waiting for manager approval' : undefined}
                className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy === 'void' ? 'Clearing...' : 'Clear Basket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Completed Sale Modal */}
      {completedSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sale completed"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-emerald-700">Sale Completed</h3>
                <p className="text-xs text-ink-muted">Receipt {completedSale.receiptNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompletedSale(null)
                  setCompletedReceipt(null)
                }}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg bg-app p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-ink-muted">Total</span>
                <span className="font-bold text-ink">
                  {formatMinorMoney(
                    completedSale.totalMinor,
                    completedSale.currency,
                    completedSale.currencyExponent,
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Tendered ({completedSale.payment.method})</span>
                <span className="text-ink">
                  {formatMinorMoney(
                    completedSale.payment.amountTenderedMinor,
                    completedSale.currency,
                    completedSale.currencyExponent,
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Change</span>
                <span className="font-semibold text-emerald-700">
                  {formatMinorMoney(
                    completedSale.payment.changeMinor,
                    completedSale.currency,
                    completedSale.currencyExponent,
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {completedReceipt && (
                <button
                  type="button"
                  onClick={() => printReceiptHtml(completedReceipt)}
                  className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-semibold text-ink cursor-pointer"
                >
                  <PrinterIcon className="h-3.5 w-3.5" />
                  <span>Print Receipt</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCompletedSale(null)
                  setCompletedReceipt(null)
                }}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
              >
                New Sale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
