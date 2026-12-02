import { type ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../../demo/context/useDemo'
import { InventoryContext, type InventoryContextValue } from './inventoryContextDef'
import { canApproveStock, canEditStock, createStockDocument, postManualStockMovement, transitionStockDocument, updateStockDraft } from './stockLedger'

export function InventoryProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { state, mutate } = useDemo()
  const role = session?.activeBusiness.role
  const value: InventoryContextValue = {
    balances: state.balances, movements: state.movements, documents: state.documents,
    canEdit: Boolean(role && canEditStock(role)),
    canApprove: Boolean(role && canApproveStock(role)),
    createDocument: (kind, branchId, reference, balanceIds) => {
      const id = `${kind === 'opening' ? 'OPN' : 'CNT'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
      mutate((current, actor) => ({ ...current, ...createStockDocument(current, { id, kind, branchId, reference, balanceIds }, actor, new Date().toISOString()) }))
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
