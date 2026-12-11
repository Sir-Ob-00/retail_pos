import type { InventoryState, StockMovementRow } from '../../inventory/types'
import type { SaleRecord } from '../../sales/types'
import type { DemoProduct } from '../types'

// Reconstruct sample opening balances so sample receipts and returns reconcile
// to the same current stock snapshot used by checkout and inventory.
export function seedStockHistory(inventory: InventoryState, sales: SaleRecord[], products: DemoProduct[], openingDate: string) {
  const balances = inventory.balances.map((balance) => ({ ...balance,
    productId: products.find((p) => p.sku === balance.sku)?.id,
    reorder: products.find((p) => p.sku === balance.sku)?.reorderThreshold ?? balance.reorder,
  }))
  const events: { productId: string; branchId: string; delta: number; type: 'Sale' | 'Return'; ref: string; source: string; at: string; actor: string }[] = []
  for (const sale of sales) {
    const match = sale.time.match(/^(\d+):(\d+)/)
    const hour = (Number(match?.[1] ?? 12) % 12) + (sale.time.includes('PM') ? 12 : 0)
    const at = `${sale.date}T${String(hour).padStart(2, '0')}:${match?.[2] ?? '00'}:00Z`
    for (const line of sale.lines) events.push({ productId: line.productId, branchId: sale.branchId, delta: -line.quantity, type: 'Sale', ref: `SALE-${sale.id}-${line.id}`, source: sale.id, at, actor: sale.cashierName })
    for (const refund of sale.refunds) if (refund.disposition === 'sellable') for (const item of refund.items) {
      const line = sale.lines.find((l) => l.id === item.lineId)
      if (line) events.push({ productId: line.productId, branchId: sale.branchId, delta: item.quantity, type: 'Return', ref: `${refund.id}-${line.id}`, source: sale.id, at: refund.refundedAt, actor: refund.actorName })
    }
  }
  events.sort((a, b) => a.at.localeCompare(b.at))
  const movements: StockMovementRow[] = []
  for (const balance of balances) {
    const relevant = events.filter((event) => event.productId === balance.productId && event.branchId === balance.branchId)
    if (!balance.initialized && relevant.length === 0) continue
    balance.initialized = true
    let running = balance.onHand - relevant.reduce((sum, event) => sum + event.delta, 0)
    movements.push({ ref: `SEED-OPEN-${balance.id}`, productName: balance.productName, sku: balance.sku, image: balance.image, branchId: balance.branchId, branchName: balance.branchName, type: 'Opening Stock', qtyChange: running, balanceAfter: running, actor: 'Demo setup', time: `${openingDate}T08:00:00Z`, sourceRef: 'Sample opening balances' })
    for (const event of relevant) {
      running += event.delta
      movements.push({ ref: event.ref, productName: balance.productName, sku: balance.sku, image: balance.image, branchId: balance.branchId, branchName: balance.branchName, type: event.type, qtyChange: event.delta, balanceAfter: running, actor: event.actor, time: event.at, sourceRef: event.source })
    }
    balance.revision = relevant.length + 1
  }
  return { balances, movements: movements.sort((a, b) => b.time.localeCompare(a.time)) }
}
