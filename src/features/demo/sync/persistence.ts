import type { DemoState } from '../types'
import { catalogueOptions } from '../../catalogue/lib/options'

export const DEMO_STORAGE_KEY = 'retail-pos.demo.v1'
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
export function loadDemo(storage?: StoragePort): Record<string, DemoState> {
  if (!storage) return {}
  const raw = storage.getItem(DEMO_STORAGE_KEY)
  if (!raw) return {}
  const snapshot = JSON.parse(raw)
  if (snapshot.version !== 1 || !snapshot.businesses || typeof snapshot.businesses !== 'object' || Array.isArray(snapshot.businesses)) throw new Error('Unrecognised saved demo data. The saved queue has been preserved; restore browser storage before continuing.')
  for (const state of Object.values(snapshot.businesses) as DemoState[]) {
    if (!state || !['products', 'balances', 'movements', 'documents', 'sales', 'shifts', 'transfers', 'approvals', 'tills', 'outbox', 'syncReviews'].every((key) => Array.isArray(state[key as keyof DemoState])) || !state.baskets || !state.serverOutcomes) throw new Error('Saved demo data is incomplete. It has not been overwritten.')
    state.outbox = state.outbox.map((event) => event.status === 'sending' ? { ...event, status: 'retry' } : event)
    Object.assign(state, catalogueOptions(state))
    state.tills = state.tills.map((till) => ['syncing', 'reconnecting'].includes(till.connection) ? { ...till, connection: till.networkOnline ? 'online' : 'offline', nextActionAt: undefined } : till)
  }
  return snapshot.businesses
}
// Save the sale, balances, shift and outbox in one snapshot before publishing it.
export function saveDemo(states: Record<string, DemoState>, storage?: StoragePort, expectedRaw?: string | null): string {
  if (!storage) throw new Error('Browser storage is unavailable. Checkout was not recorded; keep this basket and enable storage before retrying.')
  if (expectedRaw !== undefined && storage.getItem(DEMO_STORAGE_KEY) !== expectedRaw) throw new Error('Another tab changed the saved demo. Refresh this tab before continuing; the other tab’s records have been preserved.')
  const raw = JSON.stringify({ version: 1, businesses: states })
  try { storage.setItem(DEMO_STORAGE_KEY, raw) }
  catch { throw new Error('The demo could not save to browser storage. No transaction was recorded. Free browser storage and retry with this basket.') }
  return raw
}
