import type { ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { postRefund } from '../../demo/lib/operations'
import { openCheckoutShift, closeCheckoutShift, recordCheckout, resolveSyncReview, canReachDemoServer } from '../../demo/sync/engine'
import { useSettings } from '../../settings/context/useSettings'
import type { SaleRecord } from '../types'
import { SalesContext, type SalesContextValue } from './salesContextDef'
import { requireCapability } from '../../auth/lib/permissions'

export function SalesProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { state, mutate } = useDemo()
  const { settings } = useSettings()
  const business = session?.activeBusiness
  const branch = session?.activeBranch || business?.branches[0]
  const activeShift = state.shifts.find((s) => !s.closedAt && s.branchId === branch?.id && s.cashierId === user?.id)
  const till = state.tills.find((t) => t.code === (activeShift?.tillCode ?? `${branch?.code.split('-')[0]}-TILL-01`))
  const offline = till && !canReachDemoServer(till)
  const value: SalesContextValue = {
    sales: state.sales, shifts: state.shifts, activeShift,
    products: (offline ? till.catalogue : state.products).filter((p) => p.status === 'Active').map((p) => ({ ...p, stock: offline ? till.cachedStock[p.id] ?? 0 : state.balances.find((b) => b.productId === p.id && b.branchId === branch?.id)?.onHand ?? 0 })),
    openCashierShift: (openingFloat) => {
      if (!business || !branch || !user) throw new Error('Sign in and select a shop before opening a shift.')
      const prefix = branch.code.split('-')[0] || 'MAIN'
      const id = `SHF-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (!actor.branchIds.includes(branch.id)) throw new Error('This shop is outside your assignments.')
        return openCheckoutShift(current, {
        id, businessId: actor.businessId, branchId: branch.id, branchName: branch.name,
        tillCode: `${prefix}-TILL-01`, cashierId: actor.id, cashierName: actor.name,
        currency: business.currency, openedAt: new Date().toISOString(), openingFloat,
        cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0,
      }, actor, new Date().toISOString(), settings.receipt)
      })
    },
    closeCashierShift: (countedCash, note) => {
      if (!activeShift) throw new Error('No active shift to close.')
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (activeShift.cashierId !== actor.id || !actor.branchIds.includes(activeShift.branchId)) throw new Error('You can close only your own shift in an assigned shop.')
        return closeCheckoutShift(current, activeShift.id, countedCash, note, actor, new Date().toISOString())
      })
    },
    addSale: (sale) => {
      let posted: SaleRecord | undefined
      mutate((current, actor) => {
        const next = recordCheckout(current, sale, actor, new Date().toISOString())
        posted = next.sales.find((s) => s.saleUuid === sale.saleUuid)
        return next
      })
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
      return id
    },
    approveReview: (saleId, reason) => mutate((current, actor) => resolveSyncReview(current, saleId, 'accept', reason, actor, new Date().toISOString())),
  }
  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>
}

export default SalesProvider
