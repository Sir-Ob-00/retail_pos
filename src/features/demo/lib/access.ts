import { can } from '../../auth/lib/permissions'
import type { InventoryActor } from '../../inventory/types'
import type { DemoState } from '../types'

export function scopeDemoState(state: DemoState, actor: InventoryActor): DemoState {
  const branch = (id: string) => actor.branchIds.includes(id)
  const outbox = can(actor.role, 'sync.view') ? state.outbox.filter((e) => branch(e.branchId) && (actor.role !== 'cashier' || e.cashierId === actor.id)) : []
  return { ...state,
    products: state.products.map((p) => ({ ...p, branchPrices: p.branchPrices ? Object.fromEntries(Object.entries(p.branchPrices).filter(([id]) => branch(id))) : undefined })),
    tills: can(actor.role, 'sync.view') ? state.tills.filter((t) => branch(t.branchId)).map((t) => ({ ...t, permits: actor.role === 'cashier' ? Object.fromEntries(Object.entries(t.permits).filter(([id]) => id === actor.id)) : t.permits })) : [],
    outbox,
    serverOutcomes: Object.fromEntries(Object.entries(state.serverOutcomes).filter(([id]) => outbox.some((e) => e.id === id))),
    syncReviews: state.syncReviews.filter((r) => outbox.some((e) => e.id === r.eventId)),
    balances: state.balances.filter((b) => branch(b.branchId)),
    movements: actor.role === 'cashier' ? [] : state.movements.filter((m) => branch(m.branchId)),
    documents: actor.role === 'cashier' ? [] : state.documents.filter((d) => branch(d.branchId)),
    sales: !can(actor.role, 'sales.view') ? [] : state.sales.filter((s) => branch(s.branchId) && (actor.role !== 'cashier' || s.cashierId === actor.id)),
    shifts: !can(actor.role, 'checkout') ? [] : state.shifts.filter((s) => branch(s.branchId) && (actor.role !== 'cashier' || s.cashierId === actor.id)),
    transfers: actor.role === 'cashier' ? [] : state.transfers.filter((t) => branch(t.fromBranchId) || branch(t.toBranchId)),
    approvals: state.approvals.filter((r) => branch(r.branchId) && (can(actor.role, 'approvals.review') || r.requestedById === actor.id)),
    baskets: Object.fromEntries(Object.entries(state.baskets).filter(([, basket]) => basket.cashierId === actor.id && branch(basket.branchId))),
  }
}
