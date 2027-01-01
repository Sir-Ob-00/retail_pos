import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listInventoryBalances,
  type LiveStockBalance,
} from '../api/inventoryApi'
import {
  createStockDocument,
  listStockDocuments,
  type LiveStockDocument,
  type LiveStockDocumentKind,
  type LiveStockDocumentStatus,
} from '../api/stockDocumentsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, PlusIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'

function statusTone(status: LiveStockDocumentStatus): string {
  switch (status) {
    case 'posted':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'approved':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'in_review':
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    case 'cancelled':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    default:
      return 'bg-app text-ink-muted border border-divider'
  }
}

function formatStatus(status: LiveStockDocumentStatus): string {
  return status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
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

function extractInvalidStockLines(err: unknown): string[] {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== 'object') return []
  const details = err.details as Record<string, unknown>
  if (!Array.isArray(details.lines)) return []
  return details.lines
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const rec = item as Record<string, unknown>
      const pid = typeof rec.productId === 'string' ? rec.productId : 'Product'
      const reason = typeof rec.reason === 'string' ? rec.reason.replace(/_/g, ' ') : 'invalid'
      return `${pid}: ${reason}`
    })
    .filter((v): v is string => Boolean(v))
}

export function LiveStockDocumentsView() {
  const navigate = useNavigate()
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const [searchParams] = useSearchParams()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canCount =
    !restricted &&
    (capabilities.includes('inventory.count') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'stockkeeper' ||
      role === 'platform_operator')

  const urlImportId = searchParams.get('importId') || ''

  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // List filters
  const [kindFilter, setKindFilter] = useState<'' | LiveStockDocumentKind>('')
  const [branchFilter, setBranchFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | LiveStockDocumentStatus>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  // List data
  const [documents, setDocuments] = useState<LiveStockDocument[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Create modal state
  const [createOpen, setCreateOpen] = useState<boolean>(Boolean(urlImportId))
  const [createKind, setCreateKind] = useState<LiveStockDocumentKind>(
    urlImportId ? 'opening' : 'count',
  )
  const [createBranchId, setCreateBranchId] = useState<string>(
    session?.activeBranch?.id || branches[0]?.id || '',
  )
  const [createReference, setCreateReference] = useState('')
  const [createNote, setCreateNote] = useState('')
  const [openingSource, setOpeningSource] = useState<'products' | 'import'>(
    urlImportId ? 'import' : 'products',
  )
  const [createImportId, setCreateImportId] = useState(urlImportId)
  const [eligibleBalances, setEligibleBalances] = useState<LiveStockBalance[]>([])
  const [eligibleLoading, setEligibleLoading] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createLineErrors, setCreateLineErrors] = useState<string[]>([])

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280)
    return () => window.clearTimeout(t)
  }, [search])

  // Fetch documents list
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listStockDocuments(token, businessId, {
          kind: kindFilter || undefined,
          branchId: branchFilter || undefined,
          status: statusFilter || undefined,
          search: debouncedSearch || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setDocuments(res.documents)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load stock counts and opening entries.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [
    token,
    businessId,
    kindFilter,
    branchFilter,
    statusFilter,
    debouncedSearch,
    dateFrom,
    dateTo,
    refreshTick,
  ])

  // Load eligible balances when create modal is open in product-picker mode
  useEffect(() => {
    if (!createOpen || !token || !businessId || !createBranchId) return
    if (createKind === 'opening' && openingSource === 'import') return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryBalances(token, businessId, {
          branchId: createBranchId,
          initialized: createKind === 'count',
          productStatus: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const tracked = res.balances.filter((b) => b.product.trackStock)
        setEligibleBalances(tracked)
      } catch {
        if (!controller.signal.aborted) setEligibleBalances([])
      } finally {
        if (!controller.signal.aborted) setEligibleLoading(false)
      }
    })()
    return () => controller.abort()
  }, [createOpen, token, businessId, createBranchId, createKind, openingSource])

  const filteredEligible = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return eligibleBalances
    return eligibleBalances.filter(
      (b) =>
        b.product.name.toLowerCase().includes(q) ||
        (b.product.sku ?? '').toLowerCase().includes(q),
    )
  }, [eligibleBalances, productSearch])

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await listStockDocuments(token, businessId, {
        kind: kindFilter || undefined,
        branchId: branchFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setDocuments((prev) => [...prev, ...res.documents])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load more documents.'))
    } finally {
      setLoadingMore(false)
    }
  }

  const openCreateModal = (kind: LiveStockDocumentKind) => {
    setCreateKind(kind)
    setOpeningSource('products')
    setCreateReference('')
    setCreateNote('')
    setSelectedProductIds([])
    setProductSearch('')
    setCreateError(null)
    setCreateLineErrors([])
    setEligibleLoading(true)
    setCreateOpen(true)
  }

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    )
  }

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canCount || creating) return
    setCreateError(null)
    setCreateLineErrors([])

    if (!createBranchId) {
      setCreateError('Select a branch.')
      return
    }

    const useImport = createKind === 'opening' && openingSource === 'import'
    if (useImport) {
      if (!createImportId.trim()) {
        setCreateError('Enter a committed CSV import ID.')
        return
      }
    } else if (selectedProductIds.length === 0) {
      setCreateError('Select at least one product (up to 500).')
      return
    }

    setCreating(true)
    try {
      const created = await createStockDocument(token, businessId, {
        kind: createKind,
        branchId: createBranchId,
        reference: createReference.trim() || null,
        note: createNote.trim() || null,
        importId: useImport ? createImportId.trim() : undefined,
        productIds: useImport ? undefined : selectedProductIds,
      })
      setCreateOpen(false)
      const remNote =
        typeof created.importRowsRemaining === 'number' && created.importRowsRemaining > 0
          ? ` (${created.importRowsRemaining} import product(s) still remaining for another batch.)`
          : ''
      navigate(`/inventory/counts/${encodeURIComponent(created.id)}`, {
        state: {
          notice: `Draft ${created.number} created with ${created.lineCount} product(s).${remNote}`,
        },
      })
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'Unable to start stock document.'))
      setCreateLineErrors(extractInvalidStockLines(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">
            Stock Counts & Opening Stock
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Draft, review, approve, and post physical stock counts (`CNT-`) and initial opening stock (`OPN-`).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          {canCount && (
            <>
              <button
                type="button"
                onClick={() => openCreateModal('opening')}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Opening Stock</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('count')}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
              >
                <PlusIcon className="h-4 w-4" />
                <span>New Stock Count</span>
              </button>
            </>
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
          This business is read-only due to subscription status. You can view existing stock documents, but creating or updating them is disabled.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 bg-surface border border-divider rounded-xl p-3.5">
        <div className="relative lg:col-span-2">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLoading(true)
            }}
            placeholder="Search number (CNT-/OPN-) or reference..."
            className="h-9.5 w-full rounded-lg border border-divider bg-app pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => {
            setKindFilter(e.target.value as '' | LiveStockDocumentKind)
            setLoading(true)
          }}
          aria-label="Filter by document kind"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
        >
          <option value="">All types</option>
          <option value="count">Stock Count</option>
          <option value="opening">Opening Stock</option>
        </select>

        <select
          value={branchFilter}
          onChange={(e) => {
            setBranchFilter(e.target.value)
            setLoading(true)
          }}
          aria-label="Filter by branch"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
        >
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | LiveStockDocumentStatus)
            setLoading(true)
          }}
          aria-label="Filter by status"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="in_review">In Review</option>
          <option value="approved">Approved</option>
          <option value="posted">Posted</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setLoading(true)
            }}
            aria-label="Date from"
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink focus:border-primary focus:outline-none"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setLoading(true)
            }}
            aria-label="Date to"
            className="h-9.5 w-full rounded-lg border border-divider bg-app px-2 text-xs text-ink focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3 text-right">Products</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    Loading stock documents...
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    No stock counts or opening entries match your filters.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{doc.number}</div>
                      <div className="text-xs text-ink-muted">
                        {doc.reference}
                        {doc.importId ? ' · From CSV import' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-app px-2 py-0.5 text-xs font-medium text-ink border border-divider">
                        {doc.kind === 'opening' ? 'Opening Stock' : 'Stock Count'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink">{doc.branch.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-ink">
                      {doc.lineCount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone(doc.status)}`}
                      >
                        {formatStatus(doc.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      <div>{formatDateTime(doc.createdAt)}</div>
                      {doc.createdBy && <div>by {doc.createdBy.name}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/inventory/counts/${encodeURIComponent(doc.id)}`}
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

        {hasMore && (
          <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={handleLoadMore}
              className="inline-flex items-center justify-center rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load more documents'}
            </button>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start stock count or opening stock"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-2 border-b border-divider px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {createKind === 'opening' ? 'Start Opening Stock Entry' : 'Start Stock Count'}
                </h2>
                <p className="text-xs text-ink-muted">
                  {createKind === 'opening'
                    ? 'Initialize stock for products with no history at the chosen branch, or pull from a committed CSV import.'
                    : 'Snapshot current expected quantities for products with stock history at the chosen branch.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {createError && <Alert variant="danger">{createError}</Alert>}
              {createLineErrors.length > 0 && (
                <Alert variant="danger">
                  <ul className="list-disc pl-4 space-y-0.5 text-xs">
                    {createLineErrors.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">Type</label>
                  <select
                    value={createKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as LiveStockDocumentKind
                      setCreateKind(nextKind)
                      if (nextKind === 'count') setOpeningSource('products')
                      setSelectedProductIds([])
                      setEligibleLoading(true)
                    }}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  >
                    <option value="count">Stock Count (CNT-)</option>
                    <option value="opening">Opening Stock (OPN-)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">Branch *</label>
                  <select
                    required
                    value={createBranchId}
                    onChange={(e) => {
                      setCreateBranchId(e.target.value)
                      setSelectedProductIds([])
                      setEligibleLoading(true)
                    }}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  >
                    <option value="">Select branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    Reference (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={createReference}
                    onChange={(e) => setCreateReference(e.target.value)}
                    placeholder="e.g. Weekly beverages count"
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={createNote}
                    onChange={(e) => setCreateNote(e.target.value)}
                    placeholder="Optional explanation"
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  />
                </div>
              </div>

              {createKind === 'opening' && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpeningSource('products')
                      setEligibleLoading(true)
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      openingSource === 'products'
                        ? 'bg-primary text-on-primary'
                        : 'bg-app text-ink-muted border border-divider'
                    }`}
                  >
                    Select Uninitialized Products
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpeningSource('import')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      openingSource === 'import'
                        ? 'bg-primary text-on-primary'
                        : 'bg-app text-ink-muted border border-divider'
                    }`}
                  >
                    Fill from Committed CSV Import
                  </button>
                </div>
              )}

              {createKind === 'opening' && openingSource === 'import' ? (
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    Committed CSV Import ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={createImportId}
                    onChange={(e) => setCreateImportId(e.target.value)}
                    placeholder="e.g. clx9import0001"
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm font-mono text-ink"
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    Takes the next 500 products from this import with stock &gt; 0 that still need opening stock at this branch.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-ink">
                      Eligible Products ({selectedProductIds.length} selected of{' '}
                      {eligibleBalances.length})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProductIds(
                            filteredEligible.slice(0, 500).map((b) => b.product.id),
                          )
                        }
                        className="text-xs font-medium text-primary hover:underline cursor-pointer"
                      >
                        Select visible
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds([])}
                        className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter eligible products by name or SKU..."
                    className="h-9 w-full rounded-lg border border-divider bg-app px-3 text-xs text-ink"
                  />

                  <div className="max-h-56 overflow-y-auto rounded-lg border border-divider divide-y divide-divider">
                    {eligibleLoading ? (
                      <div className="p-4 text-center text-xs text-ink-muted">
                        Loading eligible products for this branch...
                      </div>
                    ) : filteredEligible.length === 0 ? (
                      <div className="p-4 text-center text-xs text-ink-muted">
                        {createKind === 'count'
                          ? 'No initialized products found at this branch. Record opening stock or receive goods first.'
                          : 'No uninitialized products found at this branch.'}
                      </div>
                    ) : (
                      filteredEligible.map((bal) => {
                        const checked = selectedProductIds.includes(bal.product.id)
                        return (
                          <label
                            key={bal.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-app/60 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleProduct(bal.product.id)}
                                className="h-4 w-4 rounded border-divider text-primary"
                              />
                              <span className="truncate">
                                <span className="font-medium text-ink">{bal.product.name}</span>
                                <span className="ml-1.5 text-ink-muted">{bal.product.sku}</span>
                              </span>
                            </span>
                            <span className="shrink-0 tabular-nums text-ink-muted">
                              On hand: {bal.onHand} {bal.product.unitName}
                            </span>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3.5 bg-app/30">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-9.5 rounded-lg border border-divider bg-surface px-4 text-sm font-medium text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="h-9.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {creating ? 'Creating draft...' : 'Create Draft'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
