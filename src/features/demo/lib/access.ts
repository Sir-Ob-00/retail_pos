import { can } from '../../auth/lib/permissions'
import type { InventoryActor } from '../../inventory/types'
import type { DemoState } from '../types'

export function scopeDemoState(state: DemoState, actor: InventoryActor): DemoState {
  const branch = (id: string) => actor.branchIds.includes(id)
  return { ...state,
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
