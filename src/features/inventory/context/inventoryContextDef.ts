import { createContext } from 'react'
import type { InventoryState, StockDocumentAction, StockDocumentKind } from '../types'

export interface InventoryContextValue extends InventoryState {
  canEdit: boolean
  canApprove: boolean
  createDocument: (kind: StockDocumentKind, branchId: string, reference: string, balanceIds: string[]) => string
  updateDraft: (id: string, patch: { quantities?: Record<string, number | null>; note?: string }) => void
  transitionDocument: (id: string, action: StockDocumentAction) => void
  postMovement: (balanceId: string, delta: number, type: 'Received' | 'Adjusted' | 'Damaged', reason: string) => string
}

export const InventoryContext = createContext<InventoryContextValue | null>(null)
