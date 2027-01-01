import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listInventoryBalances,
  type LiveStockBalance,
} from '../api/inventoryApi'
import {
  approveStockDocument,
  cancelStockDocument,
  createStockDocument,
  generateStockDocIdempotencyKey,
  getStockDocument,
  postStockDocument,
  refreshStockDocumentLines,
  reopenStockDocument,
  submitStockDocument,
  updateStockDocument,
  type LiveStockDocument,
  type LiveStockDocumentStatus,
} from '../api/stockDocumentsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'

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

export function LiveStockDocumentDetailView() {
  const { id } = useParams<{ id: string }>()
  const documentId = id ? decodeURIComponent(id) : ''
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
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

  const canApprove =
    !restricted &&
    (capabilities.includes('inventory.approve') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'platform_operator')

  const [doc, setDoc] = useState<LiveStockDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Draft editing state (synced whenever doc loads)
  const [draftReference, setDraftReference] = useState('')
  const [draftNote, setDraftNote] = useState('')
  const [countedMap, setCountedMap] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)

  // Stable idempotency key for POST .../post
  const [postIdemKey, setPostIdemKey] = useState<string>(() => generateStockDocIdempotencyKey())

  // Add products modal
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [addCandidates, setAddCandidates] = useState<LiveStockBalance[]>([])
  const [addLoading, setAddLoading] = useState(false)
  const [addSelectedIds, setAddSelectedIds] = useState<string[]>([])

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const hydrateDraftInputs = (loaded: LiveStockDocument) => {
    setDraftReference(loaded.reference || '')
    setDraftNote(loaded.note || '')
    const nextMap: Record<string, string> = {}
    for (const ln of loaded.lines || []) {
      nextMap[ln.productId] = ln.countedQuantity === null ? '' : String(ln.countedQuantity)
    }
    setCountedMap(nextMap)
    setDirty(false)
  }

  useEffect(() => {
    if (!token || !businessId || !documentId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getStockDocument(token, businessId, documentId, controller.signal)
        if (controller.signal.aborted) return
        setDoc(res)
        hydrateDraftInputs(res)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load stock document.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, documentId, refreshTick])

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 412) {
      setError('This document was modified elsewhere. Reloading the latest version...')
      setLoading(true)
      setRefreshTick((n) => n + 1)
      return
    }
    if (err instanceof ApiError && err.code === 'STOCK_CHANGED') {
      setError(
        'Stock changed on one or more lines since they were read. Click "Refresh Stale Lines" and recount them.',
      )
      setLoading(true)
      setRefreshTick((n) => n + 1)
      return
    }
    if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
      setPostIdemKey(generateStockDocIdempotencyKey())
      setError('Idempotency key conflict. Please click "Post to Stock" again.')
      return
    }
    setError(extractErrorMessage(err, fallback))
  }

  const saveDraftInternal = async (): Promise<LiveStockDocument | null> => {
    if (!doc || doc.status !== 'draft') return doc
    const linesPayload: Array<{ productId: string; countedQuantity: number | null }> = []
    for (const ln of doc.lines || []) {
      const raw = (countedMap[ln.productId] ?? '').trim()
      if (raw === '') {
        if (ln.countedQuantity !== null) {
          linesPayload.push({ productId: ln.productId, countedQuantity: null })
        }
      } else {
        const parsed = Number.parseInt(raw, 10)
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
          setError(`${ln.productName}: Counted quantity must be a whole number (0–1,000,000).`)
          return null
        }
        if (parsed !== ln.countedQuantity) {
          linesPayload.push({ productId: ln.productId, countedQuantity: parsed })
        }
      }
    }

    const refChanged = draftReference.trim() !== (doc.reference || '')
    const noteChanged = draftNote.trim() !== (doc.note || '')

    if (!refChanged && !noteChanged && linesPayload.length === 0) {
      setDirty(false)
      return doc
    }

    const updated = await updateStockDocument(token, businessId, doc.id, doc.version, {
      reference: refChanged ? draftReference.trim() || null : undefined,
      note: noteChanged ? draftNote.trim() || null : undefined,
      lines: linesPayload.length > 0 ? linesPayload : undefined,
    })
    setDoc(updated)
    hydrateDraftInputs(updated)
    setPostIdemKey(generateStockDocIdempotencyKey())
    return updated
  }

  const handleSaveDraft = async () => {
    if (!doc || busyAction) return
    setError(null)
    setBusyAction('save')
    try {
      const updated = await saveDraftInternal()
      if (updated) setNotice(`Draft ${updated.number} saved (v${updated.version}).`)
    } catch (err) {
      handleApiError(err, 'Unable to save draft.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleRemoveLine = async (productId: string) => {
    if (!doc || doc.status !== 'draft' || busyAction) return
    setError(null)
    setBusyAction('remove')
    try {
      const updated = await updateStockDocument(token, businessId, doc.id, doc.version, {
        removeProductIds: [productId],
      })
      setDoc(updated)
      hydrateDraftInputs(updated)
      setNotice('Product removed from draft.')
    } catch (err) {
      handleApiError(err, 'Unable to remove product.')
    } finally {
      setBusyAction(null)
    }
  }

  const openAddProductsModal = async () => {
    if (!doc) return
    setAddSelectedIds([])
    setAddLoading(true)
    setAddModalOpen(true)
    try {
      const res = await listInventoryBalances(token, businessId, {
        branchId: doc.branch.id,
        initialized: doc.kind === 'count',
        productStatus: 'active',
        limit: 100,
      })
      const existingIds = new Set((doc.lines || []).map((l) => l.productId))
      setAddCandidates(
        res.balances.filter((b) => b.product.trackStock && !existingIds.has(b.product.id)),
      )
    } catch {
      setAddCandidates([])
    } finally {
      setAddLoading(false)
    }
  }

  const handleAddProductsSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!doc || addSelectedIds.length === 0 || busyAction) return
    setError(null)
    setBusyAction('add')
    try {
      const updated = await updateStockDocument(token, businessId, doc.id, doc.version, {
        addProductIds: addSelectedIds,
      })
      setDoc(updated)
      hydrateDraftInputs(updated)
      setAddModalOpen(false)
      setNotice(`Added ${addSelectedIds.length} product(s) to draft.`)
    } catch (err) {
      handleApiError(err, 'Unable to add products to draft.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleSubmitForReview = async () => {
    if (!doc || doc.status !== 'draft' || busyAction) return
    setError(null)
    setBusyAction('submit')
    try {
      const latest = dirty ? await saveDraftInternal() : doc
      if (!latest) return
      const submitted = await submitStockDocument(token, businessId, latest.id, latest.version)
      setDoc(submitted)
      hydrateDraftInputs(submitted)
      setNotice(`${submitted.number} sent for review.`)
    } catch (err) {
      handleApiError(err, 'Unable to send document for review.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleApprove = async () => {
    if (!doc || doc.status !== 'in_review' || busyAction) return
    setError(null)
    setBusyAction('approve')
    try {
      const approved = await approveStockDocument(token, businessId, doc.id, doc.version)
      setDoc(approved)
      hydrateDraftInputs(approved)
      setPostIdemKey(generateStockDocIdempotencyKey())
      setNotice(`${approved.number} approved. Ready to post to stock.`)
    } catch (err) {
      handleApiError(err, 'Unable to approve document.')
    } finally {
      setBusyAction(null)
    }
  }

  const handlePost = async () => {
    if (!doc || doc.status !== 'approved' || busyAction) return
    setError(null)
    setBusyAction('post')
    try {
      const posted = await postStockDocument(token, businessId, doc.id, doc.version, postIdemKey)
      setDoc(posted)
      hydrateDraftInputs(posted)
      setNotice(`${posted.number} posted to stock at ${posted.branch.name}.`)
    } catch (err) {
      handleApiError(err, 'Unable to post document to stock.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleReopen = async () => {
    if (!doc || busyAction) return
    setError(null)
    setBusyAction('reopen')
    try {
      const reopened = await reopenStockDocument(token, businessId, doc.id, doc.version)
      setDoc(reopened)
      hydrateDraftInputs(reopened)
      setNotice(`${reopened.number} reopened as a draft.`)
    } catch (err) {
      handleApiError(err, 'Unable to reopen document.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleRefreshStale = async () => {
    if (!doc || busyAction) return
    setError(null)
    setBusyAction('refresh')
    try {
      const refreshed = await refreshStockDocumentLines(token, businessId, doc.id, doc.version)
      setDoc(refreshed)
      hydrateDraftInputs(refreshed)
      setNotice('Stale lines refreshed to latest stock quantities. Please recount cleared lines.')
    } catch (err) {
      handleApiError(err, 'Unable to refresh stale lines.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleCancelSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!doc || !cancelReason.trim() || busyAction) return
    setError(null)
    setBusyAction('cancel')
    try {
      const cancelled = await cancelStockDocument(token, businessId, doc.id, cancelReason.trim())
      setDoc(cancelled)
      hydrateDraftInputs(cancelled)
      setCancelOpen(false)
      setCancelReason('')
      setNotice(`${cancelled.number} cancelled.`)
    } catch (err) {
      handleApiError(err, 'Unable to cancel document.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleStartNextImportBatch = async () => {
    if (!doc?.importId || busyAction) return
    setError(null)
    setBusyAction('next-batch')
    try {
      const nextDoc = await createStockDocument(token, businessId, {
        kind: 'opening',
        branchId: doc.branch.id,
        importId: doc.importId,
      })
      navigate(`/inventory/counts/${encodeURIComponent(nextDoc.id)}`, {
        state: {
          notice: `Started next opening-stock batch ${nextDoc.number} (${nextDoc.lineCount} product(s)).`,
        },
      })
    } catch (err) {
      handleApiError(err, 'Unable to start next opening-stock batch.')
    } finally {
      setBusyAction(null)
    }
  }

  const staleCount = useMemo(
    () => doc?.summary?.stale ?? (doc?.lines || []).filter((l) => l.stale).length,
    [doc],
  )

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading stock document...
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Stock document not found.'}</Alert>
        <Link
          to="/inventory/counts"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Stock Counts</span>
        </Link>
      </div>
    )
  }

  const isDraft = doc.status === 'draft'
  const isUnposted = doc.status !== 'posted' && doc.status !== 'cancelled'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/inventory/counts"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Stock Counts</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-ink tracking-tight">{doc.number}</h1>
            <span className="inline-flex items-center rounded-md bg-app px-2 py-0.5 text-xs font-medium text-ink border border-divider">
              {doc.kind === 'opening' ? 'Opening Stock' : 'Stock Count'}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone(doc.status)}`}
            >
              {formatStatus(doc.status)}
            </span>
            <span className="text-xs text-ink-muted">v{doc.version}</span>
          </div>
          <p className="text-sm text-ink-muted">
            {doc.branch.name} · Snapshot cutoff {formatDateTime(doc.countCutoffAt)}
          </p>
        </div>

        {/* Lifecycle Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {staleCount > 0 && isUnposted && canCount && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => void handleRefreshStale()}
              className="inline-flex items-center h-9.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'refresh' ? 'Refreshing...' : `Refresh ${staleCount} Stale Line(s)`}
            </button>
          )}

          {isDraft && canCount && (
            <>
              <button
                type="button"
                disabled={Boolean(busyAction) || !dirty}
                onClick={() => void handleSaveDraft()}
                className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'save' ? 'Saving...' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleSubmitForReview()}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'submit' ? 'Submitting...' : 'Send for Review'}
              </button>
            </>
          )}

          {doc.status === 'in_review' && (
            <>
              {canCount && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReopen()}
                  className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'reopen' ? 'Reopening...' : 'Reopen Draft'}
                </button>
              )}
              {canApprove && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleApprove()}
                  className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{busyAction === 'approve' ? 'Approving...' : 'Approve'}</span>
                </button>
              )}
            </>
          )}

          {doc.status === 'approved' && (
            <>
              {canCount && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReopen()}
                  className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'reopen' ? 'Reopening...' : 'Reopen Draft'}
                </button>
              )}
              {canApprove && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handlePost()}
                  className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{busyAction === 'post' ? 'Posting...' : 'Post to Stock'}</span>
                </button>
              )}
            </>
          )}

          {isUnposted && canCount && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center h-9.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-sm font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {doc.status === 'cancelled' && doc.cancelReason && (
        <Alert variant="warning">
          <strong>Cancelled:</strong> {doc.cancelReason}
          {doc.cancelledBy ? ` (by ${doc.cancelledBy.name})` : ''}
        </Alert>
      )}

      {typeof doc.importRowsRemaining === 'number' && doc.importRowsRemaining > 0 && canCount && (
        <Alert variant="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{doc.importRowsRemaining}</strong> product(s) from CSV import{' '}
              <code>{doc.importId}</code> still need opening stock at {doc.branch.name}.
            </span>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => void handleStartNextImportBatch()}
              className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-on-primary cursor-pointer"
            >
              Start Next Batch
            </button>
          </div>
        </Alert>
      )}

      {/* Summary Strip */}
      {doc.summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Products</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-ink">{doc.summary.lines}</div>
          </div>
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Counted</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-ink">
              {doc.summary.counted} / {doc.summary.lines}
            </div>
          </div>
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Matched</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">
              {doc.summary.matched}
            </div>
          </div>
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Units Over</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-sky-700">
              +{doc.summary.overQuantity}
            </div>
          </div>
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Units Short</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-rose-700">
              -{doc.summary.shortQuantity}
            </div>
          </div>
          <div className="rounded-xl border border-divider bg-surface p-3.5">
            <div className="text-[11px] font-medium text-ink-muted">Stale Lines</div>
            <div
              className={`mt-0.5 text-lg font-bold tabular-nums ${
                doc.summary.stale > 0 ? 'text-amber-800' : 'text-ink-muted'
              }`}
            >
              {doc.summary.stale}
            </div>
          </div>
        </div>
      )}

      {/* Reference & Note */}
      <div className="rounded-xl border border-divider bg-surface p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="stk-ref" className="block text-xs font-medium text-ink-muted mb-1">
            Reference
          </label>
          {isDraft && canCount ? (
            <input
              id="stk-ref"
              type="text"
              maxLength={80}
              value={draftReference}
              onChange={(e) => {
                setDraftReference(e.target.value)
                setDirty(true)
              }}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          ) : (
            <div className="text-sm font-medium text-ink">{doc.reference || '—'}</div>
          )}
        </div>

        <div>
          <label htmlFor="stk-note" className="block text-xs font-medium text-ink-muted mb-1">
            Note {doc.kind === 'count' ? '(required when variances exist)' : '(optional)'}
          </label>
          {isDraft && canCount ? (
            <input
              id="stk-note"
              type="text"
              maxLength={500}
              value={draftNote}
              onChange={(e) => {
                setDraftNote(e.target.value)
                setDirty(true)
              }}
              placeholder="Explain any count variances..."
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          ) : (
            <div className="text-sm text-ink">{doc.note || '—'}</div>
          )}
        </div>
      </div>

      {/* Lines Table */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Document Lines ({doc.lines?.length ?? doc.lineCount})
            </h2>
            <p className="text-xs text-ink-muted">
              {isDraft && canCount
                ? 'Enter counted quantities below and click Save Draft or Send for Review.'
                : 'Read-only snapshot of expected, counted, and variance quantities.'}
            </p>
          </div>
          {isDraft && canCount && (
            <button
              type="button"
              onClick={() => void openAddProductsModal()}
              className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary cursor-pointer"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add Products</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Expected</th>
                <th className="px-4 py-3 text-right">Counted</th>
                <th className="px-4 py-3 text-right">Variance</th>
                <th className="px-4 py-3">Status</th>
                {doc.status === 'posted' && <th className="px-4 py-3">Movement</th>}
                {isDraft && canCount && <th className="px-4 py-3 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {(doc.lines || []).map((ln) => {
                const rawInput = countedMap[ln.productId] ?? ''
                const parsedInput =
                  rawInput.trim() === '' ? null : Number.parseInt(rawInput.trim(), 10)
                const effectiveCounted = isDraft ? parsedInput : ln.countedQuantity
                const variance =
                  effectiveCounted !== null && Number.isFinite(effectiveCounted)
                    ? effectiveCounted - ln.expectedQuantity
                    : null

                return (
                  <tr
                    key={ln.id}
                    className={ln.stale ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-app/40'}
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/inventory/balances/${encodeURIComponent(ln.balanceId)}`}
                        className="font-medium text-ink hover:text-primary"
                      >
                        {ln.productName}
                      </Link>
                      <div className="text-xs text-ink-muted">
                        {ln.sku ? `${ln.sku} · ` : ''}{ln.unitName} · Rev #{ln.expectedBalanceRevision}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {ln.expectedQuantity}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isDraft && canCount ? (
                        <input
                          type="number"
                          min={0}
                          max={1_000_000}
                          step={1}
                          value={rawInput}
                          onChange={(e) => {
                            setCountedMap((prev) => ({
                              ...prev,
                              [ln.productId]: e.target.value,
                            }))
                            setDirty(true)
                          }}
                          placeholder="—"
                          aria-label={`Counted quantity for ${ln.productName}`}
                          className="h-8.5 w-24 rounded-lg border border-divider bg-app px-2.5 text-right text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                        />
                      ) : (
                        <span className="font-semibold tabular-nums text-ink">
                          {ln.countedQuantity === null ? '—' : ln.countedQuantity}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {variance === null ? (
                        <span className="text-ink-muted">—</span>
                      ) : variance === 0 ? (
                        <span className="text-emerald-700">0</span>
                      ) : variance > 0 ? (
                        <span className="text-sky-700">+{variance}</span>
                      ) : (
                        <span className="text-rose-700">{variance}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {ln.stale ? (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950">
                          Stale
                        </span>
                      ) : effectiveCounted === null ? (
                        <span className="text-xs text-ink-muted">Pending</span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">Counted</span>
                      )}
                    </td>
                    {doc.status === 'posted' && (
                      <td className="px-4 py-3 text-xs font-mono text-ink-muted">
                        {ln.movementId || 'Matched (no move)'}
                      </td>
                    )}
                    {isDraft && canCount && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={Boolean(busyAction) || (doc.lines?.length ?? 0) <= 1}
                          onClick={() => void handleRemoveLine(ln.productId)}
                          aria-label={`Remove ${ln.productName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-app text-ink-muted hover:text-rose-700 hover:border-rose-300 disabled:opacity-40 cursor-pointer"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Timeline */}
      {doc.activity && doc.activity.length > 0 && (
        <div className="rounded-xl border border-divider bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Document Activity</h2>
          <div className="divide-y divide-divider">
            {doc.activity.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-medium text-ink">{ev.action}</span>
                  {ev.actor && <span className="ml-2 text-ink-muted">by {ev.actor.name}</span>}
                </div>
                <span className="text-ink-muted">{formatDateTime(ev.at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Products Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add products to draft"
        >
          <form
            onSubmit={handleAddProductsSubmit}
            className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-3.5">
              <h3 className="text-sm font-semibold text-ink">Add Products to {doc.number}</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 space-y-2">
              {addLoading ? (
                <div className="py-6 text-center text-xs text-ink-muted">
                  Loading eligible products...
                </div>
              ) : addCandidates.length === 0 ? (
                <div className="py-6 text-center text-xs text-ink-muted">
                  No additional eligible products available for this branch.
                </div>
              ) : (
                addCandidates.map((bal) => {
                  const checked = addSelectedIds.includes(bal.product.id)
                  return (
                    <label
                      key={bal.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-divider px-3 py-2 text-xs hover:bg-app/50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setAddSelectedIds((prev) =>
                              prev.includes(bal.product.id)
                                ? prev.filter((id) => id !== bal.product.id)
                                : [...prev, bal.product.id],
                            )
                          }
                          className="h-4 w-4 rounded border-divider text-primary"
                        />
                        <span className="font-medium text-ink">{bal.product.name}</span>
                        <span className="text-ink-muted">{bal.product.sku}</span>
                      </span>
                      <span className="tabular-nums text-ink-muted">On hand: {bal.onHand}</span>
                    </label>
                  )
                })
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSelectedIds.length === 0 || Boolean(busyAction)}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'add' ? 'Adding...' : `Add (${addSelectedIds.length})`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel stock document"
        >
          <form
            onSubmit={handleCancelSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-ink">Cancel {doc.number}</h3>
                <p className="text-xs text-ink-muted">
                  Cancelling is permanent. Any products linked from a CSV import will become available again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label htmlFor="cancel-doc-reason" className="block text-xs font-medium text-ink-muted mb-1">
                Reason *
              </label>
              <textarea
                id="cancel-doc-reason"
                required
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Started by mistake"
                className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                Keep Document
              </button>
              <button
                type="submit"
                disabled={Boolean(busyAction) || !cancelReason.trim()}
                className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'cancel' ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
