import { createContext } from 'react'
import type { InventoryActor } from '../../inventory/types'
import type { DemoState } from '../types'

export interface DemoContextValue {
  state: DemoState
  persistenceError?: string
  mutate: (change: (state: DemoState, actor: InventoryActor) => DemoState) => void
}
export const DemoContext = createContext<DemoContextValue | null>(null)
