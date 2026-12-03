import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Input } from '../../../shared/ui/Input'
import { useAuth } from '../../auth/context/useAuth'
import { expectedCash, roundCash } from '../context/shiftLedger'
import { useSales } from '../context/useSales'
import { formatMoney } from '../data/mockSales'
import type { CashierShift } from '../types'

const actionClass = 'rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
const secondaryClass = 'rounded-lg border border-divider px-4 py-2.5 text-sm font-semibold text-ink hover:bg-app cursor-pointer'

export function ShiftSummary({ shift, timezone }: { shift: CashierShift; timezone?: string }) {
  const money = (value: number) => `${shift.currency} ${formatMoney(value)}`
  const variance = shift.countedCash === undefined ? undefined : roundCash(shift.countedCash - expectedCash(shift))
  const date = (value: string) => new Date(value).toLocaleString('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' })
  const rows: [string, string][] = [
    ['Opening float', money(shift.openingFloat)],
    ['Cash sales (after change)', money(shift.cashSales)],
    ['Cash refunds paid', money(shift.cashRefunds)],
    ['Expected cash', money(expectedCash(shift))],
    ['Card / Mobile Money sales', money(shift.nonCashSales)],
    ['Completed sales', String(shift.saleCount)],
  ]
  if (shift.countedCash !== undefined) rows.push(['Counted cash', money(shift.countedCash)])
  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-muted break-words">{shift.id} · {shift.branchName} · {shift.tillCode} · {shift.cashierName}</p>
      <p className="text-xs text-ink-muted">Opened {date(shift.openedAt)}{shift.closedAt ? ` · Closed ${date(shift.closedAt)}` : ''}</p>
      {shift.syncNote && <p className="text-sm text-amber-700">{shift.syncNote}</p>}
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([label, value]) => <div key={label} className="rounded-lg bg-app p-3"><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-1 text-sm font-bold text-ink tabular-nums">{value}</dd></div>)}
      </dl>
      {variance !== undefined && <p className={`rounded-lg border p-3 text-sm font-semibold ${variance === 0 ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
        {variance === 0 ? 'Balanced — counted cash matches expected cash.' : `${variance < 0 ? 'Shortage' : 'Surplus'}: ${money(Math.abs(variance))}`}
      </p>}
      {shift.closingNote && <p className="text-sm text-ink whitespace-pre-wrap break-words"><strong>Closing note:</strong> {shift.closingNote}</p>}
    </div>
  )
}

export function CashierShiftPanel({ hasBasket }: { hasBasket: boolean }) {
  const { session, user } = useAuth()
  const { activeShift, shifts, openCashierShift, closeCashierShift } = useSales()
  const [floatInput, setFloatInput] = useState('')
  const [countedInput, setCountedInput] = useState('')
  const [note, setNote] = useState('')
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const business = session?.activeBusiness
  const branch = session?.activeBranch || business?.branches[0]
  const currency = activeShift?.currency || business?.currency || 'GHS'
  const lastClosed = shifts.find((s) => s.closedAt && s.businessId === business?.businessId && s.branchId === branch?.id && s.cashierId === user?.id)
  const variance = activeShift && countedInput.trim() && Number.isFinite(Number(countedInput))
    ? roundCash(Number(countedInput) - expectedCash(activeShift)) : undefined

  const handleOpen = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      if (!floatInput.trim()) throw new Error('Enter the opening float, including 0 if no float is needed.')
      openCashierShift(Number(floatInput))
      setFloatInput('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not open shift.') }
  }
  const handleClose = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      if (hasBasket) throw new Error('Complete or clear the current basket before closing the shift.')
      if (!countedInput.trim()) throw new Error('Enter the cash counted in the drawer.')
      closeCashierShift(Number(countedInput), note)
      setClosing(false)
      setCountedInput('')
      setNote('')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not close shift.') }
  }

  return (
    <section aria-label="Cashier shift" className="mb-4 rounded-xl border border-primary/25 bg-surface p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-base font-bold text-ink">{activeShift ? 'Shift open' : 'Open your cashier shift'}</h1>
          <p className="mt-1 text-xs text-ink-muted">{branch?.name || 'Select a shop'} · {user?.fullName || 'Sign in to begin'}</p>
        </div>
        {activeShift && <button type="button" className={secondaryClass} disabled={hasBasket} onClick={() => { setClosing(!closing); setError('') }}>
          {closing ? 'Cancel closing' : 'Close shift'}
        </button>}
      </div>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {activeShift ? <>
        <ShiftSummary shift={activeShift} timezone={business?.timezone} />
        {hasBasket && <p className="text-xs text-ink-muted">Complete or clear the basket before closing this shift.</p>}
        {closing && <form onSubmit={handleClose} className="border-t border-divider pt-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Count the cash drawer</h2>
          <p className="text-xs text-ink-muted">Include the opening float. Card and Mobile Money payments are excluded from expected cash.</p>
          <Input label={`Counted cash (${currency})`} type="number" min="0" max="999999999" step="0.01" required value={countedInput} onChange={(e) => setCountedInput(e.target.value)} />
          {variance !== undefined && <p role="status" className={`text-sm font-semibold ${variance === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
            {variance === 0 ? 'Balanced' : `${variance < 0 ? 'Shortage' : 'Surplus'}: ${currency} ${formatMoney(Math.abs(variance))}`}
          </p>}
          <label className="block text-xs font-semibold text-ink" htmlFor="shift-closing-note">Closing note {variance !== undefined && variance !== 0 ? '(required for variance)' : '(optional)'}</label>
          <textarea id="shift-closing-note" maxLength={1000} required={variance !== undefined && variance !== 0} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:outline-primary" rows={2} />
          <p className="text-xs text-ink-muted">Confirming closes this shift. New sales will require a new shift.</p>
          <button className={actionClass} disabled={hasBasket} type="submit">Confirm &amp; close shift</button>
        </form>}
      </> : <>
        {lastClosed && <div className="rounded-lg border border-divider p-3 space-y-3"><h2 className="text-sm font-bold text-ink">Last shift closing summary</h2><ShiftSummary shift={lastClosed} timezone={business?.timezone} /><Link to="/reports" className="inline-block text-xs font-semibold text-primary underline">View shift reports</Link></div>}
        <form onSubmit={handleOpen} className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="sm:max-w-xs w-full"><Input label={`Opening float (${currency})`} helperText="Cash already in the drawer before trading. Enter 0 if none." type="number" min="0" max="999999999" step="0.01" required value={floatInput} onChange={(e) => setFloatInput(e.target.value)} /></div>
          <button className={actionClass} type="submit" disabled={!user || !branch}>Open shift</button>
        </form>
        <p className="text-xs text-ink-muted">Open a shift before completing a sale. Shifts, receipts and queued events are saved in this browser across refreshes.</p>
      </>}
    </section>
  )
}
