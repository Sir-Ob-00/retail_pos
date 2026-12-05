import { type ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { InventoryContext, type InventoryContextValue } from './inventoryContextDef'
import { canApproveStock, canEditStock, createStockDocument, postManualStockMovement, transitionStockDocument, updateStockDraft } from './stockLedger'

export function InventoryProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { state, mutate } = useDemo()
  const role = session?.activeBusiness.role
  const productMap = new Map(state.products.map((p) => [p.id, p]))
  const activeTrackedBalances = state.balances
    .filter((balance) => {
      if (!balance.productId) return true
      const prod = productMap.get(balance.productId)
      if (!prod) return true
      return prod.trackStock && prod.status === 'Active'
    })
    .map((balance) => ({
      ...balance,
      unit: (balance.productId ? productMap.get(balance.productId)?.unit : undefined) || 'Each',
    }))

  const value: InventoryContextValue = {
    balances: activeTrackedBalances, movements: state.movements, documents: state.documents,
    canEdit: Boolean(role && canEditStock(role)),
    canApprove: Boolean(role && canApproveStock(role)),
    createDocument: (kind, branchId, reference, balanceIds) => {
      const id = `${kind === 'opening' ? 'OPN' : 'CNT'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => {
        const prepared = { ...current, balances: current.balances.map((balance) => ({ ...balance, unit: current.products.find((p) => p.id === balance.productId)?.unit || 'Each' })) }
        return { ...current, ...createStockDocument(prepared, { id, kind, branchId, reference, balanceIds }, actor, new Date().toISOString()) }
      })
      return id
    },
    updateDraft: (id, patch) => mutate((current, actor) => ({ ...current, ...updateStockDraft(current, id, patch, actor) })),
    transitionDocument: (id, action) => mutate((current, actor) => ({ ...current, ...transitionStockDocument(current, id, action, actor, new Date().toISOString()) })),
    postMovement: (balanceId, delta, type, reason) => {
      const id = `MOV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => ({ ...current, ...postManualStockMovement(current, { id, balanceId, delta, type, reason }, actor, new Date().toISOString()) }))
      return id
    },
  }
  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>
}
