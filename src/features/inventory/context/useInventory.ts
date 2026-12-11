import { useContext } from 'react'
import { InventoryContext } from './inventoryContextDef'

export function useInventory() {
  const value = useContext(InventoryContext)
  if (!value) throw new Error('useInventory requires an InventoryProvider.')
  return value
}
