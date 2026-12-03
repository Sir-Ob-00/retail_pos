import type { BranchAssignment } from '../../auth/types'
import type { DemoState } from '../types'
import type { DemoSyncState, DemoTill } from './types'
import { branchCatalogue } from '../lib/pricing'

export function seedSync(state: Omit<DemoState, keyof DemoSyncState>, branches: BranchAssignment[], at: string): DemoSyncState {
  const branchMap = new Map(state.balances.map((b) => [b.branchId, b.branchName]))
  for (const branch of branches) branchMap.set(branch.id, branch.name)
  const tills: DemoTill[] = []
  const add = (branchId: string, branchName: string, code: string) => {
    if (tills.some((t) => t.code === code)) return
    tills.push({ id: code, code, name: `${branchName} · ${code}`, branchId, branchName, receiptPrefix: `REC-${code}`, nextReceiptSequence: 1, nextEventSequence: 1, revoked: false, networkOnline: true, connection: 'online', nextOutcome: 'success', autoSync: true, lastSyncAt: at, catalogue: branchCatalogue(state.products, branchId), cachedStock: Object.fromEntries(state.balances.filter((b) => b.branchId === branchId).map((b) => [b.productId!, b.onHand])), permits: {} })
  }
  for (const [id, name] of branchMap) {
    const prefix = branches.find((b) => b.id === id)?.code.split('-')[0] || (id === 'br_osu' ? 'OSU' : id === 'br_east_legon' ? 'EL' : id)
    add(id, name, `${prefix}-TILL-01`)
  }
  for (const sale of state.sales) add(sale.branchId, sale.branchName, sale.tillCode)
  const outbox: DemoSyncState['outbox'] = []
  const serverOutcomes: DemoSyncState['serverOutcomes'] = {}
  for (const sale of state.sales.filter((s) => s.syncState !== 'synced')) {
    const till = tills.find((t) => t.code === sale.tillCode)!
    const payload = { sale: structuredClone(sale) }
    const id = `EVENT-${sale.saleUuid}`
    const fingerprint = JSON.stringify(payload)
    const review = sale.syncState === 'review'
    outbox.push({ id, tillCode: till.code, branchId: sale.branchId, cashierId: sale.cashierId!, sequence: till.nextEventSequence++, createdAt: sale.postedAt || `${sale.date}T10:00:00Z`, type: 'sale.completed', payload, fingerprint, status: review ? 'review' : 'queued', attempts: review ? 1 : 0, reviewNote: sale.reviewNote })
    if (review) serverOutcomes[id] = { fingerprint, status: 'review', committedAt: at, reviewNote: sale.reviewNote }
    // Existing sample queues wait for a deliberate sync request so the scenario
    // is visible on first visit. New checkout events use automatic reconnect.
    till.autoSync = false
  }
  return { tills, outbox, serverOutcomes, syncReviews: [] }
}
