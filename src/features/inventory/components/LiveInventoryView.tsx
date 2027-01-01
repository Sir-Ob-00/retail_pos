import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  formatMinorMoney,
  listCategories,
  type LiveCategory,
} from '../../catalogue/api/catalogueApi'
import {
  getInventoryAlerts,
  getInventoryMovement,
  LIVE_MOVEMENT_TYPES,
  listGoodsReceipts,
  listInventoryBalances,
  listInventoryMovements,
  type LiveGoodsReceipt,
  type LiveInventoryAlerts,
  type LiveMovementType,
  type LiveReceiptStatus,
  type LiveStockBalance,
  type LiveStockMovement,
  type LiveStockState,
  type LiveStockStateFilter,
} from '../api/inventoryApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  BoxesIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from '../../../shared/ui/icons'

type InventoryTab = 'balances' | 'alerts' | 'movements' | 'receipts'

function parseTab(raw: string | null): InventoryTab {
  if (raw === 'alerts' || raw === 'movements' || raw === 'receipts') return raw
  return 'balances'
}

function stockStateTone(state: LiveStockState): string {
  switch (state) {
    case 'negative':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    case 'low':
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    case 'uninitialized':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'ok':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    default:
      return 'bg-app text-ink-muted border border-divider'
  }
}

function stockStateLabel(state: LiveStockState): string {
  switch (state) {
    case 'negative':
      return 'Negative'
    case 'low':
      return 'Low stock'
    case 'uninitialized':
      return 'Uninitialized'
    case 'ok':
      return 'Healthy'
    default:
      return 'Untracked'
  }
}

function movementTypeTone(type: LiveMovementType): string {
  switch (type) {
    case 'receipt':
    case 'opening':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'sale':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'refund':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'transfer_in':
    case 'transfer_out':
      return 'bg-violet-50 text-violet-800 border border-violet-200/80'
    default:
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  }
}

function formatMovementType(type: LiveMovementType): string {
  return type.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function receiptStatusTone(status: LiveReceiptStatus): string {
  if (status === 'posted') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'cancelled') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  return 'bg-amber-50 text-amber-900 border border-amber-200/80'
}

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LiveInventoryView() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const [searchParams, setSearchParams] = useSearchParams()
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
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canReceive =
    !restricted &&
    (capabilities.includes('inventory.receive') ||
      capabilities.includes('inventory.write') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'sales_person' ||
      role === 'stockkeeper' ||
      role === 'platform_operator')

  const activeTab = parseTab(searchParams.get('tab'))
  const urlBranchId = searchParams.get('branchId') || ''
  const urlProductId = searchParams.get('productId') || ''

  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Shared filter state
  const [branchId, setBranchId] = useState<string>(urlBranchId)
  const [categories, setCategories] = useState<LiveCategory[]>([])

  // Balances tab state
  const [categoryId, setCategoryId] = useState('')
  const [stockState, setStockState] = useState<'' | LiveStockStateFilter>('')
  const [productStatus, setProductStatus] = useState<'active' | 'retired' | 'all'>('active')
  const [balanceSearch, setBalanceSearch] = useState('')
  const [debouncedBalanceSearch, setDebouncedBalanceSearch] = useState('')
  const [balances, setBalances] = useState<LiveStockBalance[]>([])
  const [balancesCursor, setBalancesCursor] = useState<string | null>(null)
  const [balancesHasMore, setBalancesHasMore] = useState(false)
  const [balancesLoading, setBalancesLoading] = useState(true)
  const [balancesLoadingMore, setBalancesLoadingMore] = useState(false)
  const [balancesError, setBalancesError] = useState<string | null>(null)

  // Alerts tab state
  const [alertsData, setAlertsData] = useState<LiveInventoryAlerts | null>(null)
  const [alertsLoading, setAlertsLoading] = useState(false)
  const [alertsError, setAlertsError] = useState<string | null>(null)

  // Movements tab state
  const [movementType, setMovementType] = useState<'' | LiveMovementType>('')
  const [movementDateFrom, setMovementDateFrom] = useState('')
  const [movementDateTo, setMovementDateTo] = useState('')
  const [movements, setMovements] = useState<LiveStockMovement[]>([])
  const [movementsCursor, setMovementsCursor] = useState<string | null>(null)
  const [movementsHasMore, setMovementsHasMore] = useState(false)
  const [movementsLoading, setMovementsLoading] = useState(false)
  const [movementsLoadingMore, setMovementsLoadingMore] = useState(false)
  const [movementsError, setMovementsError] = useState<string | null>(null)

  // Movement detail drawer
  const [inspectedMovement, setInspectedMovement] = useState<LiveStockMovement | null>(null)
  const [inspectLoading, setInspectLoading] = useState(false)
  const [inspectError, setInspectError] = useState<string | null>(null)

  // Receipts tab state
  const [receiptStatus, setReceiptStatus] = useState<'' | LiveReceiptStatus>('')
  const [receiptSearch, setReceiptSearch] = useState('')
  const [debouncedReceiptSearch, setDebouncedReceiptSearch] = useState('')
  const [receiptDateFrom, setReceiptDateFrom] = useState('')
  const [receiptDateTo, setReceiptDateTo] = useState('')
  const [receipts, setReceipts] = useState<LiveGoodsReceipt[]>([])
  const [receiptsCursor, setReceiptsCursor] = useState<string | null>(null)
  const [receiptsHasMore, setReceiptsHasMore] = useState(false)
  const [receiptsLoading, setReceiptsLoading] = useState(false)
  const [receiptsLoadingMore, setReceiptsLoadingMore] = useState(false)
  const [receiptsError, setReceiptsError] = useState<string | null>(null)

  // Debounce balance search
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedBalanceSearch(balanceSearch.trim()), 280)
    return () => window.clearTimeout(t)
  }, [balanceSearch])

  // Debounce receipt search
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedReceiptSearch(receiptSearch.trim()), 280)
    return () => window.clearTimeout(t)
  }, [receiptSearch])

  // Load categories for balance filter
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listCategories(token, businessId, {
          status: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (!controller.signal.aborted) setCategories(res.categories)
      } catch {
        // Non-critical filter lookup
      }
    })()
    return () => controller.abort()
  }, [token, businessId])

  // Load Balances when Balances tab active
  useEffect(() => {
    if (activeTab !== 'balances' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryBalances(token, businessId, {
          branchId: branchId || undefined,
          categoryId: categoryId || undefined,
          state: stockState || undefined,
          productStatus,
          search: debouncedBalanceSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setBalances(res.balances)
        setBalancesCursor(res.nextCursor)
        setBalancesHasMore(res.hasMore)
        setBalancesError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setBalancesError(extractErrorMessage(err, 'Unable to load stock balances.'))
        }
      } finally {
        if (!controller.signal.aborted) setBalancesLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    categoryId,
    stockState,
    productStatus,
    debouncedBalanceSearch,
    refreshTick,
  ])

  // Load Alerts (always fetch on Alerts tab, and also once on mount for badge count)
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const data = await getInventoryAlerts(
          token,
          businessId,
          branchId || undefined,
          controller.signal,
        )
        if (controller.signal.aborted) return
        setAlertsData(data)
        setAlertsError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setAlertsError(extractErrorMessage(err, 'Unable to load stock alerts.'))
        }
      } finally {
        if (!controller.signal.aborted) setAlertsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, activeTab, refreshTick])

  // Load Movements when Movements tab active
  useEffect(() => {
    if (activeTab !== 'movements' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryMovements(token, businessId, {
          branchId: branchId || undefined,
          productId: urlProductId || undefined,
          type: movementType || undefined,
          dateFrom: movementDateFrom || undefined,
          dateTo: movementDateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setMovements(res.movements)
        setMovementsCursor(res.nextCursor)
        setMovementsHasMore(res.hasMore)
        setMovementsError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setMovementsError(extractErrorMessage(err, 'Unable to load stock movements.'))
        }
      } finally {
        if (!controller.signal.aborted) setMovementsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    urlProductId,
    movementType,
    movementDateFrom,
    movementDateTo,
    refreshTick,
  ])

  // Load Receipts when Receipts tab active
  useEffect(() => {
    if (activeTab !== 'receipts' || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listGoodsReceipts(token, businessId, {
          branchId: branchId || undefined,
          status: receiptStatus || undefined,
          search: debouncedReceiptSearch || undefined,
          dateFrom: receiptDateFrom || undefined,
          dateTo: receiptDateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setReceipts(res.receipts)
        setReceiptsCursor(res.nextCursor)
        setReceiptsHasMore(res.hasMore)
        setReceiptsError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setReceiptsError(extractErrorMessage(err, 'Unable to load goods received notes.'))
        }
      } finally {
        if (!controller.signal.aborted) setReceiptsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    activeTab,
    token,
    businessId,
    branchId,
    receiptStatus,
    debouncedReceiptSearch,
    receiptDateFrom,
    receiptDateTo,
    refreshTick,
  ])

  const switchTab = (tab: InventoryTab) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    if (tab !== 'movements') next.delete('productId')
    setSearchParams(next, { replace: true })
    if (tab === 'balances') setBalancesLoading(true)
    if (tab === 'alerts') setAlertsLoading(true)
    if (tab === 'movements') setMovementsLoading(true)
    if (tab === 'receipts') setReceiptsLoading(true)
  }

  const handleBranchChange = (nextBranch: string) => {
    setBranchId(nextBranch)
    const next = new URLSearchParams(searchParams)
    if (nextBranch) next.set('branchId', nextBranch)
    else next.delete('branchId')
    setSearchParams(next, { replace: true })
    if (activeTab === 'balances') setBalancesLoading(true)
    if (activeTab === 'alerts') setAlertsLoading(true)
    if (activeTab === 'movements') setMovementsLoading(true)
    if (activeTab === 'receipts') setReceiptsLoading(true)
  }

  const handleRefresh = () => {
    if (activeTab === 'balances') setBalancesLoading(true)
    if (activeTab === 'alerts') setAlertsLoading(true)
    if (activeTab === 'movements') setMovementsLoading(true)
    if (activeTab === 'receipts') setReceiptsLoading(true)
    setRefreshTick((n) => n + 1)
  }

  const handleLoadMoreBalances = async () => {
    if (!balancesHasMore || !balancesCursor || balancesLoadingMore) return
    setBalancesLoadingMore(true)
    try {
      const res = await listInventoryBalances(token, businessId, {
        branchId: branchId || undefined,
        categoryId: categoryId || undefined,
        state: stockState || undefined,
        productStatus,
        search: debouncedBalanceSearch || undefined,
        cursor: balancesCursor,
        limit: 25,
      })
      setBalances((prev) => [...prev, ...res.balances])
      setBalancesCursor(res.nextCursor)
      setBalancesHasMore(res.hasMore)
    } catch (err) {
      setBalancesError(extractErrorMessage(err, 'Unable to load more balances.'))
    } finally {
      setBalancesLoadingMore(false)
    }
  }

  const handleLoadMoreMovements = async () => {
    if (!movementsHasMore || !movementsCursor || movementsLoadingMore) return
    setMovementsLoadingMore(true)
    try {
      const res = await listInventoryMovements(token, businessId, {
        branchId: branchId || undefined,
        productId: urlProductId || undefined,
        type: movementType || undefined,
        dateFrom: movementDateFrom || undefined,
        dateTo: movementDateTo || undefined,
        cursor: movementsCursor,
        limit: 25,
      })
      setMovements((prev) => [...prev, ...res.movements])
      setMovementsCursor(res.nextCursor)
      setMovementsHasMore(res.hasMore)
    } catch (err) {
      setMovementsError(extractErrorMessage(err, 'Unable to load more movements.'))
    } finally {
      setMovementsLoadingMore(false)
    }
  }

  const handleLoadMoreReceipts = async () => {
    if (!receiptsHasMore || !receiptsCursor || receiptsLoadingMore) return
    setReceiptsLoadingMore(true)
    try {
      const res = await listGoodsReceipts(token, businessId, {
        branchId: branchId || undefined,
        status: receiptStatus || undefined,
        search: debouncedReceiptSearch || undefined,
        dateFrom: receiptDateFrom || undefined,
        dateTo: receiptDateTo || undefined,
        cursor: receiptsCursor,
        limit: 25,
      })
      setReceipts((prev) => [...prev, ...res.receipts])
      setReceiptsCursor(res.nextCursor)
      setReceiptsHasMore(res.hasMore)
    } catch (err) {
      setReceiptsError(extractErrorMessage(err, 'Unable to load more receipts.'))
    } finally {
      setReceiptsLoadingMore(false)
    }
  }

  const handleInspectMovement = async (movementId: string) => {
    setInspectLoading(true)
    setInspectError(null)
    try {
      const detail = await getInventoryMovement(token, businessId, movementId)
      setInspectedMovement(detail)
    } catch (err) {
      setInspectError(extractErrorMessage(err, 'Unable to load movement details.'))
    } finally {
      setInspectLoading(false)
    }
  }

  const totalAlertCount =
    (alertsData?.counts.negative ?? 0) + (alertsData?.counts.lowStock ?? 0)

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Inventory</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Live stock balances, low/negative stock alerts, movement ledger, and goods received notes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app transition-colors cursor-pointer"
          >
            Refresh
          </button>
          {canReceive && (
            <Link
              to={branchId ? `/inventory/receive?branchId=${encodeURIComponent(branchId)}` : '/inventory/receive'}
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 transition-opacity"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Receive Delivery</span>
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      {restricted && (
        <Alert variant="warning">
          This business is currently in read-only mode due to subscription status. You can inspect balances, alerts, and history, but creating or posting goods receipts is disabled.
        </Alert>
      )}

      {/* Tabs + Shared Branch Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'balances', label: 'Stock Balances' },
              { id: 'alerts', label: 'Stock Alerts', badge: totalAlertCount },
              { id: 'movements', label: 'Movement Ledger' },
              { id: 'receipts', label: 'Goods Received' },
            ] as Array<{ id: InventoryTab; label: string; badge?: number }>
          ).map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface text-ink-muted hover:text-ink border border-divider'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                      active
                        ? 'bg-white/20 text-on-primary'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="inv-branch-select" className="text-xs font-medium text-ink-muted">
            Branch
          </label>
          <select
            id="inv-branch-select"
            value={branchId}
            onChange={(e) => handleBranchChange(e.target.value)}
            className="h-9 rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          >
            <option value="">All permitted branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── TAB 1: BALANCES ───────────────────────────────────────────────── */}
      {activeTab === 'balances' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={balanceSearch}
                onChange={(e) => {
                  setBalanceSearch(e.target.value)
                  setBalancesLoading(true)
                }}
                placeholder="Search product, SKU, barcode..."
                className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                setBalancesLoading(true)
              }}
              aria-label="Filter by category"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={stockState}
              onChange={(e) => {
                setStockState(e.target.value as '' | LiveStockStateFilter)
                setBalancesLoading(true)
              }}
              aria-label="Filter by stock state"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All stock states</option>
              <option value="negative">Negative</option>
              <option value="low">Low stock</option>
              <option value="uninitialized">Uninitialized</option>
              <option value="ok">Healthy (OK)</option>
            </select>

            <select
              value={productStatus}
              onChange={(e) => {
                setProductStatus(e.target.value as 'active' | 'retired' | 'all')
                setBalancesLoading(true)
              }}
              aria-label="Filter by product status"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="active">Active products</option>
              <option value="retired">Retired products</option>
              <option value="all">All products</option>
            </select>
          </div>

          {balancesError && <Alert variant="danger">{balancesError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Reorder Level</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {balancesLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        Loading stock balances...
                      </td>
                    </tr>
                  ) : balances.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        No stock balances match your filters.
                      </td>
                    </tr>
                  ) : (
                    balances.map((row) => (
                      <tr key={row.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{row.product.name}</div>
                          <div className="text-xs text-ink-muted">
                            {row.product.sku ? `${row.product.sku} · ` : ''}{row.product.unitName}
                            {row.product.status === 'retired' ? ' · Retired' : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink">{row.branch.name}</td>
                        <td className="px-4 py-3 text-ink-muted">
                          {row.product.category?.name || 'Uncategorized'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {row.onHand}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                          {row.reorderThreshold}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${stockStateTone(row.stockState)}`}
                          >
                            {stockStateLabel(row.stockState)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted">
                          {formatDateTime(row.updatedAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/inventory/balances/${encodeURIComponent(row.id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary transition-colors"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {balancesHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={balancesLoadingMore}
                  onClick={handleLoadMoreBalances}
                  className="inline-flex items-center justify-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {balancesLoadingMore ? 'Loading more...' : 'Load more balances'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: ALERTS ─────────────────────────────────────────────────── */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          {alertsError && <Alert variant="danger">{alertsError}</Alert>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-rose-800">
                Negative Stock
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-rose-900">
                {alertsData?.counts.negative ?? 0}
              </div>
              <p className="mt-0.5 text-xs text-rose-700">
                Stock balances below zero that need immediate reconciliation or receipt.
              </p>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                Low Stock
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-amber-950">
                {alertsData?.counts.lowStock ?? 0}
              </div>
              <p className="mt-0.5 text-xs text-amber-800">
                Initialized balances at or below their branch reorder threshold.
              </p>
            </div>
          </div>

          {alertsLoading ? (
            <div className="rounded-xl border border-divider bg-surface p-8 text-center text-sm text-ink-muted">
              Loading stock alerts...
            </div>
          ) : (
            <>
              {/* Negative Stock Section */}
              <div className="rounded-xl border border-divider bg-surface overflow-hidden">
                <div className="border-b border-divider bg-rose-50/60 px-4 py-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-rose-900">
                    Negative Stock ({alertsData?.negative.length ?? 0})
                  </h2>
                </div>
                {!alertsData || alertsData.negative.length === 0 ? (
                  <div className="px-4 py-6 text-sm text-ink-muted">
                    No negative stock items right now.
                  </div>
                ) : (
                  <div className="divide-y divide-divider">
                    {alertsData.negative.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-app/40"
                      >
                        <div>
                          <div className="font-medium text-ink">{row.product.name}</div>
                          <div className="text-xs text-ink-muted">
                            {row.product.sku ? `${row.product.sku} · ` : ''}{row.branch.name}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold tabular-nums text-rose-700">
                            {row.onHand} {row.product.unitName}
                          </span>
                          <Link
                            to={`/inventory/balances/${encodeURIComponent(row.id)}`}
                            className="rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary"
                          >
                            Inspect
                          </Link>
                          {canReceive && (
                            <Link
                              to={`/inventory/receive?branchId=${encodeURIComponent(row.branch.id)}&productId=${encodeURIComponent(row.product.id)}`}
                              className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary hover:opacity-95"
                            >
                              Receive
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Low Stock Section */}
              <div className="rounded-xl border border-divider bg-surface overflow-hidden">
                <div className="border-b border-divider bg-amber-50/60 px-4 py-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-amber-950">
                    Low Stock ({alertsData?.lowStock.length ?? 0})
                  </h2>
                </div>
                {!alertsData || alertsData.lowStock.length === 0 ? (
                  <div className="px-4 py-6 text-sm text-ink-muted">
                    No low stock alerts right now.
                  </div>
                ) : (
                  <div className="divide-y divide-divider">
                    {alertsData.lowStock.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-app/40"
                      >
                        <div>
                          <div className="font-medium text-ink">{row.product.name}</div>
                          <div className="text-xs text-ink-muted">
                            {row.product.sku ? `${row.product.sku} · ` : ''}{row.branch.name} · Reorder at {row.reorderThreshold}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold tabular-nums text-amber-900">
                            {row.onHand} {row.product.unitName}
                          </span>
                          <Link
                            to={`/inventory/balances/${encodeURIComponent(row.id)}`}
                            className="rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary"
                          >
                            Inspect
                          </Link>
                          {canReceive && (
                            <Link
                              to={`/inventory/receive?branchId=${encodeURIComponent(row.branch.id)}&productId=${encodeURIComponent(row.product.id)}`}
                              className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary hover:opacity-95"
                            >
                              Receive
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── TAB 3: MOVEMENT LEDGER ────────────────────────────────────────── */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
            <select
              value={movementType}
              onChange={(e) => {
                setMovementType(e.target.value as '' | LiveMovementType)
                setMovementsLoading(true)
              }}
              aria-label="Filter by movement type"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All movement types</option>
              {LIVE_MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatMovementType(t)}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={movementDateFrom}
              onChange={(e) => {
                setMovementDateFrom(e.target.value)
                setMovementsLoading(true)
              }}
              aria-label="Date from"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />

            <input
              type="date"
              value={movementDateTo}
              onChange={(e) => {
                setMovementDateTo(e.target.value)
                setMovementsLoading(true)
              }}
              aria-label="Date to"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              {urlProductId && (
                <button
                  type="button"
                  onClick={() => {
                    const next = new URLSearchParams(searchParams)
                    next.delete('productId')
                    setSearchParams(next, { replace: true })
                    setMovementsLoading(true)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary cursor-pointer"
                >
                  <span>Product filter active</span>
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
              {(movementType || movementDateFrom || movementDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setMovementType('')
                    setMovementDateFrom('')
                    setMovementDateTo('')
                    setMovementsLoading(true)
                  }}
                  className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {movementsError && <Alert variant="danger">{movementsError}</Alert>}
          {inspectError && (
            <Alert variant="danger" onDismiss={() => setInspectError(null)}>
              {inspectError}
            </Alert>
          )}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Occurred</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Balance After</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {movementsLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        Loading movement ledger...
                      </td>
                    </tr>
                  ) : movements.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        No stock movements found for these filters.
                      </td>
                    </tr>
                  ) : (
                    movements.map((mv) => (
                      <tr key={mv.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                          {formatDateTime(mv.occurredAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{mv.product.name}</div>
                          <div className="text-xs text-ink-muted">{mv.product.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-ink">{mv.branch.name}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${movementTypeTone(mv.type)}`}
                          >
                            {formatMovementType(mv.type)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            mv.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">
                          {mv.balanceAfter}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted">
                          {mv.reference || '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={inspectLoading}
                            onClick={() => void handleInspectMovement(mv.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {movementsHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={movementsLoadingMore}
                  onClick={handleLoadMoreMovements}
                  className="inline-flex items-center justify-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {movementsLoadingMore ? 'Loading more...' : 'Load more movements'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: GOODS RECEIVED (GRNs) ──────────────────────────────────── */}
      {activeTab === 'receipts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-surface border border-divider rounded-xl p-3.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={receiptSearch}
                onChange={(e) => {
                  setReceiptSearch(e.target.value)
                  setReceiptsLoading(true)
                }}
                placeholder="Search GRN ref, supplier, waybill..."
                className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={receiptStatus}
              onChange={(e) => {
                setReceiptStatus(e.target.value as '' | LiveReceiptStatus)
                setReceiptsLoading(true)
              }}
              aria-label="Filter by receipt status"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="posted">Posted</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <input
              type="date"
              value={receiptDateFrom}
              onChange={(e) => {
                setReceiptDateFrom(e.target.value)
                setReceiptsLoading(true)
              }}
              aria-label="Received date from"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />

            <input
              type="date"
              value={receiptDateTo}
              onChange={(e) => {
                setReceiptDateTo(e.target.value)
                setReceiptsLoading(true)
              }}
              aria-label="Received date to"
              className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          {receiptsError && <Alert variant="danger">{receiptsError}</Alert>}

          <div className="overflow-hidden rounded-xl border border-divider bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Received</th>
                    <th className="px-4 py-3 text-right">Lines</th>
                    <th className="px-4 py-3 text-right">Total Cost</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {receiptsLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        Loading goods received notes...
                      </td>
                    </tr>
                  ) : receipts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                        <div className="flex flex-col items-center gap-2">
                          <BoxesIcon className="h-6 w-6 text-ink-muted/60" />
                          <span>No goods received notes match your filters.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    receipts.map((grn) => (
                      <tr key={grn.id} className="hover:bg-app/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{grn.reference}</div>
                          {grn.deliveryReference && (
                            <div className="text-xs text-ink-muted">
                              Waybill: {grn.deliveryReference}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{grn.supplierName}</div>
                          {grn.supplierReference && (
                            <div className="text-xs text-ink-muted">
                              Inv: {grn.supplierReference}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ink">{grn.branch.name}</td>
                        <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                          {formatDateTime(grn.receivedAt)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">
                          {grn.lineCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {formatMinorMoney(grn.totalCostMinor, currency, currencyExponent)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${receiptStatusTone(grn.status)}`}
                          >
                            {grn.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/inventory/deliveries/${encodeURIComponent(grn.id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary transition-colors"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {receiptsHasMore && (
              <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
                <button
                  type="button"
                  disabled={receiptsLoadingMore}
                  onClick={handleLoadMoreReceipts}
                  className="inline-flex items-center justify-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {receiptsLoadingMore ? 'Loading more...' : 'Load more receipts'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Movement Detail Modal */}
      {inspectedMovement && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Stock movement details"
        >
          <div className="w-full max-w-lg rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">Stock Movement</h3>
                <p className="text-xs text-ink-muted font-mono">{inspectedMovement.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMovement(null)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-app hover:text-ink cursor-pointer"
                aria-label="Close"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-app p-3">
                <div className="text-xs text-ink-muted">Product</div>
                <div className="font-medium text-ink">{inspectedMovement.product.name}</div>
                <div className="text-xs text-ink-muted">{inspectedMovement.product.sku}</div>
              </div>
              <div className="rounded-lg bg-app p-3">
                <div className="text-xs text-ink-muted">Branch</div>
                <div className="font-medium text-ink">{inspectedMovement.branch.name}</div>
                <div className="text-xs text-ink-muted">Rev #{inspectedMovement.revision}</div>
              </div>
              <div className="rounded-lg bg-app p-3">
                <div className="text-xs text-ink-muted">Quantity Change</div>
                <div
                  className={`text-base font-bold tabular-nums ${
                    inspectedMovement.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {inspectedMovement.quantity > 0
                    ? `+${inspectedMovement.quantity}`
                    : inspectedMovement.quantity}
                </div>
                <div className="text-xs text-ink-muted">
                  Balance after: {inspectedMovement.balanceAfter}
                </div>
              </div>
              <div className="rounded-lg bg-app p-3">
                <div className="text-xs text-ink-muted">Unit Cost</div>
                <div className="font-semibold tabular-nums text-ink">
                  {inspectedMovement.unitCostMinor !== null
                    ? formatMinorMoney(
                        inspectedMovement.unitCostMinor,
                        currency,
                        currencyExponent,
                      )
                    : '—'}
                </div>
                <div className="text-xs text-ink-muted capitalize">
                  {formatMovementType(inspectedMovement.type)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-divider p-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Reference</span>
                <span className="font-medium text-ink">{inspectedMovement.reference || '—'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Source</span>
                <span className="font-mono text-ink">
                  {inspectedMovement.source.type} ({inspectedMovement.source.id})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Actor</span>
                <span className="text-ink">{inspectedMovement.actor?.name || 'System'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Occurred At</span>
                <span className="text-ink">{formatDateTime(inspectedMovement.occurredAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Posted At</span>
                <span className="text-ink">{formatDateTime(inspectedMovement.postedAt)}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              {inspectedMovement.source.type === 'goods_receipt' && (
                <Link
                  to={`/inventory/deliveries/${encodeURIComponent(inspectedMovement.source.id)}`}
                  className="rounded-lg border border-divider bg-app px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary"
                >
                  Open Goods Receipt
                </Link>
              )}
              <button
                type="button"
                onClick={() => setInspectedMovement(null)}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
