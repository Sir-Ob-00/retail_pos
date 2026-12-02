import { requireCapability } from '../../auth/lib/permissions'
import type { InventoryActor } from '../../inventory/types'
import { postManualStockMovement, validStockQuantity } from '../../inventory/context/stockLedger'
import { roundCash, validCash } from '../../sales/context/shiftLedger'
import type { ApprovalPayload, ApprovalRequest, DemoState } from '../types'

export function approvalFingerprint(payload: ApprovalPayload) {
  if (payload.kind === 'discount' || payload.kind === 'basket_void') return JSON.stringify([payload.kind, payload.discountAmount, [...payload.lines].sort((a, b) => a.productId.localeCompare(b.productId)).map((l) => [l.productId, l.quantity, l.unitPrice])])
  if (payload.kind === 'refund') return JSON.stringify([payload.kind, payload.saleId, payload.refund.totalRefunded, payload.refund.reason, payload.refund.disposition, [...payload.refund.items].sort((a, b) => a.lineId.localeCompare(b.lineId)).map((l) => [l.lineId, l.quantity])])
  return JSON.stringify(payload)
}

export function requestApproval(state: DemoState, input: { id: string; branchId: string; summary: string; reason: string; payload: ApprovalPayload }, actor: InventoryActor, at: string): DemoState {
  if (!actor.branchIds.includes(input.branchId)) throw new Error('Access denied: this shop is outside your assignments.')
  if (!input.reason.trim()) throw new Error('Give the manager a reason for this request.')
  const payload = input.payload
  if (payload.kind === 'stock_adjustment') {
    requireCapability(actor.role, 'stock.prepare')
    const balance = state.balances.find((b) => b.id === payload.balanceId && b.branchId === input.branchId)
    if (!balance || balance.revision !== payload.revision) throw new Error('Stock changed. Review the current balance before requesting an adjustment.')
    if (!Number.isSafeInteger(payload.delta) || payload.delta === 0 || Math.abs(payload.delta) > 999999999) throw new Error('Enter a valid signed whole adjustment quantity.')
  } else {
    requireCapability(actor.role, 'checkout')
    if (payload.kind === 'refund') {
      const sale = state.sales.find((s) => s.id === payload.saleId && s.branchId === input.branchId)
      if (!sale || (actor.role === 'cashier' && sale.cashierId !== actor.id)) throw new Error('You can request a refund only for your own receipts in this shop.')
      if (sale.syncState !== 'synced') throw new Error('This sale must sync before a refund can be approved.')
      if (!payload.refund.items.length || !validCash(payload.refund.totalRefunded) || payload.refund.totalRefunded <= 0) throw new Error('Select valid items and a refund amount.')
    } else if (!payload.lines.length || payload.lines.some((l) => !validStockQuantity(l.quantity) || l.quantity === 0) || !validCash(payload.discountAmount)) throw new Error('Add products to the basket before requesting approval.')
  }
  if (state.approvals.some((r) => r.requestedById === actor.id && r.branchId === input.branchId && ['Pending', 'Approved'].includes(r.status) && approvalFingerprint(r.payload) === approvalFingerprint(payload))) throw new Error('An active request already exists for this action. Check Approvals & requests.')
  const request: ApprovalRequest = { ...input, businessId: actor.businessId, requestedById: actor.id, requestedBy: actor.name, requestedAt: at, reason: input.reason.trim(), payload: structuredClone(payload), status: 'Pending' }
  return { ...state, approvals: [request, ...state.approvals] }
}

export function reviewApproval(state: DemoState, id: string, decision: 'approve' | 'reject', note: string, actor: InventoryActor, at: string): DemoState {
  requireCapability(actor.role, 'approvals.review')
  const request = state.approvals.find((r) => r.id === id && r.businessId === actor.businessId)
  if (!request || !actor.branchIds.includes(request.branchId)) throw new Error('This request is outside your assigned shop access.')
  if (request.status !== 'Pending') throw new Error('This request has already been reviewed.')
  if (request.requestedById === actor.id) throw new Error('A different manager must review your request.')
  if (decision === 'reject' && !note.trim()) throw new Error('Give a reason for rejecting this request.')
  let next = state
  let status: ApprovalRequest['status'] = decision === 'approve' ? 'Approved' : 'Rejected'
  if (decision === 'approve' && request.payload.kind === 'stock_adjustment') {
    const payload = request.payload
    const balance = state.balances.find((b) => b.id === payload.balanceId)
    if (!balance || balance.revision !== payload.revision) throw new Error('Stock changed since the request. Reject it and ask for a new adjustment based on the current balance.')
    next = { ...state, ...postManualStockMovement(state, { id: `MOV-${request.id}`, balanceId: payload.balanceId, delta: payload.delta, type: payload.movementType, reason: `${request.id}: ${request.reason}` }, actor, at) }
    status = 'Used'
  }
  return { ...next, approvals: state.approvals.map((r) => r.id === id ? { ...r, status, reviewedById: actor.id, reviewedBy: actor.name, reviewedAt: at, reviewNote: note.trim(), usedAt: status === 'Used' ? at : undefined } : r) }
}

export function approvedRequest(state: DemoState, payload: ApprovalPayload, actor: InventoryActor, branchId: string) {
  return state.approvals.find((r) => r.status === 'Approved' && r.businessId === actor.businessId && r.branchId === branchId && r.requestedById === actor.id && Boolean(r.reviewedById) && r.reviewedById !== actor.id && approvalFingerprint(r.payload) === approvalFingerprint(payload))
}
export function consumeApproval(state: DemoState, payload: ApprovalPayload, actor: InventoryActor, branchId: string, at: string): DemoState {
  const request = approvedRequest(state, payload, actor, branchId)
  if (!request) throw new Error('Manager approval is required for this exact action. Submit a request in Approvals & requests.')
  return { ...state, approvals: state.approvals.map((r) => r.id === request.id ? { ...r, status: 'Used', usedAt: at } : r) }
}

export function discountNeedsApproval(actor: InventoryActor, subtotal: number, discount: number) {
  return actor.role === 'cashier' && discount > 0 && (!actor.checkoutPolicy?.allowCashierDiscounts || discount > roundCash(subtotal * (actor.checkoutPolicy?.maxCashierDiscountPercent ?? 0) / 100))
}
export function voidCheckoutBasket(state: DemoState, actor: InventoryActor, branchId: string, at: string): DemoState {
  requireCapability(actor.role, 'checkout')
  if (!actor.branchIds.includes(branchId)) throw new Error('This shop is outside your assignments.')
  const key = `${actor.id}:${branchId}`
  const basket = state.baskets[key]
  if (!basket) return state
  const subtotal = basket.items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const discountAmount = roundCash(Math.min(subtotal, Math.max(0, Number(basket.discountInput) || 0)))
  const next = actor.role === 'cashier' && (actor.checkoutPolicy?.requireManagerVoidApproval ?? true) && basket.items.length > 0
    ? consumeApproval(state, { kind: 'basket_void', lines: basket.items.map((item) => ({ productId: item.product.id, name: item.product.name, quantity: item.quantity, unitPrice: item.product.price })), discountAmount }, actor, branchId, at) : state
  return { ...next, baskets: { ...next.baskets, [key]: { ...basket, items: [], discountInput: '' } } }
}
