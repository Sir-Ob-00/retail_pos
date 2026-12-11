import { can, requireCapability } from '../../auth/lib/permissions'
import type { InventoryActor } from '../../inventory/types'
import type { CashierShift, SaleRecord } from '../../sales/types'
import { openShift, closeShift } from '../../sales/context/shiftLedger'
import type { DemoState } from '../types'
import { postSale } from '../lib/operations'
import { branchCatalogue, productPrice } from '../lib/pricing'
import type { DemoTill, DemoOutboxEvent, DemoSyncOutcome } from './types'

export const DEMO_PERMIT_MS = 8 * 60 * 60 * 1000
const after = (at: string, ms: number) => new Date(Date.parse(at) + ms).toISOString()
export const pendingEvent = (event: DemoOutboxEvent) => ['queued', 'sending', 'retry'].includes(event.status)
export const canReachDemoServer = (till: DemoTill) => till.networkOnline && till.connection === 'online'
export const validPermit = (till: DemoTill, cashierId: string, at: string) => !till.revoked && Date.parse(till.permits[cashierId]?.expiresAt ?? '') > Date.parse(at)

function device(state: DemoState, code: string) {
  const till = state.tills.find((t) => t.code === code)
  if (!till) throw new Error('Select an enrolled till before checkout or sync.')
  return till
}
function assigned(till: DemoTill, actor: InventoryActor) {
  if (!actor.branchIds.includes(till.branchId)) throw new Error('This till is outside your assigned shops.')
  if (!can(actor.role, 'checkout') && !can(actor.role, 'tills.view')) throw new Error('Your role cannot operate or synchronise tills.')
}
const replaceTill = (state: DemoState, till: DemoTill): DemoState => ({ ...state, tills: state.tills.map((t) => t.code === till.code ? till : t) })

export function renewPermit(state: DemoState, code: string, actor: InventoryActor, at: string, taxConfig?: DemoTill['taxConfig']): DemoState {
  requireCapability(actor.role, 'checkout')
  const till = device(state, code)
  assigned(till, actor)
  if (!canReachDemoServer(till) || till.revoked) throw new Error('Reconnect to the demo server and use an authorised till before renewing checkout permission.')
  return replaceTill(state, { ...till, catalogue: branchCatalogue(state.products, till.branchId), cachedStock: Object.fromEntries(state.balances.filter((b) => b.branchId === till.branchId).map((b) => [b.productId!, b.onHand])), taxConfig: taxConfig ?? till.taxConfig, businessConfig: actor.currency ? { currency: actor.currency, timezone: actor.timezone || 'Africa/Accra' } : till.businessConfig,
    permits: { ...till.permits, [actor.id]: { id: `PERMIT-${code}-${actor.id}-${at}`, issuedAt: at, expiresAt: after(at, DEMO_PERMIT_MS) } } })
}

export function changeConnection(state: DemoState, code: string, mode: 'online' | 'offline' | 'server_error', actor: InventoryActor, at: string): DemoState {
  const till = device(state, code)
  assigned(till, actor)
  const pending = state.outbox.some((event) => event.tillCode === code && pendingEvent(event))
  const next: DemoTill = { ...till, networkOnline: mode !== 'offline', connection: mode === 'server_error' ? 'error' : mode === 'online' && pending && till.autoSync ? 'reconnecting' : mode,
    nextActionAt: mode === 'online' && pending && till.autoSync ? after(at, 300) : undefined,
    retryAt: mode === 'server_error' ? after(at, 10000) : undefined,
    lastError: mode === 'server_error' ? 'Network connected, but the demo server is unavailable. Cash sales can queue with a valid permit.' : undefined }
  // Snapshot only while leaving a working connection. Never refresh a cache
  // from live server/catalogue records during an outage.
  if (mode !== 'online' && canReachDemoServer(till)) {
    next.catalogue = branchCatalogue(state.products, till.branchId)
    next.cachedStock = Object.fromEntries(state.balances.filter((b) => b.branchId === till.branchId).map((b) => [b.productId!, b.onHand]))
  }
  return { ...replaceTill(state, next), outbox: state.outbox.map((event) => event.tillCode === code && event.status === 'sending' ? { ...event, status: 'retry' } : event) }
}

export function configureSync(state: DemoState, code: string, patch: { nextOutcome?: DemoSyncOutcome; autoSync?: boolean }, actor: InventoryActor): DemoState {
  const till = device(state, code)
  assigned(till, actor)
  if (patch.nextOutcome && !['success', 'server_error', 'review', 'lost_ack'].includes(patch.nextOutcome)) throw new Error('Unknown demo upload outcome.')
  return replaceTill(state, { ...till, ...patch })
}
export function expirePermit(state: DemoState, code: string, actor: InventoryActor, at: string): DemoState {
  requireCapability(actor.role, 'checkout')
  const till = device(state, code)
  assigned(till, actor)
  if (!till.permits[actor.id]) throw new Error('Open a shift online first to obtain your demo offline authorisation.')
  return replaceTill(state, { ...till, permits: { ...till.permits, [actor.id]: { ...till.permits[actor.id], expiresAt: after(at, -1000) } } })
}
export function requestSync(state: DemoState, code: string, actor: InventoryActor, at: string): DemoState {
  const till = device(state, code)
  assigned(till, actor)
  if (!till.networkOnline) throw new Error('Reconnect the network before retrying an upload. The queue remains saved.')
  if (['reconnecting', 'syncing'].includes(till.connection)) return state
  return replaceTill(state, { ...till, connection: 'reconnecting', nextActionAt: after(at, 300), retryAt: undefined, lastError: undefined })
}

function refreshShiftSync(state: DemoState): DemoState {
  return { ...state, shifts: state.shifts.map((shift) => {
    const events = state.outbox.filter((event) => event.payload.shift?.id === shift.id || event.payload.sale?.shiftId === shift.id)
    const review = events.some((event) => event.status === 'review')
    const queued = events.some(pendingEvent)
    return { ...shift, syncState: review ? 'review' : queued ? 'queued' : 'synced', syncNote: review ? 'Provisional: a recorded transaction still needs manager review.' : queued ? 'Provisional: locally recorded events are awaiting confirmation.' : undefined }
  }) }
}

function appendEvent(state: DemoState, code: string, actor: InventoryActor, type: DemoOutboxEvent['type'], payload: DemoOutboxEvent['payload'], at: string): DemoState {
  const till = device(state, code)
  const accepted = canReachDemoServer(till)
  const id = `EVT-${code}-${till.nextEventSequence}`
  const fingerprint = JSON.stringify({ type, payload })
  const event: DemoOutboxEvent = { id, tillCode: code, branchId: till.branchId, cashierId: actor.id, sequence: till.nextEventSequence, createdAt: at, type, payload: structuredClone(payload), fingerprint, status: accepted ? 'accepted' : 'queued', attempts: accepted ? 1 : 0, acknowledgedAt: accepted ? at : undefined }
  const next = replaceTill(state, { ...till, nextEventSequence: till.nextEventSequence + 1, lastSyncAt: accepted ? at : till.lastSyncAt })
  return refreshShiftSync({ ...next, outbox: [...next.outbox, event], serverOutcomes: accepted ? { ...next.serverOutcomes, [id]: { fingerprint, status: 'accepted', committedAt: at } } : next.serverOutcomes })
}

export function openCheckoutShift(state: DemoState, shift: CashierShift, actor: InventoryActor, at: string, taxConfig?: DemoTill['taxConfig']): DemoState {
  requireCapability(actor.role, 'checkout')
  const till = device(state, shift.tillCode)
  assigned(till, actor)
  if (till.revoked) throw new Error('This till is revoked. An owner must re-authorise it online.')
  if (!canReachDemoServer(till) && !validPermit(till, actor.id, at)) throw new Error('Offline authorisation is missing or expired. Reconnect and renew before opening a shift.')
  if (shift.cashierId !== actor.id || shift.branchId !== till.branchId || shift.businessId !== actor.businessId) throw new Error('Shift identity does not match this cashier, shop and till.')
  if (!canReachDemoServer(till) && till.businessConfig && (shift.currency !== till.businessConfig.currency || (shift.timezone && shift.timezone !== till.businessConfig.timezone))) throw new Error('Reconnect to load the updated business currency and timezone before opening a new shift.')
  let next = canReachDemoServer(till) ? renewPermit(state, till.code, actor, at, taxConfig) : state
  next = replaceTill(next, { ...device(next, till.code), autoSync: true })
  next = { ...next, shifts: openShift(next.shifts, shift) }
  return appendEvent(next, till.code, actor, 'shift.opened', { shift }, at)
}

export function recordCheckout(state: DemoState, input: SaleRecord, actor: InventoryActor, at: string): DemoState {
  const till = device(state, input.tillCode)
  assigned(till, actor)
  if (till.revoked) throw new Error('This till is revoked. Pending records are preserved, but new checkout is blocked.')
  const offline = !canReachDemoServer(till)
  if (offline && !validPermit(till, actor.id, at)) throw new Error('Offline authorisation expired. Reconnect and renew it; your basket and queued sales are preserved.')
  if (offline && input.tender !== 'Cash') throw new Error('Only cash checkout is supported while offline or the server is unavailable.')
  if (offline && till.taxConfig && (input.taxIncludedInPrice !== till.taxConfig.taxIncludedInPrice || input.lines.some((l) => l.taxRatePercent !== till.taxConfig!.taxRatePercent))) throw new Error('Use the cached tax configuration for offline checkout.')
  const shift = state.shifts.find((s) => s.id === input.shiftId)
  if (input.currency && shift && input.currency !== shift.currency) throw new Error('Sale currency must match the open shift.')
  if (!offline && actor.currency && shift && shift.currency !== actor.currency) throw new Error('Business currency changed. Close the existing shift and open a new one before checkout.')
  const receiptId = `${till.receiptPrefix}-${String(till.nextReceiptSequence).padStart(6, '0')}`
  const sale: SaleRecord = { ...input, currency: shift?.currency || input.currency || actor.currency, timezone: input.timezone || shift?.timezone || actor.timezone, id: receiptId, postedAt: at, cashierId: actor.id, status: offline ? 'Pending Sync' : 'Confirmed', syncState: offline ? 'queued' : 'synced', syncedAt: offline ? undefined : at }
  let next = postSale(state, sale, actor, offline ? { products: till.catalogue, stock: till.cachedStock } : undefined)
  const cachedStock = { ...till.cachedStock }
  for (const line of sale.lines) cachedStock[line.productId] = (cachedStock[line.productId] ?? 0) - line.quantity
  next = replaceTill(next, { ...device(next, till.code), nextReceiptSequence: till.nextReceiptSequence + 1, cachedStock })
  return appendEvent(next, till.code, actor, 'sale.completed', { sale }, at)
}

export function closeCheckoutShift(state: DemoState, shiftId: string, counted: number, note: string, actor: InventoryActor, at: string): DemoState {
  requireCapability(actor.role, 'checkout')
  const shift = state.shifts.find((s) => s.id === shiftId && s.cashierId === actor.id)
  if (!shift) throw new Error('You may close only your own shift.')
  assigned(device(state, shift.tillCode), actor)
  if (state.baskets[`${actor.id}:${shift.branchId}`]?.items.length) throw new Error('Complete or clear the unpaid basket before closing.')
  const next = { ...state, shifts: closeShift(state.shifts, shiftId, counted, note, at) }
  return appendEvent(next, shift.tillCode, actor, 'shift.closed', { shift: next.shifts.find((s) => s.id === shiftId)! }, at)
}

export function nextSyncAt(state: DemoState): number | undefined {
  const times = state.tills.flatMap((till) => {
    if (!till.networkOnline) return []
    if (till.nextActionAt) return [Date.parse(till.nextActionAt)]
    if (!till.autoSync || !state.outbox.some((e) => e.tillCode === till.code && pendingEvent(e))) return []
    if (till.connection === 'error' && till.retryAt) return [Date.parse(till.retryAt)]
    if (till.connection === 'online') return [0]
    return []
  })
  return times.length ? Math.min(...times) : undefined
}

// One deterministic demo transport step. It never posts stock or money again:
// those effects were recorded locally with the immutable outbox event.
export function advanceSync(state: DemoState, code: string, at: string): DemoState {
  const till = device(state, code)
  if (!till.networkOnline) return state
  if (till.nextActionAt && Date.parse(till.nextActionAt) > Date.parse(at)) return state
  if (till.connection === 'error' && (!till.autoSync || !till.retryAt || Date.parse(till.retryAt) > Date.parse(at))) return state
  if (till.connection === 'offline') return state
  if (till.connection === 'online' || till.connection === 'error') {
    if (!till.autoSync || !state.outbox.some((e) => e.tillCode === code && pendingEvent(e))) return state
    return replaceTill(state, { ...till, connection: 'reconnecting', nextActionAt: after(at, 300), retryAt: undefined })
  }
  if (till.connection === 'reconnecting') {
    return { ...replaceTill(state, { ...till, connection: 'syncing', nextActionAt: after(at, 650), lastAttemptAt: at }),
      outbox: state.outbox.map((event) => event.tillCode === code && ['queued', 'retry'].includes(event.status) ? { ...event, status: 'sending', attempts: event.attempts + 1, lastAttemptAt: at } : event) }
  }
  const batch = state.outbox.filter((e) => e.tillCode === code && e.status === 'sending').sort((a, b) => a.sequence - b.sequence)
  if (till.nextOutcome === 'server_error') {
    return { ...replaceTill(state, { ...till, connection: 'error', nextOutcome: 'success', nextActionAt: undefined, retryAt: after(at, 10000), lastError: 'Demo server unavailable. Upload was not confirmed; queued records are safe. Retry now or wait for automatic retry.' }), outbox: state.outbox.map((e) => e.tillCode === code && e.status === 'sending' ? { ...e, status: 'retry' } : e) }
  }
  let reviewNext = till.nextOutcome === 'review'
  const serverOutcomes = { ...state.serverOutcomes }
  const outcomes = new Map<string, { status: 'accepted' | 'review'; note?: string }>()
  for (const event of batch) {
    const existing = serverOutcomes[event.id]
    if (existing && existing.fingerprint !== event.fingerprint) { outcomes.set(event.id, { status: 'review', note: 'Event identity was reused with different content. Manager investigation required.' }); continue }
    if (existing) { outcomes.set(event.id, { status: existing.status, note: existing.reviewNote }); continue }
    const sale = event.payload.sale
    const discrepancy = sale?.lines.some((line) => { const current = state.products.find((p) => p.id === line.productId); return !current || current.status !== 'Active' || productPrice(current, sale.branchId) !== line.unitPrice || (current.unit || 'Each') !== (line.unit || 'Each') })
    const negativeStock = sale?.lines.some((line) => state.balances.some((b) => b.branchId === sale.branchId && b.productId === line.productId && b.onHand < 0))
    const review = Boolean(sale && (reviewNext || discrepancy || negativeStock))
    const note = review ? 'Captured cash sale needs verification against the cached catalogue, price or stock. Preserve the receipt and review the recorded transaction.' : undefined
    if (sale) reviewNext = false
    const outcome = { status: review ? 'review' as const : 'accepted' as const, note }
    outcomes.set(event.id, outcome)
    serverOutcomes[event.id] = { fingerprint: event.fingerprint, status: outcome.status, committedAt: at, reviewNote: note }
  }
  if (till.nextOutcome === 'lost_ack' && batch.length) {
    return { ...replaceTill(state, { ...till, connection: 'error', nextOutcome: 'success', nextActionAt: undefined, retryAt: after(at, 10000), lastError: 'The demo server committed the upload, but its acknowledgement was lost. Retry replays the same event IDs safely.' }), serverOutcomes, outbox: state.outbox.map((e) => e.tillCode === code && e.status === 'sending' ? { ...e, status: 'retry' } : e) }
  }
  const outbox = state.outbox.map((event) => { const result = outcomes.get(event.id); return result ? { ...event, status: result.status, acknowledgedAt: at, reviewNote: result.note } : event })
  const saleResults = new Map(batch.filter((e) => e.payload.sale).map((event) => [event.payload.sale!.id, outcomes.get(event.id)!]))
  const sales = state.sales.map((sale) => { const result = saleResults.get(sale.id); return result ? { ...sale, syncState: result.status === 'review' ? 'review' as const : 'synced' as const, status: result.status === 'review' ? 'Review Required' as const : sale.refundedAmount > 0 ? sale.status : 'Confirmed' as const, syncedAt: at, reviewNote: result.note } : sale })
  return refreshShiftSync({ ...replaceTill(state, { ...till, connection: 'online', nextOutcome: 'success', nextActionAt: undefined, retryAt: undefined, lastError: undefined, lastSyncAt: at }), outbox, serverOutcomes, sales })
}

export function resolveSyncReview(state: DemoState, saleId: string, decision: 'accept' | 'investigate', reason: string, actor: InventoryActor, at: string): DemoState {
  requireCapability(actor.role, 'sync.review')
  const sale = state.sales.find((s) => s.id === saleId)
  if (!sale || !actor.branchIds.includes(sale.branchId)) throw new Error('This sale is outside your assigned shops.')
  if (!canReachDemoServer(device(state, sale.tillCode))) throw new Error('Reconnect to the demo server before reviewing a transaction.')
  if (!reason.trim()) throw new Error('Record a reason for the review decision.')
  const event = state.outbox.find((e) => e.payload.sale?.id === saleId && e.status === 'review')
  if (!event || sale.syncState !== 'review') throw new Error('This transaction is not awaiting review.')
  const review = { eventId: event.id, saleId, decision, reason: reason.trim(), actor: actor.name, at }
  if (decision === 'investigate') return { ...state, syncReviews: [...state.syncReviews, review] }
  return refreshShiftSync({ ...state,
    sales: state.sales.map((s) => s.id === saleId ? { ...s, syncState: 'synced', status: s.refundedAmount > 0 ? s.status : 'Confirmed', reviewNote: undefined } : s),
    outbox: state.outbox.map((e) => e.id === event.id ? { ...e, status: 'accepted', reviewNote: undefined } : e),
    serverOutcomes: { ...state.serverOutcomes, [event.id]: { fingerprint: event.fingerprint, status: 'accepted', committedAt: state.serverOutcomes[event.id]?.committedAt ?? at } },
    syncReviews: [...state.syncReviews, review],
  })
}

export function setTillRevoked(state: DemoState, code: string, revoked: boolean, actor: InventoryActor): DemoState {
  requireCapability(actor.role, 'tills.manage')
  const till = device(state, code)
  assigned(till, actor)
  if (!canReachDemoServer(till)) throw new Error('Reconnect before changing device authorisation.')
  return replaceTill(state, { ...till, revoked, permits: {} })
}

export function enrolDemoTill(state: DemoState, branchId: string, name: string, actor: InventoryActor, at: string): DemoState {
  requireCapability(actor.role, 'tills.manage')
  if (!actor.branchIds.includes(branchId)) throw new Error('This shop is outside your assignments.')
  const source = state.tills.find((t) => t.branchId === branchId)
  if (!source || !name.trim()) throw new Error('Choose a shop and enter a till name.')
  let sequence = 1
  const prefix = source.code.split('-TILL-')[0]
  while (state.tills.some((t) => t.code === `${prefix}-TILL-${String(sequence).padStart(2, '0')}`)) sequence++
  const code = `${prefix}-TILL-${String(sequence).padStart(2, '0')}`
  const till: DemoTill = { ...source, id: code, code, name: name.trim(), receiptPrefix: `REC-${code}`, nextReceiptSequence: 1, nextEventSequence: 1, permits: {}, revoked: false, networkOnline: true, connection: 'online', autoSync: true, nextOutcome: 'success', nextActionAt: undefined, retryAt: undefined, lastError: undefined, lastSyncAt: at, lastAttemptAt: undefined, catalogue: branchCatalogue(state.products, branchId), cachedStock: Object.fromEntries(state.balances.filter((b) => b.branchId === branchId).map((b) => [b.productId!, b.onHand])) }
  return { ...state, tills: [...state.tills, till] }
}
