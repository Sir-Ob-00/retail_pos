import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../api/catalogueApi'
import {
  commitProductImport,
  downloadProductImportErrorsCsv,
  generateImportIdempotencyKey,
  listProductImportRows,
  previewProductImport,
  type CommittedProductImport,
  type ProductImportMode,
  type ProductImportRecord,
  type ProductImportRow,
  type ProductImportRowDecision,
} from '../api/productImportsApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  DownloadIcon,
} from '../../../shared/ui/icons'

const MAX_CSV_BYTES = 5 * 1024 * 1024

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function triggerTextDownload(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function LiveProductImportView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const exponent = session?.activeBusiness.currencyExponent ?? 2
  const isRestricted = Boolean(session?.subscription?.restricted)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const commitKeyRef = useRef<string>(generateImportIdempotencyKey())

  const [mode, setMode] = useState<ProductImportMode>('create_only')
  const [isDragging, setIsDragging] = useState(false)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorDetails, setErrorDetails] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Active preview & rows
  const [importRecord, setImportRecord] = useState<ProductImportRecord | null>(null)
  const [committedRecord, setCommittedRecord] = useState<CommittedProductImport | null>(null)
  const [rows, setRows] = useState<ProductImportRow[]>([])
  const [decisionFilter, setDecisionFilter] = useState<'all' | ProductImportRowDecision>('all')
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingRows, setIsLoadingRows] = useState(false)
  const [isLoadingMoreRows, setIsLoadingMoreRows] = useState(false)
  const [excludedRowIds, setExcludedRowIds] = useState<Set<string>>(new Set())
  const [isDownloadingErrors, setIsDownloadingErrors] = useState(false)
  const [isCommitting, setIsCommitting] = useState(false)

  const importId = importRecord?.id || ''

  // Fetch preview rows whenever importId or decisionFilter changes
  useEffect(() => {
    if (!importId || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listProductImportRows(token, businessId, importId, {
          decision: decisionFilter === 'all' ? undefined : decisionFilter,
          limit: 50,
          signal: controller.signal,
        })
        if (!active) return
        setRows(res.rows)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load preview rows.'))
      } finally {
        if (active) setIsLoadingRows(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [importId, decisionFilter, token, businessId])

  const handleDownloadTemplate = () => {
    const sampleRows =
      mode === 'create_only'
        ? [
            ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold', 'unit'],
            ['Milo 400g Tin', 'MILO-400', '6001234567890', 'Beverages', '45.00', '24', '10', 'Tin'],
            ['Indomie Chicken 70g', 'IND-CHK-70', '', 'Noodles', '4.50', '100', '20', 'Each'],
          ]
        : [
            ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold', 'unit'],
            ['Milo 400g Tin', 'MILO-400', '', 'Beverages', '48.00', '', '12', 'Tin'],
          ]
    downloadCsvFile(`product_import_${mode}_template.csv`, sampleRows)
  }

  const handleUploadFile = async (file: File) => {
    setError(null)
    setErrorDetails(null)
    setNotice(null)
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Please select a valid .csv file.')
      return
    }
    if (file.size > MAX_CSV_BYTES) {
      setError('CSV file must be 5 MB or smaller (max 5,000 rows).')
      return
    }

    setIsPreviewing(true)
    try {
      const preview = await previewProductImport(token, businessId, file, mode)
      commitKeyRef.current = generateImportIdempotencyKey()
      setCommittedRecord(null)
      setExcludedRowIds(new Set())
      setDecisionFilter('all')
      setIsLoadingRows(true)
      setImportRecord(preview)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IMPORT_FILE_INVALID') {
        const details = err.details || {}
        const parts: string[] = []
        if (typeof details.line === 'number') parts.push(`Line ${details.line}`)
        if (Array.isArray(details.missing) && details.missing.length > 0) {
          parts.push(`Missing headers: ${details.missing.join(', ')}`)
        }
        if (Array.isArray(details.duplicate) && details.duplicate.length > 0) {
          parts.push(`Duplicate headers: ${details.duplicate.join(', ')}`)
        }
        if (parts.length > 0) setErrorDetails(parts.join(' · '))
      }
      setError(extractErrorMessage(err, 'Could not preview CSV file.'))
    } finally {
      setIsPreviewing(false)
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void handleUploadFile(file)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void handleUploadFile(file)
  }

  const handleLoadMoreRows = async () => {
    if (!importId || !nextCursor || isLoadingMoreRows) return
    setIsLoadingMoreRows(true)
    try {
      const res = await listProductImportRows(token, businessId, importId, {
        decision: decisionFilter === 'all' ? undefined : decisionFilter,
        cursor: nextCursor,
        limit: 50,
      })
      setRows((prev) => [...prev, ...res.rows])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load more preview rows.'))
    } finally {
      setIsLoadingMoreRows(false)
    }
  }

  const handleDownloadErrors = async () => {
    if (!importId) return
    setIsDownloadingErrors(true)
    setError(null)
    try {
      const csvText = await downloadProductImportErrorsCsv(token, businessId, importId)
      triggerTextDownload(`import_errors_${importId}.csv`, csvText)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not download error report CSV.'))
    } finally {
      setIsDownloadingErrors(false)
    }
  }

  const toggleRowSelection = (rowId: string) => {
    setExcludedRowIds((prev) => {
      const next = new Set(prev)
      if (next.has(rowId)) next.delete(rowId)
      else next.add(rowId)
      return next
    })
  }

  const handleCommit = async () => {
    if (!importRecord) return
    setIsCommitting(true)
    setError(null)
    try {
      // Collect all valid row IDs across pages for the preview's decision type
      const validDecision: ProductImportRowDecision =
        importRecord.mode === 'create_only' ? 'create' : 'update'
      const allValidIds: string[] = []
      let cursor: string | null = null
      let more = true

      while (more) {
        const page = await listProductImportRows(token, businessId, importRecord.id, {
          decision: validDecision,
          cursor,
          limit: 100,
        })
        for (const r of page.rows) {
          if (!excludedRowIds.has(r.id)) {
            allValidIds.push(r.id)
          }
        }
        cursor = page.nextCursor
        more = page.hasMore && Boolean(cursor)
      }

      if (allValidIds.length === 0) {
        setError('Select at least one valid row to commit.')
        setIsCommitting(false)
        return
      }

      const committed = await commitProductImport(
        token,
        businessId,
        importRecord.id,
        {
          acceptedRowIds: allValidIds,
          expectedPreviewVersion: importRecord.version,
        },
        commitKeyRef.current,
      )
      setCommittedRecord(committed)
      setNotice('Product import committed successfully.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        commitKeyRef.current = generateImportIdempotencyKey()
      }
      setError(extractErrorMessage(err, 'Could not commit product import.'))
    } finally {
      setIsCommitting(false)
    }
  }

  const resetWizard = () => {
    commitKeyRef.current = generateImportIdempotencyKey()
    setImportRecord(null)
    setCommittedRecord(null)
    setRows([])
    setExcludedRowIds(new Set())
    setError(null)
    setErrorDetails(null)
    setNotice(null)
  }

  const validTotalCount = importRecord
    ? importRecord.counts.create + importRecord.counts.update
    : 0
  const selectedCount = Math.max(0, validTotalCount - excludedRowIds.size)

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Import Products (CSV)
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Preview, validate, and commit up to 5,000 products per CSV file (max 5 MB)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer shrink-0"
        >
          <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Download CSV Template</span>
        </button>
      </div>

      {isRestricted && (
        <Alert variant="warning" className="text-xs sm:text-sm">
          This business is read-only until its subscription is renewed. Product imports are
          currently disabled.
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          <div>
            <p>{error}</p>
            {errorDetails && <p className="text-xs mt-1 font-mono">{errorDetails}</p>}
          </div>
        </Alert>
      )}

      {/* STAGE 3: COMMITTED SUMMARY */}
      {committedRecord ? (
        <section className="rounded-2xl border border-divider bg-surface p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <CheckCircleIcon className="h-6 w-6 text-emerald-600 shrink-0" />
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Import Committed</h2>
              <p className="text-xs text-ink-muted">
                {committedRecord.fileName || committedRecord.id} · Mode:{' '}
                <code className="font-mono">{committedRecord.mode}</code>
              </p>
            </div>
          </div>

          {committedRecord.result && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-divider bg-app/40 p-4">
                <p className="text-xs text-ink-muted">Created</p>
                <p className="mt-1 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
                  {committedRecord.result.created}
                </p>
              </div>
              <div className="rounded-xl border border-divider bg-app/40 p-4">
                <p className="text-xs text-ink-muted">Updated</p>
                <p className="mt-1 font-heading text-xl font-extrabold text-primary tabular-nums">
                  {committedRecord.result.updated}
                </p>
              </div>
              <div className="rounded-xl border border-divider bg-app/40 p-4">
                <p className="text-xs text-ink-muted">Skipped</p>
                <p className="mt-1 font-heading text-xl font-extrabold text-ink tabular-nums">
                  {committedRecord.result.skipped}
                </p>
              </div>
              <div className="rounded-xl border border-divider bg-app/40 p-4">
                <p className="text-xs text-ink-muted">Opening Stock Pending</p>
                <p className="mt-1 font-heading text-xl font-extrabold text-amber-800 tabular-nums">
                  {committedRecord.result.openingStockPending}
                </p>
              </div>
            </div>
          )}

          {committedRecord.result && committedRecord.result.openingStockPending > 0 && (
            <Alert variant="info" className="text-xs sm:text-sm">
              <strong>{committedRecord.result.openingStockPending}</strong> newly created products
              have opening stock quantities saved on this import for posting via an opening-stock
              document.
            </Alert>
          )}

          {committedRecord.rowOutcomes &&
            committedRecord.rowOutcomes.some((o) => o.outcome === 'skipped') && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
                <p className="text-xs font-bold text-amber-900">Skipped Rows</p>
                <ul className="space-y-1 text-xs text-amber-900">
                  {committedRecord.rowOutcomes
                    .filter((o) => o.outcome === 'skipped')
                    .slice(0, 20)
                    .map((o) => (
                      <li key={o.rowId} className="font-mono">
                        {o.rowId}: {o.reason || 'Skipped'}
                      </li>
                    ))}
                </ul>
              </div>
            )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Link
              to="/catalogue"
              className="inline-flex h-9.5 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              View Product Catalogue
            </Link>
            <button
              type="button"
              onClick={resetWizard}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Import Another CSV
            </button>
          </div>
        </section>
      ) : !importRecord ? (
        /* STAGE 1: UPLOAD & MODE */
        <section className="rounded-2xl border border-divider bg-surface p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  id: 'create_only',
                  title: 'Create New Products',
                  desc: 'Adds brand-new SKUs. Existing SKUs are flagged as errors. Stock column is saved for opening stock.',
                },
                {
                  id: 'update_by_sku',
                  title: 'Update Existing by SKU',
                  desc: 'Updates name, barcode, category, unit, price, and reorder level of existing SKUs. Stock column must be blank.',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                  mode === opt.id
                    ? 'border-primary bg-selected/30 ring-2 ring-primary/15'
                    : 'border-divider bg-surface hover:border-primary/40'
                }`}
              >
                <p className="font-heading text-sm font-bold text-ink">{opt.title}</p>
                <p className="text-xs text-ink-muted mt-1 leading-relaxed">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center space-y-3 transition ${
              isDragging
                ? 'border-primary bg-selected/25'
                : 'border-divider bg-app/30 hover:border-primary/40'
            }`}
          >
            <p className="font-heading text-sm sm:text-base font-bold text-ink">
              {isPreviewing ? 'Validating CSV on server...' : 'Drop your product CSV file here'}
            </p>
            <p className="text-xs text-ink-muted max-w-md mx-auto">
              UTF-8 CSV (up to 5 MB, 5,000 rows). Required headers:{' '}
              <code className="font-mono text-ink">
                name, sku, barcode, category, price, stock, reorder_threshold
              </code>{' '}
              (+ optional <code className="font-mono text-ink">unit</code>).
            </p>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                disabled={isPreviewing || isRestricted}
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isPreviewing || isRestricted}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
              >
                {isPreviewing ? 'Uploading & Validating...' : 'Choose CSV File'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* STAGE 2: PREVIEW & COMMIT */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-divider bg-surface p-4">
              <p className="text-xs text-ink-muted">Total Data Rows</p>
              <p className="mt-1 font-heading text-xl font-extrabold text-ink tabular-nums">
                {importRecord.counts.total}
              </p>
              <p className="text-[11px] text-ink-muted truncate">{importRecord.fileName}</p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <p className="text-xs text-ink-muted">
                Ready to {importRecord.mode === 'create_only' ? 'Create' : 'Update'}
              </p>
              <p className="mt-1 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
                {validTotalCount}
              </p>
              <p className="text-[11px] text-ink-muted tabular-nums">
                {selectedCount} selected to commit
              </p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <p className="text-xs text-ink-muted">Error Rows</p>
              <p
                className={`mt-1 font-heading text-xl font-extrabold tabular-nums ${
                  importRecord.counts.error > 0 ? 'text-rose-700' : 'text-ink'
                }`}
              >
                {importRecord.counts.error}
              </p>
              <p className="text-[11px] text-ink-muted">Skipped automatically</p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <p className="text-xs text-ink-muted">Preview Expires</p>
              <p className="mt-1 text-xs font-bold text-ink tabular-nums">
                {formatDateTime(importRecord.expiresAt)}
              </p>
              <p className="text-[11px] text-ink-muted font-mono">v{importRecord.version}</p>
            </div>
          </div>

          {importRecord.ignoredColumns && importRecord.ignoredColumns.length > 0 && (
            <Alert variant="info" className="text-xs">
              Ignored extra CSV columns: <strong>{importRecord.ignoredColumns.join(', ')}</strong>.
            </Alert>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-divider bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter preview rows"
                value={decisionFilter}
                onChange={(e) => {
                  setIsLoadingRows(true)
                  setDecisionFilter(e.target.value as 'all' | ProductImportRowDecision)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="all">All Rows ({importRecord.counts.total})</option>
                {importRecord.mode === 'create_only' ? (
                  <option value="create">Create ({importRecord.counts.create})</option>
                ) : (
                  <option value="update">Update ({importRecord.counts.update})</option>
                )}
                <option value="error">Errors ({importRecord.counts.error})</option>
              </select>

              {importRecord.counts.error > 0 && (
                <button
                  type="button"
                  disabled={isDownloadingErrors}
                  onClick={() => void handleDownloadErrors()}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                  <span>{isDownloadingErrors ? 'Downloading...' : 'Download Errors CSV'}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isCommitting}
                onClick={resetWizard}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Upload Different File
              </button>
              <button
                type="button"
                disabled={isCommitting || selectedCount === 0 || isRestricted}
                onClick={() => void handleCommit()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>
                  {isCommitting ? 'Committing...' : `Commit ${selectedCount} Valid Rows`}
                </span>
              </button>
            </div>
          </div>

          {/* Preview Rows Table */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-3 w-10">Apply</th>
                    <th className="py-2.5 px-3">Row</th>
                    <th className="py-2.5 px-3">Decision</th>
                    <th className="py-2.5 px-3">Product / SKU</th>
                    <th className="py-2.5 px-3">Category &amp; Unit</th>
                    <th className="py-2.5 px-3 text-right">Price</th>
                    <th className="py-2.5 px-4">Details / Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {isLoadingRows ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                        Loading preview rows...
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                        No rows match this filter.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const isError = row.decision === 'error'
                      const checked = !isError && !excludedRowIds.has(row.id)
                      return (
                        <tr key={row.id} className="hover:bg-app/40">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              disabled={isError}
                              checked={checked}
                              onChange={() => toggleRowSelection(row.id)}
                              aria-label={`Include row ${row.rowNumber}`}
                              className="h-4 w-4 accent-primary cursor-pointer disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-ink-muted">
                            #{row.rowNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                row.decision === 'create'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                                  : row.decision === 'update'
                                    ? 'bg-sky-50 text-sky-800 border border-sky-200/80'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                              }`}
                            >
                              {row.decision}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-ink">
                              {row.values?.name || '—'}
                            </div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {row.values?.sku || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-ink-muted">
                            {row.values?.categoryName || 'Uncategorised'} ·{' '}
                            {row.values?.unitName || 'Each'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-ink tabular-nums">
                            {formatMinorMoney(row.values?.defaultPriceMinor, currency, exponent)}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            {row.errors.length > 0 ? (
                              <ul className="space-y-0.5 text-rose-700">
                                {row.errors.map((err, i) => (
                                  <li key={`${err.field}-${i}`} className="flex items-start gap-1">
                                    <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                    <span>
                                      <strong>{err.field}</strong>: {err.message}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : row.decision === 'create' && typeof row.openingStock === 'number' ? (
                              <span className="text-ink-muted">
                                Opening stock: <strong>{row.openingStock}</strong> · Reorder:{' '}
                                {row.values?.reorderThreshold ?? 0}
                              </span>
                            ) : row.decision === 'update' && row.current ? (
                              <span className="text-ink-muted">
                                Was:{' '}
                                {formatMinorMoney(
                                  typeof row.current.defaultPriceMinor === 'number'
                                    ? row.current.defaultPriceMinor
                                    : undefined,
                                  currency,
                                  exponent,
                                )}
                              </span>
                            ) : (
                              <span className="text-ink-muted">Ready</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {hasMore && nextCursor && (
              <div className="px-4 py-3.5 border-t border-divider/80 flex justify-center bg-app/30">
                <button
                  type="button"
                  disabled={isLoadingMoreRows}
                  onClick={() => void handleLoadMoreRows()}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  {isLoadingMoreRows ? 'Loading more...' : 'Load More Rows'}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
