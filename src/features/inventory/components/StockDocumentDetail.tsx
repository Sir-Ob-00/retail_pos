import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { downloadCsvFile, escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  CheckIcon,
  DownloadIcon,
  PrinterIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { staleStockLines } from '../context/stockLedger'
import { useInventory } from '../context/useInventory'
import type { StockDocument, StockDocumentAction, StockDocumentStatus } from '../types'

const primaryButton =
  'inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer'
const secondaryButton =
  'inline-flex items-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app disabled:opacity-40 transition cursor-pointer'
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`

function docStatusPill(status: StockDocumentStatus) {
  if (status === 'Posted') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Approved') return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
  if (status === 'In Review') return 'bg-amber-50 text-amber-800 border border-amber-200/80'
  if (status === 'Cancelled') return 'bg-rose-50 text-rose-700 border border-rose-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function StockDocumentDetail({
  document,
  onClose,
}: {
  document: StockDocument
  onClose?: () => void
}) {
  const inventory = useInventory()
  const { session } = useAuth()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const editable = document.status === 'Draft' && inventory.canEdit
  const terminal = document.status === 'Posted' || document.status === 'Cancelled'
  const stale = staleStockLines(inventory, document)
  const staleIds = new Set(stale.map((line) => line.balanceId))
  const counted = document.lines.filter((line) => line.counted !== null)
  const remainingBlank = document.lines.filter((line) => line.counted === null)
  const changed = counted.filter((line) => line.counted !== line.expected)
  const net = counted.reduce((total, line) => total + line.counted! - line.expected, 0)
  const unitsAdded = changed.reduce((sum, line) => sum + Math.max(0, line.counted! - line.expected), 0)

  const timezone = session?.activeBusiness.timezone
  const date = (at: string) =>
    new Date(at).toLocaleString('en-GB', {
      timeZone: timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  const run = (action: StockDocumentAction) => {
    setError('')
    setNotice('')
    try {
      inventory.transitionDocument(document.id, action)
      const messages: Record<StockDocumentAction, string> = {
        submit: 'Submitted for review. Stock has not changed yet.',
        approve: 'Entry approved. Post it to update live shop stock.',
        post: 'Entry posted. Shop stock and ledger movements are updated.',
        recount: 'Changed lines refreshed. Enter fresh quantities and submit for review again.',
        edit: 'Returned to draft. Previous approval has been cleared.',
        cancel: 'Entry cancelled. Stock has not changed.',
      }
      setNotice(messages[action])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update this stock entry.')
    }
  }

  const update = (patch: Parameters<typeof inventory.updateDraft>[1]) => {
    setError('')
    setNotice('')
    try {
      inventory.updateDraft(document.id, patch)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save draft.')
    }
  }

  const handleMatchRemaining = () => {
    if (!editable || remainingBlank.length === 0) return
    const quantities = Object.fromEntries(
      remainingBlank.map((line) => [line.balanceId, Math.max(0, line.expected)]),
    )
    update({ quantities })
  }

  const handleExportCsv = () => {
    downloadCsvFile(`${document.id.toLowerCase()}.csv`, [
      ['Sheet ID', 'Type', 'Shop', 'Reference', 'Status', 'Product', 'SKU', 'Unit', 'Expected (App)', 'Counted (Shop)', 'Variance'],
      ...document.lines.map((line) => [
        document.id,
        document.kind === 'opening' ? 'Opening Stock' : 'Count Sheet',
        document.branchName,
        document.reference,
        document.status,
        line.productName,
        line.sku,
        line.unit || 'Each',
        line.expected,
        line.counted === null ? '' : line.counted,
        line.counted === null ? '' : line.counted - line.expected,
      ]),
    ])
    setNotice(`Exported ${document.id} (${document.lines.length} products) to CSV.`)
  }

  const handlePrint = () => {
    const heading = document.kind === 'opening' ? 'Opening Stock Sheet' : 'Physical Stock Count Sheet'
    const rowsHtml = document.lines
      .map((line) => {
        const variance = line.counted === null ? '—' : signed(line.counted - line.expected)
        return `
        <tr>
          <td><strong>${escapeHtml(line.productName)}</strong><br/><span class="muted">${escapeHtml(line.sku)} · ${escapeHtml(line.unit || 'Each')}</span></td>
          <td class="right">${line.expected}</td>
          <td class="right bold">${line.counted === null ? '________' : line.counted}</td>
          <td class="right">${variance}</td>
        </tr>`
      })
      .join('')

    try {
      printHtmlDocument(
        `${heading} ${document.id}`,
        `
        <div class="doc">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px;">
            <div>
              <h1>${heading}</h1>
              <div class="muted">${escapeHtml(document.branchName)} · ${escapeHtml(document.reference)}</div>
            </div>
            <div style="text-align:right;">
              <div class="bold" style="font-size:15px;">${escapeHtml(document.id)}</div>
              <span class="badge">${escapeHtml(document.status)}</span>
            </div>
          </div>
          <div style="font-size:12px;margin-bottom:12px;" class="muted">
            Created by ${escapeHtml(document.createdBy)} · ${escapeHtml(date(document.createdAt))}
          </div>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th class="right">In App</th>
                <th class="right">${document.kind === 'opening' ? 'Opening Qty' : 'Shop Count'}</th>
                <th class="right">Variance</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${document.note ? `<p style="font-size:12px;margin-top:12px;"><strong>Notes:</strong> ${escapeHtml(document.note)}</p>` : ''}
        </div>`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to print this count sheet.')
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    run('submit')
  }

  return (
    <section
      aria-label="Stock entry details"
      className="rounded-xl border border-divider bg-surface shadow-2xs overflow-hidden"
    >
      {/* Header Band */}
      <div className="border-b border-divider bg-gray-200/80 px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-bold text-ink break-words">
                {document.reference}
              </h2>
              <span className="font-mono text-[11px] font-semibold text-ink-muted">
                {document.id}
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${docStatusPill(
                  document.status,
                )}`}
              >
                {document.status}
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {document.branchName} · Created by {document.createdBy} · {date(document.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              title="Print count sheet"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-200/80 bg-violet-50 px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition cursor-pointer"
            >
              <PrinterIcon className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              title="Export CSV"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>CSV</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close count sheet"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <ol aria-label="Stock entry stages" className="flex flex-wrap gap-2 text-xs font-semibold">
          {(['Draft', 'In Review', 'Approved', 'Posted'] as const).map((stage, index) => (
            <li
              key={stage}
              aria-current={document.status === stage ? 'step' : undefined}
              className={`rounded-lg px-2.5 py-1 ${
                document.status === stage
                  ? 'bg-primary text-on-primary'
                  : 'border border-divider bg-surface/80 text-ink-muted'
              }`}
            >
              {index + 1}. {stage}
            </li>
          ))}
        </ol>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        {error && (
          <Alert variant="danger" onDismiss={() => setError('')} className="text-xs sm:text-sm">
            {error}
          </Alert>
        )}
        {notice && (
          <Alert variant="success" onDismiss={() => setNotice('')} className="text-xs sm:text-sm">
            {notice}
          </Alert>
        )}
        {!terminal && stale.length > 0 && (
          <Alert variant="warning" title="Stock changed while this entry was open">
            {stale.length} product balance(s) changed. Previous approval cannot be used.{' '}
            {document.kind === 'opening'
              ? 'If stock has already been established, cancel this entry and create a new one for eligible products.'
              : 'Refresh the affected lines, recount them, and submit for review again.'}
            {inventory.canEdit && (
              <button
                type="button"
                onClick={() => run('recount')}
                className="mt-2 block font-bold underline cursor-pointer"
              >
                Refresh affected lines &amp; recount
              </button>
            )}
          </Alert>
        )}

        {/* 4 Compact Uniform Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-divider bg-surface px-3.5 py-2.5">
            <p className="text-[11px] font-bold text-black">
              {document.kind === 'opening' ? 'Products entered' : 'Products counted'}
            </p>
            <p className="mt-0.5 font-heading text-base font-extrabold tabular-nums text-ink">
              {counted.length} / {document.lines.length}
            </p>
          </div>
          <div className="rounded-xl border border-divider bg-surface px-3.5 py-2.5">
            <p className="text-[11px] font-bold text-black">With variance</p>
            <p
              className={`mt-0.5 font-heading text-base font-extrabold tabular-nums ${
                changed.length > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {changed.length}
            </p>
          </div>
          <div className="rounded-xl border border-divider bg-surface px-3.5 py-2.5">
            <p className="text-[11px] font-bold text-black">Units added</p>
            <p className="mt-0.5 font-heading text-base font-extrabold tabular-nums text-emerald-700">
              {unitsAdded}
            </p>
          </div>
          <div className="rounded-xl border border-divider bg-surface px-3.5 py-2.5">
            <p className="text-[11px] font-bold text-black">Net adjustment</p>
            <p
              className={`mt-0.5 font-heading text-base font-extrabold tabular-nums ${
                net < 0 ? 'text-rose-700' : net > 0 ? 'text-emerald-700' : 'text-ink'
              }`}
            >
              {signed(net)}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Sheet Line Items ({document.lines.length})
            </span>
            {editable && document.kind === 'count' && remainingBlank.length > 0 && (
              <button
                type="button"
                onClick={handleMatchRemaining}
                className="inline-flex h-7.5 items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              >
                <CheckIcon className="h-3 w-3" />
                <span>Match Remaining ({remainingBlank.length})</span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-divider overflow-hidden">
            <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_6.5rem_11rem_6.5rem] gap-3 border-b border-divider bg-app/50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <span>Product</span>
              <span className="text-right">In App</span>
              <span>{document.kind === 'opening' ? 'Opening quantity' : 'Counted quantity'}</span>
              <span className="text-right">Variance</span>
            </div>

            <div className="divide-y divide-divider/60">
              {document.lines.map((line) => {
                const variance = line.counted === null ? null : line.counted - line.expected
                const current = inventory.balances.find((b) => b.id === line.balanceId)
                const isMatched = line.counted !== null && line.counted === line.expected
                return (
                  <div
                    key={line.balanceId}
                    className={`grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_6.5rem_11rem_6.5rem] gap-3 px-3.5 py-3 items-center ${
                      !terminal && staleIds.has(line.balanceId) ? 'bg-amber-50/50' : ''
                    }`}
                  >
                    <div className="col-span-2 sm:col-span-1 flex items-center gap-3 min-w-0">
                      <ThumbnailImage
                        src={line.image}
                        alt={line.productName}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{line.productName}</p>
                        <p className="text-[11px] font-mono text-ink-muted truncate">
                          {line.sku} &middot; {line.unit || 'Each'}
                        </p>
                        {!terminal && staleIds.has(line.balanceId) && (
                          <p className="text-[11px] font-medium text-amber-800">
                            Changed · now {current?.onHand ?? 'unavailable'} {line.unit || 'Each'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="sm:text-right">
                      <span className="sm:hidden block text-[11px] text-ink-muted">In App</span>
                      <span className="text-sm font-semibold text-ink tabular-nums">
                        {line.expected}
                      </span>
                    </div>

                    <div>
                      <label
                        className="sm:sr-only block text-[11px] text-ink-muted mb-1"
                        htmlFor={`${document.id}-${line.balanceId}`}
                      >
                        {document.kind === 'opening' ? 'Opening quantity' : 'Counted quantity'}
                        <span className="sr-only"> for {line.productName}</span>
                      </label>
                      {editable ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            id={`${document.id}-${line.balanceId}`}
                            type="number"
                            min="0"
                            max="999999999"
                            step="1"
                            required
                            value={line.counted ?? ''}
                            onChange={(e) =>
                              update({
                                quantities: {
                                  [line.balanceId]:
                                    e.target.value === '' ? null : Number(e.target.value),
                                },
                              })
                            }
                            className="h-9 min-w-0 flex-1 rounded-lg border border-divider bg-surface px-2.5 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                            placeholder="Not entered"
                          />
                          {document.kind === 'count' && (
                            <button
                              type="button"
                              onClick={() =>
                                update({
                                  quantities: {
                                    [line.balanceId]: Math.max(0, line.expected),
                                  },
                                })
                              }
                              title="Matches app stock"
                              aria-label={`Confirm ${line.productName} matches app stock`}
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                                isMatched
                                  ? 'border-emerald-500 bg-emerald-600 text-white'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <CheckIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span
                          id={`${document.id}-${line.balanceId}`}
                          className="text-sm font-bold text-ink tabular-nums"
                        >
                          {line.counted ?? 'Not entered'}
                        </span>
                      )}
                    </div>

                    <div className="col-span-2 sm:col-span-1 flex sm:justify-end justify-between">
                      <span className="sm:hidden text-xs text-ink-muted">Variance</span>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          variance === null
                            ? 'text-ink-muted'
                            : variance === 0
                              ? 'text-emerald-700'
                              : variance < 0
                                ? 'text-rose-700'
                                : 'text-sky-700'
                        }`}
                      >
                        {variance === null
                          ? '—'
                          : variance === 0
                            ? 'Matched'
                            : signed(variance)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div>
            <label htmlFor={`${document.id}-note`} className="block text-xs font-semibold text-ink mb-1.5">
              {document.kind === 'count' ? 'Variance explanation / count notes' : 'Opening-stock notes'}{' '}
              <span className="font-normal text-ink-muted">
                {document.kind === 'count' && changed.length > 0 ? '(required)' : '(optional)'}
              </span>
            </label>
            {editable ? (
              <textarea
                id={`${document.id}-note`}
                value={document.note}
                onChange={(e) => update({ note: e.target.value })}
                maxLength={2000}
                required={document.kind === 'count' && changed.length > 0}
                rows={2}
                className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                placeholder="Explain shortages, surplus, damage, or the source of these opening balances..."
              />
            ) : (
              <p
                id={`${document.id}-note`}
                className="rounded-lg border border-divider/70 bg-app/35 px-3 py-2 text-xs sm:text-sm text-ink whitespace-pre-wrap break-words"
              >
                {document.note || 'No notes recorded.'}
              </p>
            )}
          </div>

          {!terminal && (
            <div className="space-y-3 pt-2 border-t border-divider/60">
              <p className="text-xs text-ink-muted">
                {editable
                  ? 'Enter a whole quantity for every selected product (use 0 for none). Your draft is saved automatically.'
                  : document.status === 'In Review'
                    ? 'Review app quantities, shop counts, and variances before approving. Live stock stays unchanged until posted.'
                    : 'Approved quantities will replace live shop balances when posted.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {editable && (
                  <button type="submit" className={primaryButton} disabled={stale.length > 0}>
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Submit for review</span>
                  </button>
                )}
                {document.status === 'In Review' && inventory.canApprove && (
                  <button
                    type="button"
                    className={primaryButton}
                    disabled={stale.length > 0}
                    onClick={() => run('approve')}
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Approve entry</span>
                  </button>
                )}
                {document.status === 'Approved' && inventory.canApprove && (
                  <button
                    type="button"
                    className={primaryButton}
                    disabled={stale.length > 0}
                    onClick={() => run('post')}
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>
                      Post {document.kind === 'opening' ? 'opening balances' : 'count adjustments'}
                    </span>
                  </button>
                )}
                {!editable && inventory.canEdit && document.status !== 'Draft' && (
                  <button type="button" className={secondaryButton} onClick={() => run('edit')}>
                    Return to draft
                  </button>
                )}
                {inventory.canEdit && (
                  <button type="button" className={secondaryButton} onClick={() => run('cancel')}>
                    Cancel entry
                  </button>
                )}
              </div>
              {!inventory.canApprove && document.status !== 'Draft' && (
                <p className="text-xs text-ink-muted">
                  An owner or branch manager must approve and post this entry.{' '}
                  <Link to="/approvals" className="font-semibold text-primary hover:underline">
                    View approvals
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </form>

        {document.status === 'Posted' && (
          <Alert variant="success" title="Stock entry posted">
            {document.postedBy} posted this entry {document.postedAt && date(document.postedAt)}.{' '}
            {changed.length === 0 && document.kind === 'count'
              ? 'All quantities matched; no adjustment movements were needed.'
              : 'Live shop balances and movement history have been updated.'}{' '}
            This sheet is now read-only.
            <Link to="/inventory" className="mt-2 block font-bold underline">
              View Stock Counts
            </Link>
          </Alert>
        )}

        {document.status === 'Cancelled' && (
          <Alert variant="info">This entry was cancelled without changing stock.</Alert>
        )}

        <details className="rounded-xl border border-divider/80 bg-app/30 px-4 py-2.5">
          <summary className="text-xs font-semibold text-ink cursor-pointer">
            Activity Log ({document.history.length})
          </summary>
          <ol className="mt-2.5 space-y-1.5 border-t border-divider/60 pt-2.5">
            {document.history.map((event, index) => (
              <li key={index} className="text-xs text-ink-muted">
                <strong className="text-ink">{event.action}</strong> &middot; {event.actor} &middot;{' '}
                {date(event.at)}
              </li>
            ))}
          </ol>
        </details>
      </div>
    </section>
  )
}
