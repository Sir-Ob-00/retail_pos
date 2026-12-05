import type { InventoryActor, StockMovementRow } from '../../inventory/types'
import { canApproveStock, canEditStock, validStockQuantity } from '../../inventory/context/stockLedger'
import { recordShiftRefund, recordShiftSale, roundCash, validCash } from '../../sales/context/shiftLedger'
import type { RefundSubmitPayload } from '../../sales/components/RefundModal'
import type { SaleRecord } from '../../sales/types'
import type { DemoProduct, DemoState, StockTransfer } from '../types'
import { requireCapability } from '../../auth/lib/permissions'
import { consumeApproval, discountNeedsApproval } from './approvals'
import { mergeBranchPrices, productPrice } from './pricing'
import { validateProductOptions } from '../../catalogue/lib/options'

function access(actor: InventoryActor, branchId: string) {
  if (!actor.branchIds.includes(branchId)) throw new Error('This shop is outside your branch access.')
}

export function changeStock(state: DemoState, productId: string, branchId: string, delta: number, movement: Omit<StockMovementRow, 'productName' | 'sku' | 'image' | 'branchId' | 'branchName' | 'qtyChange' | 'balanceAfter'>): DemoState {
  const product = state.products.find((p) => p.id === productId)
  const balance = state.balances.find((b) => b.productId === productId && b.branchId === branchId)
  if (!product || !balance) throw new Error('Product stock is not configured for this shop.')
  if (!Number.isSafeInteger(delta)) throw new Error('Stock changes require whole quantities.')
  const after = balance.onHand + delta
  if (!Number.isSafeInteger(after) || Math.abs(after) > 999999999) throw new Error('Stock balance is outside the supported range.')
  return { ...state,
    balances: state.balances.map((b) => b.id === balance.id ? { ...b, onHand: after, initialized: true, revision: b.revision + 1 } : b),
    movements: [{ ...movement, productName: product.name, sku: product.sku, image: product.image, branchId, branchName: balance.branchName, qtyChange: delta, balanceAfter: after }, ...state.movements],
  }
}

export function saveProduct(state: DemoState, product: DemoProduct, actor: InventoryActor): DemoState {
  requireCapability(actor.role, 'catalogue.write')
  const previous = state.products.find((p) => p.id === product.id)
  const normalized = { ...product, name: product.name.trim(), sku: product.sku.trim().toUpperCase(), barcode: product.barcode.trim(), category: product.category.trim(), unit: product.unit === undefined ? 'Each' : product.unit.trim(),
    branchPrices: product.branchPrices === undefined ? previous?.branchPrices : mergeBranchPrices(previous?.branchPrices, product.branchPrices, actor.branchIds) }
  if (!normalized.name || !normalized.sku || !normalized.barcode) throw new Error('Enter a product name, SKU and barcode.')
  validateProductOptions(state, normalized.category, normalized.unit)
  if (!validCash(normalized.price) || !validStockQuantity(normalized.reorderThreshold)) throw new Error('Enter a valid price and a whole reorder quantity.')
  if (normalized.costPrice !== undefined && !validCash(normalized.costPrice)) throw new Error('Enter a valid cost price with at most two decimal places.')
  if (state.products.some((p) => p.id !== normalized.id && p.sku.toUpperCase() === normalized.sku)) throw new Error('This SKU is already assigned to another product.')
  if (state.products.some((p) => p.id !== normalized.id && p.barcode === normalized.barcode)) throw new Error('This barcode is already assigned to another product.')
  const exists = state.products.some((p) => p.id === normalized.id)
  const branches = new Map(state.balances.map((b) => [b.branchId, b.branchName]))
  const balances = state.balances.map((b) => b.productId === normalized.id ? { ...b, productName: normalized.name, sku: normalized.sku, image: normalized.image, reorder: normalized.reorderThreshold } : b)
  if (!exists) for (const [branchId, branchName] of branches) balances.push({ id: `${branchId}:${normalized.id}`, productId: normalized.id, branchId, branchName, productName: normalized.name, sku: normalized.sku, image: normalized.image, onHand: 0, revision: 0, reorder: normalized.reorderThreshold, initialized: false })
  return { ...state, products: exists ? state.products.map((p) => p.id === normalized.id ? normalized : p) : [normalized, ...state.products], balances }
}

export function postSale(state: DemoState, sale: SaleRecord, actor: InventoryActor, cached?: { products: DemoProduct[]; stock: Record<string, number> }): DemoState {
  requireCapability(actor.role, 'checkout')
  access(actor, sale.branchId)
  if (sale.businessId !== actor.businessId) throw new Error('Sale belongs to another business.')
  if (state.sales.some((s) => s.id === sale.id || s.saleUuid === sale.saleUuid)) throw new Error('This sale is already recorded.')
  const shift = state.shifts.find((s) => s.id === sale.shiftId && s.cashierId === actor.id)
  if (!shift) throw new Error('Use your active cashier shift to complete this sale.')
  if (sale.currency && sale.currency !== shift.currency) throw new Error('Sale currency must match the open shift.')
  if (!sale.lines.length || new Set(sale.lines.map((l) => l.productId)).size !== sale.lines.length) throw new Error('Sale must have unique product lines.')
  const subtotal = roundCash(sale.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))
  if (![sale.subtotal, sale.discountAmount, sale.taxAmount, sale.totalAmount, sale.amountTendered, sale.changeGiven].every(validCash) ||
    sale.subtotal !== subtotal || sale.discountAmount > subtotal ||
    sale.totalAmount !== roundCash(subtotal - sale.discountAmount + (sale.taxIncludedInPrice === false ? sale.taxAmount : 0)) ||
    sale.amountTendered < sale.totalAmount || sale.changeGiven !== roundCash(sale.amountTendered - sale.totalAmount)) {
    throw new Error('Sale totals or tender changed. Review the basket and payment before completing it.')
  }
  for (const line of sale.lines) {
    const product = (cached?.products ?? state.products).find((p) => p.id === line.productId)
    if (!product || product.status !== 'Active' || productPrice(product, sale.branchId) !== line.unitPrice || (line.unit || 'Each') !== (product.unit || 'Each')) throw new Error('The catalogue changed. Rebuild this basket using current products, prices and units.')
    if (!validStockQuantity(line.quantity) || line.quantity === 0) throw new Error('Enter valid whole sale quantities.')
    const stock = state.balances.find((b) => b.productId === product.id && b.branchId === sale.branchId)
    const available = cached ? cached.stock[product.id] ?? 0 : stock?.onHand ?? 0
    if (product.trackStock && (!stock || line.quantity > available)) throw new Error(`Insufficient stock for ${product.name}. Update your basket.`)
  }
  const shifts = recordShiftSale(state.shifts, sale)
  let next = discountNeedsApproval(actor, subtotal, sale.discountAmount)
    ? consumeApproval(state, { kind: 'discount', lines: sale.lines.map((l) => ({ productId: l.productId, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice })), discountAmount: sale.discountAmount }, actor, sale.branchId, sale.postedAt ?? new Date().toISOString()) : state
  for (const line of sale.lines) if (state.products.find((p) => p.id === line.productId)?.trackStock) {
    next = changeStock(next, line.productId, sale.branchId, -line.quantity, { ref: `SALE-${sale.id}-${line.id}`, type: 'Sale', actor: actor.name, time: sale.postedAt ?? new Date().toISOString(), sourceRef: sale.id })
  }
  return { ...next, shifts, sales: [{ ...sale, currency: sale.currency || shift.currency, cashierId: actor.id }, ...state.sales], baskets: { ...next.baskets, [`${actor.id}:${sale.branchId}`]: { cashierId: actor.id, branchId: sale.branchId, items: [], discountInput: '' } } }
}

// Allocate the charged total (including tax and discount) to lines in cents.
export function refundableLineAmount(sale: SaleRecord, lineId: string, quantity: number) {
  const weight = sale.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  let assigned = 0
  for (const [index, line] of sale.lines.entries()) {
    const lineTotal = index === sale.lines.length - 1 ? roundCash(sale.totalAmount - assigned) : roundCash(weight > 0 ? sale.totalAmount * line.unitPrice * line.quantity / weight : 0)
    assigned = roundCash(assigned + lineTotal)
    if (line.id === lineId) return roundCash(roundCash(lineTotal * (line.refundedQty + quantity) / line.quantity) - roundCash(lineTotal * line.refundedQty / line.quantity))
  }
  return 0
}

export function postRefund(state: DemoState, saleId: string, payload: RefundSubmitPayload, actor: InventoryActor, refundId: string, at: string): DemoState {
  if (!canApproveStock(actor.role) && actor.role !== 'cashier') throw new Error('A manager or owner must issue refunds.')
  const sale = state.sales.find((s) => s.id === saleId)
  if (!sale || sale.businessId !== actor.businessId) throw new Error('Sale was not found in this business.')
  access(actor, sale.branchId)
  if (actor.role === 'cashier' && sale.cashierId !== actor.id) throw new Error('Access denied: cashiers may refund only their own receipts after approval.')
  if (sale.syncState !== 'synced') throw new Error('Sync and review this sale before refunding it.')
  const till = state.tills.find((t) => t.code === sale.tillCode)
  if (till && (!till.networkOnline || till.connection !== 'online')) throw new Error('Reconnect to the demo server before posting a refund.')
  if (!payload.reason.trim() || !['sellable', 'damaged'].includes(payload.disposition)) throw new Error('Choose a refund reason and stock disposition.')
  if (!payload.items.length || new Set(payload.items.map((i) => i.lineId)).size !== payload.items.length) throw new Error('Select unique sale lines to refund.')
  if (state.sales.some((s) => s.refunds.some((r) => r.id === refundId))) throw new Error('This refund was already posted.')
  const items = payload.items.map((item) => {
    const line = sale.lines.find((l) => l.id === item.lineId)
    if (!line || !validStockQuantity(item.quantity) || item.quantity === 0 || item.quantity > line.quantity - line.refundedQty) throw new Error('Refund quantity exceeds the remaining sold quantity.')
    return { ...item, name: line.name, sku: line.sku, amount: refundableLineAmount(sale, line.id, item.quantity) }
  })
  const total = roundCash(items.reduce((sum, i) => sum + i.amount, 0))
  if (!total || total > roundCash(sale.totalAmount - sale.refundedAmount) || Math.abs(total - payload.totalRefunded) > 0.01) throw new Error('Refund amount changed. Reopen the refund and review the current total.')
  let shifts = state.shifts
  if (sale.tender === 'Cash') {
    const shift = shifts.find((s) => !s.closedAt && s.cashierId === actor.id && s.branchId === sale.branchId && s.businessId === actor.businessId)
    if (!shift) throw new Error('Open a cashier shift in the original shop before issuing a cash refund.')
    if (sale.currency && shift.currency !== sale.currency) throw new Error('Cash refunds require an open shift in the original receipt currency. No currency conversion is supported.')
    shifts = recordShiftRefund(shifts, shift.id, total)
  }
  let next = actor.role === 'cashier' ? consumeApproval(state, { kind: 'refund', saleId, refund: payload }, actor, sale.branchId, at) : state
  if (payload.disposition === 'sellable') for (const item of items) {
    const line = sale.lines.find((l) => l.id === item.lineId)!
    if (state.products.find((p) => p.id === line.productId)?.trackStock) next = changeStock(next, line.productId, sale.branchId, item.quantity, { ref: `${refundId}-${line.id}`, type: 'Return', actor: actor.name, time: at, sourceRef: sale.id, reason: payload.reason })
  }
  const lines = sale.lines.map((line) => ({ ...line, refundedQty: line.refundedQty + (items.find((i) => i.lineId === line.id)?.quantity ?? 0) }))
  const refunded: SaleRecord = { ...sale, lines, refundedAmount: roundCash(sale.refundedAmount + total), status: lines.every((l) => l.refundedQty === l.quantity) ? 'Refunded' : 'Partially Refunded', refunds: [{ id: refundId, refundedAt: at, actorName: actor.name, reason: payload.reason, disposition: payload.disposition, items, totalRefunded: total }, ...sale.refunds] }
  return { ...next, shifts, sales: state.sales.map((s) => s.id === saleId ? refunded : s) }
}

export function createTransfer(state: DemoState, input: { id: string; productId: string; fromBranchId: string; toBranchId: string; quantity: number }, actor: InventoryActor, at: string): DemoState {
  if (!canEditStock(actor.role)) throw new Error('Your role cannot create transfers.')
  access(actor, input.fromBranchId)
  access(actor, input.toBranchId)
  if (input.fromBranchId === input.toBranchId) throw new Error('Select different source and destination shops.')
  if (!validStockQuantity(input.quantity) || input.quantity === 0) throw new Error('Transfer quantity must be a positive whole number.')
  const product = state.products.find((p) => p.id === input.productId && p.status === 'Active' && p.trackStock)
  const from = state.balances.find((b) => b.productId === input.productId && b.branchId === input.fromBranchId)
  const to = state.balances.find((b) => b.productId === input.productId && b.branchId === input.toBranchId)
  if (!product || !from || !to) throw new Error('Choose a stocked product and valid shops.')
  if (state.transfers.some((t) => t.id === input.id)) throw new Error('Transfer already exists.')
  const transfer: StockTransfer = { id: input.id, productId: product.id, productName: product.name, sku: product.sku, image: product.image, fromBranchId: from.branchId, toBranchId: to.branchId, fromBranch: from.branchName, toBranch: to.branchName, dispatchedQty: input.quantity, receivedQty: null, writtenOffQty: 0, status: 'Draft', updatedAt: at, actor: actor.name }
  return { ...state, transfers: [transfer, ...state.transfers] }
}

export function advanceTransfer(state: DemoState, id: string, action: 'dispatch' | 'receive' | 'writeoff' | 'additional' | 'return', actor: InventoryActor, at: string, accepted?: number, reason = ''): DemoState {
  if (!canEditStock(actor.role)) throw new Error('Your role cannot change transfers.')
  const transfer = state.transfers.find((t) => t.id === id)
  if (!transfer) throw new Error('Transfer was not found.')
  access(actor, action === 'dispatch' ? transfer.fromBranchId : transfer.toBranchId)
  let next = state
  let updated = { ...transfer, updatedAt: at, actor: actor.name }
  if (action === 'dispatch') {
    if (transfer.status !== 'Draft') throw new Error('Only draft transfers can be dispatched.')
    const stock = state.balances.find((b) => b.productId === transfer.productId && b.branchId === transfer.fromBranchId)
    if (!stock || stock.onHand < transfer.dispatchedQty) throw new Error('Insufficient source stock to dispatch this transfer.')
    next = changeStock(state, transfer.productId, transfer.fromBranchId, -transfer.dispatchedQty, { ref: `${id}-OUT`, type: 'Transfer', actor: actor.name, time: at, sourceRef: id, reason: `Dispatched to ${transfer.toBranch}` })
    updated.status = 'Dispatched'
  } else if (action === 'receive') {
    if (transfer.status !== 'Dispatched') throw new Error('Only dispatched transfers can be received once.')
    if (accepted === undefined || !validStockQuantity(accepted) || accepted > transfer.dispatchedQty) throw new Error('Enter the accepted quantity between zero and the dispatched quantity.')
    if (accepted > 0) next = changeStock(state, transfer.productId, transfer.toBranchId, accepted, { ref: `${id}-IN`, type: 'Transfer', actor: actor.name, time: at, sourceRef: id, reason: `Received from ${transfer.fromBranch}` })
    updated = { ...updated, receivedQty: accepted, status: accepted < transfer.dispatchedQty ? 'Shortfall' : 'Received' }
  } else {
    if (transfer.status !== 'Shortfall') throw new Error('Only an open transfer shortfall can be resolved.')
    if (action !== 'additional' && !canApproveStock(actor.role)) throw new Error('A manager or owner must authorise a transfer return or write-off.')
    const remaining = transfer.dispatchedQty - (transfer.receivedQty ?? 0) - (transfer.returnedQty ?? 0) - (transfer.writtenOffQty ?? 0)
    const quantity = accepted ?? (action === 'writeoff' ? remaining : 0)
    if (!validStockQuantity(quantity) || quantity <= 0 || quantity > remaining) throw new Error('Enter a positive whole quantity no greater than the unresolved shortfall.')
    if (!reason.trim() && action !== 'writeoff') throw new Error('Enter a reason for this shortfall decision.')
    const note = reason.trim() || 'Shortfall written off'
    if (action === 'return') access(actor, transfer.fromBranchId)
    const history = [...(transfer.resolutions ?? []), { action, quantity, reason: note, actor: actor.name, at }]
    if (action !== 'writeoff') next = changeStock(state, transfer.productId, action === 'return' ? transfer.fromBranchId : transfer.toBranchId, quantity, { ref: `${id}-RES-${history.length}`, type: 'Transfer', actor: actor.name, time: at, sourceRef: id, reason: `${action === 'return' ? 'Returned to source' : 'Additional receipt'}: ${note}` })
    updated = { ...updated, receivedQty: (transfer.receivedQty ?? 0) + (action === 'additional' ? quantity : 0), returnedQty: (transfer.returnedQty ?? 0) + (action === 'return' ? quantity : 0), writtenOffQty: (transfer.writtenOffQty ?? 0) + (action === 'writeoff' ? quantity : 0), resolutions: history, status: quantity === remaining ? 'Received' : 'Shortfall' }

  }
  return { ...next, transfers: state.transfers.map((t) => t.id === id ? updated : t) }
}
