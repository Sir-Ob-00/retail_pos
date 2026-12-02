import type { ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { postRefund, postSale } from '../../demo/lib/operations'
import { closeShift, openShift } from './shiftLedger'
import { SalesContext, type SalesContextValue } from './salesContextDef'
import { requireCapability } from '../../auth/lib/permissions'

export function SalesProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { state, mutate } = useDemo()
  const business = session?.activeBusiness
  const branch = session?.activeBranch || business?.branches[0]
  const activeShift = state.shifts.find((s) => !s.closedAt && s.branchId === branch?.id && s.cashierId === user?.id)
  const value: SalesContextValue = {
    sales: state.sales, shifts: state.shifts, activeShift,
    products: state.products.filter((p) => p.status === 'Active').map((p) => ({ ...p, stock: state.balances.find((b) => b.productId === p.id && b.branchId === branch?.id)?.onHand ?? 0 })),
    openCashierShift: (openingFloat) => {
      if (!business || !branch || !user) throw new Error('Sign in and select a shop before opening a shift.')
      const prefix = branch.code.split('-')[0] || 'MAIN'
      const id = `SHF-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (!actor.branchIds.includes(branch.id)) throw new Error('This shop is outside your assignments.')
        return { ...current, shifts: openShift(current.shifts, {
        id, businessId: actor.businessId, branchId: branch.id, branchName: branch.name,
        tillCode: `${prefix}-TILL-01`, cashierId: actor.id, cashierName: actor.name,
        currency: business.currency, openedAt: new Date().toISOString(), openingFloat,
        cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0,
      }) }
      })
    },
    closeCashierShift: (countedCash, note) => {
      if (!activeShift) throw new Error('No active shift to close.')
      mutate((current, actor) => {
        requireCapability(actor.role, 'checkout')
        if (activeShift.cashierId !== actor.id || !actor.branchIds.includes(activeShift.branchId)) throw new Error('You can close only your own shift in an assigned shop.')
        return { ...current, shifts: closeShift(current.shifts, activeShift.id, countedCash, note, new Date().toISOString()) }
      })
    },
    addSale: (sale) => mutate((current, actor) => postSale(current, sale, actor)),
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
      mutate((current, actor) => postRefund(current, saleId, payload, actor, id, new Date().toISOString()))
      return id
    },
    approveReview: (saleId) => mutate((current, actor) => {
      if (!['business_owner', 'branch_manager', 'platform_operator'].includes(actor.role)) throw new Error('A manager must review this sale.')
      const sale = current.sales.find((s) => s.id === saleId && actor.branchIds.includes(s.branchId))
      if (!sale) throw new Error('Sale was not found in your shops.')
      return { ...current, sales: current.sales.map((s) => s.id === saleId ? { ...s, status: 'Confirmed', syncState: 'synced', reviewNote: undefined } : s) }
    }),
  }
  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>
}

export default SalesProvider
