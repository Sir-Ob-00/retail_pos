import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { expectedCash, roundCash } from '../context/shiftLedger'
import { useSales } from '../context/useSales'
import { formatMoney } from '../data/mockSales'
import type { CashierShift } from '../types'

export function ShiftSummary({ shift, timezone }: { shift: CashierShift; timezone?: string }) {
  const money = (value: number) => `${shift.currency} ${formatMoney(value)}`
  const variance =
    shift.countedCash === undefined
      ? undefined
      : roundCash(shift.countedCash - expectedCash(shift))
  const date = (value: string) =>
    new Date(value).toLocaleString('en-GB', {
      timeZone: timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  const rows: [string, string][] = [
    ['Opening float', money(shift.openingFloat)],
    ['Cash sales', money(shift.cashSales)],
    ['Cash refunds', money(shift.cashRefunds)],
    ['Expected cash', money(expectedCash(shift))],
    ['Card / MoMo', money(shift.nonCashSales)],
    ['Completed sales', String(shift.saleCount)],
  ]
  if (shift.countedCash !== undefined) rows.push(['Counted cash', money(shift.countedCash)])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="font-mono">
          {shift.id} · {shift.tillCode} · {shift.cashierName}
        </span>
        <span>
          Opened {date(shift.openedAt)}
          {shift.closedAt ? ` · Closed ${date(shift.closedAt)}` : ''}
        </span>
      </div>
      {shift.syncNote && <p className="text-xs text-amber-800">{shift.syncNote}</p>}
      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-divider/70 bg-app/50 px-3 py-2">
            <dt className="text-[11px] text-ink-muted">{label}</dt>
            <dd className="mt-0.5 text-xs sm:text-sm font-bold text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {variance !== undefined && (
        <p
          className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
            variance === 0
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {variance === 0
            ? 'Balanced — counted cash matches expected cash.'
            : `${variance < 0 ? 'Shortage' : 'Surplus'}: ${money(Math.abs(variance))}`}
        </p>
      )}
      {shift.closingNote && (
        <p className="text-xs text-ink">
          <strong>Closing note:</strong> {shift.closingNote}
        </p>
      )}
    </div>
  )
}

export function CashierShiftPanel({ hasBasket }: { hasBasket: boolean }) {
  const { session, user } = useAuth()
  const { activeShift, shifts, openCashierShift, closeCashierShift } = useSales()
  const [floatInput, setFloatInput] = useState('')
  const [countedInput, setCountedInput] = useState('')
  const [note, setNote] = useState('')
  const [showDetails, setShowDetails] = useState(false)
  const [closing, setClosing] = useState(false)
  const [showLastClosed, setShowLastClosed] = useState(false)
  const [error, setError] = useState('')

  const business = session?.activeBusiness
  const branch = session?.activeBranch || business?.branches[0]
  const currency = activeShift?.currency || business?.currency || 'GHS'
  const lastClosed = shifts.find(
    (s) =>
      s.closedAt &&
      s.businessId === business?.businessId &&
      s.branchId === branch?.id &&
      s.cashierId === user?.id,
  )
  const variance =
    activeShift && countedInput.trim() && Number.isFinite(Number(countedInput))
      ? roundCash(Number(countedInput) - expectedCash(activeShift))
      : undefined

  const handleOpen = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      if (!floatInput.trim()) throw new Error('Enter the opening float (use 0 if none).')
      openCashierShift(Number(floatInput))
      setFloatInput('')
      setShowLastClosed(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open shift.')
    }
  }

  const handleClose = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      if (hasBasket) throw new Error('Complete or clear the cart before closing the shift.')
      if (!countedInput.trim()) throw new Error('Enter the cash counted in the drawer.')
      closeCashierShift(Number(countedInput), note)
      setClosing(false)
      setShowDetails(false)
      setCountedInput('')
      setNote('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close shift.')
    }
  }

  return (
    <section
      aria-label="Cashier shift"
      className="mb-3.5 rounded-xl border border-divider bg-surface px-4 py-2.5 space-y-3"
    >
      {activeShift ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm min-w-0">
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              Shift Open
            </span>
            <span className="font-mono text-xs text-ink-muted">{activeShift.tillCode}</span>
            <span className="text-ink tabular-nums">
              Expected cash:{' '}
              <strong className="text-black">
                {currency} {formatMoney(expectedCash(activeShift))}
              </strong>
            </span>
            <span className="text-xs text-ink-muted tabular-nums">
              {activeShift.saleCount} {activeShift.saleCount === 1 ? 'sale' : 'sales'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowDetails((prev) => !prev)
                setClosing(false)
              }}
              className="h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink hover:bg-app transition cursor-pointer"
            >
              {showDetails ? 'Hide Details' : 'Shift Details'}
            </button>
            <button
              type="button"
              disabled={hasBasket}
              title={hasBasket ? 'Clear or complete the cart before closing shift' : undefined}
              onClick={() => {
                setClosing((prev) => !prev)
                setShowDetails(false)
                setError('')
              }}
              className="h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:border-rose-300 hover:text-rose-700 disabled:opacity-45 transition cursor-pointer"
            >
              {closing ? 'Cancel' : 'Close Shift'}
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleOpen}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
              Shift Closed
            </span>
            <span className="font-medium text-ink">{branch?.name || 'Select a shop'}</span>
            {lastClosed && (
              <button
                type="button"
                onClick={() => setShowLastClosed((prev) => !prev)}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {showLastClosed ? 'Hide last shift' : 'Last shift summary'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              aria-label={`Opening float (${currency})`}
              type="number"
              min="0"
              max="999999999"
              step="0.01"
              required
              placeholder={`Opening float (${currency})`}
              value={floatInput}
              onChange={(e) => setFloatInput(e.target.value)}
              className="h-8.5 w-44 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm text-ink tabular-nums placeholder:text-xs focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={!user || !branch}
              className="h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 transition cursor-pointer whitespace-nowrap"
            >
              Open Shift
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </p>
      )}

      {activeShift && showDetails && (
        <div className="border-t border-divider/70 pt-3">
          <ShiftSummary shift={activeShift} timezone={business?.timezone} />
        </div>
      )}

      {!activeShift && lastClosed && showLastClosed && (
        <div className="border-t border-divider/70 pt-3 space-y-2">
          <ShiftSummary shift={lastClosed} timezone={business?.timezone} />
          <Link to="/reports" className="inline-block text-xs font-semibold text-primary hover:underline">
            View shift reports →
          </Link>
        </div>
      )}

      {activeShift && closing && (
        <form onSubmit={handleClose} className="border-t border-divider/70 pt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4 space-y-1">
              <label htmlFor="shift-counted-cash" className="text-xs font-semibold text-ink">
                Counted Drawer Cash ({currency})
              </label>
              <input
                id="shift-counted-cash"
                type="number"
                min="0"
                max="999999999"
                step="0.01"
                required
                placeholder={expectedCash(activeShift).toFixed(2)}
                value={countedInput}
                onChange={(e) => setCountedInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink tabular-nums focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="shift-closing-note" className="text-xs font-semibold text-ink">
                Closing Note {variance !== undefined && variance !== 0 ? '(required)' : '(optional)'}
              </label>
              <input
                id="shift-closing-note"
                type="text"
                maxLength={500}
                required={variance !== undefined && variance !== 0}
                placeholder="Notes on drawer count or variance..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={hasBasket}
                className="h-9 w-full rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 transition cursor-pointer"
              >
                Confirm &amp; Close
              </button>
            </div>
          </div>

          {variance !== undefined && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                variance === 0 ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {variance === 0
                ? 'Balanced — matches expected cash.'
                : `${variance < 0 ? 'Shortage' : 'Surplus'}: ${currency} ${formatMoney(Math.abs(variance))}`}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
