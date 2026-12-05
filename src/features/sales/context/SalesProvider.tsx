import type { ReactNode } from 'react'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { postRefund } from '../../demo/lib/operations'
import { openCheckoutShift, closeCheckoutShift, recordCheckout, resolveSyncReview, canReachDemoServer } from '../../demo/sync/engine'
import { useSettings } from '../../settings/context/useSettings'
import type { SaleRecord } from '../types'
import { SalesContext, type SalesContextValue } from './salesContextDef'
import { requireCapability } from '../../auth/lib/permissions'
import { advanceSubscription, checkoutBlocked } from '../../subscriptions/lib/lifecycle'
import { productPrice } from '../../demo/lib/pricing'

export function SalesProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { state, mutate } = useDemo()
  const { settings } = useSettings()
  const { logAudit, isCheckoutBlocked, subscription } = useWorkspaceData()
  const business = session?.activeBusiness
  const branch = session?.activeBranch || business?.branches[0]
  const activeShift = state.shifts.find((s) => !s.closedAt && s.branchId === branch?.id && s.cashierId === user?.id)
  const till = state.tills.find((t) => t.code === (activeShift?.tillCode ?? `${branch?.code.split('-')[0]}-TILL-01`))
  const offline = till && !canReachDemoServer(till)
  const value: SalesContextValue = {
    sales: state.sales, shifts: state.shifts, activeShift,
    products: (offline ? till.catalogue : state.products).filter((p) => p.status === 'Active').map((p) => ({ ...p, price: productPrice(p, branch?.id), trackStock: p.trackStock, stock: offline ? till.cachedStock[p.id] ?? 0 : state.balances.find((b) => b.productId === p.id && b.branchId === branch?.id)?.onHand ?? 0 })),
    openCashierShift: (openingFloat) => {
      if (!business || !branch || !user) throw new Error('Sign in and select a shop before opening a shift.')
      if (isCheckoutBlocked || checkoutBlocked(advanceSubscription(subscription).status)) throw new Error(`Checkout is blocked. Update billing in Subscriptions.`)
      const prefix = branch.code.split('-')[0] || 'MAIN'
      const id = `SHF-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (!actor.branchIds.includes(branch.id)) throw new Error('This shop is outside your assignments.')
        return openCheckoutShift(current, {
        id, businessId: actor.businessId, branchId: branch.id, branchName: branch.name,
        tillCode: `${prefix}-TILL-01`, cashierId: actor.id, cashierName: actor.name,
        currency: business.currency, timezone: business.timezone, openedAt: new Date().toISOString(), openingFloat,
        cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0,
      }, actor, new Date().toISOString(), settings.receipt)
      })
      logAudit({
        category: 'Shifts',
        action: 'Shift Opened',
        summary: `Opened shift ${id} with ${business.currency} ${openingFloat.toFixed(2)} float`,
        branchName: branch.name,
        entityRef: id,
      })
    },
    closeCashierShift: (countedCash, note) => {
      if (!activeShift) throw new Error('No active shift to close.')
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (activeShift.cashierId !== actor.id || !actor.branchIds.includes(activeShift.branchId)) throw new Error('You can close only your own shift in an assigned shop.')
        return closeCheckoutShift(current, activeShift.id, countedCash, note, actor, new Date().toISOString())
      })
      logAudit({
        category: 'Shifts',
        action: 'Shift Closed',
        summary: `Closed shift ${activeShift.id} · Counted cash ${activeShift.currency} ${countedCash.toFixed(2)}`,
        branchName: activeShift.branchName,
        entityRef: activeShift.id,
        details: note || undefined,
      })
    },
    addSale: (sale) => {
      if (isCheckoutBlocked || checkoutBlocked(advanceSubscription(subscription).status)) throw new Error(`Checkout is blocked. Restore your subscription to complete sales.`)
      let posted: SaleRecord | undefined
      mutate((current, actor) => {
        const next = recordCheckout(current, sale, actor, new Date().toISOString())
        posted = next.sales.find((s) => s.saleUuid === sale.saleUuid)
        return next
      })
      if (posted) {
        logAudit({
          category: 'Sales',
          action: 'Sale Completed',
          summary: `Completed receipt ${posted.id} (${posted.lines.length} item${posted.lines.length > 1 ? 's' : ''} · ${posted.currency || business?.currency || 'GHS'} ${posted.totalAmount.toFixed(2)} via ${posted.tender})`,
          branchName: posted.branchName,
          entityRef: posted.id,
        })
      }
      return posted!
    },
    reprintSale: (saleId) => {
      let count = 0
      mutate((current, actor) => {
        requireCapability(actor.role, 'sales.view')
        const sale = current.sales.find((s) => s.id === saleId && actor.branchIds.includes(s.branchId))
        if (!sale) throw new Error('Sale was not found in your shops.')
        if (actor.role === 'cashier' && sale.cashierId !== actor.id) throw new Error('Cashiers can reprint only their own receipts.')
        count = sale.reprintCount + 1
        return { ...current, sales: current.sales.map((s) => s.id === saleId ? { ...s, reprintCount: count } : s) }
      })
      logAudit({
        category: 'Sales',
        action: 'Receipt Reprinted',
        summary: `Reprinted receipt ${saleId} (copy #${count})`,
        branchName: branch?.name || 'All Branches',
        entityRef: saleId,
      })
      return count
    },
    refundSale: (saleId, payload) => {
      const id = `REF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => {
        const sale = current.sales.find((s) => s.id === saleId)
        const device = current.tills.find((t) => t.code === sale?.tillCode)
        if (!device || !canReachDemoServer(device)) throw new Error('Reconnect to the demo server before posting a refund.')
        return postRefund(current, saleId, payload, actor, id, new Date().toISOString())
      })
      logAudit({
        category: 'Sales',
        action: 'Refund Posted',
        summary: `Posted refund ${id} on ${saleId} (${business?.currency || 'GHS'} ${payload.totalRefunded.toFixed(2)} · ${payload.disposition})`,
        branchName: branch?.name || 'All Branches',
        entityRef: id,
        details: payload.reason,
      })
      return id
    },
    approveReview: (saleId, reason) => {
      mutate((current, actor) => resolveSyncReview(current, saleId, 'accept', reason, actor, new Date().toISOString()))
      logAudit({
        category: 'Exceptions',
        action: 'Sync Sale Approved',
        summary: `Approved queued offline sale ${saleId} after review`,
        branchName: branch?.name || 'All Branches',
        entityRef: saleId,
        details: reason,
      })
    },
  }
  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>
}

export default SalesProvider
