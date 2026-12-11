import type { BranchAssignment } from '../../auth/types'
import { INITIAL_POS_PRODUCTS } from '../../sales/data/posCatalog'
import type { InventoryState, StockBalanceRow } from '../types'
import { INITIAL_BALANCES, INITIAL_MOVEMENTS } from './inventorySeed'

export function createInventoryState(businessId: string, branches: BranchAssignment[]): InventoryState {
  const seeded = businessId === 'biz_apex_01'
  const balances = seeded ? INITIAL_BALANCES : []
  const branchMap = new Map(branches.map((branch) => [branch.id, branch.name]))
  // Keep all Apex sample branches available when changing demo users.
  for (const balance of balances) if (!branchMap.has(balance.branchId)) branchMap.set(balance.branchId, balance.branchName)
  const missing: StockBalanceRow[] = []
  for (const [branchId, branchName] of branchMap) {
    for (const product of INITIAL_POS_PRODUCTS) {
      if (balances.some((b) => b.branchId === branchId && b.sku === product.sku)) continue
      missing.push({ id: `${branchId}:${product.sku}`, branchId, branchName, sku: product.sku, productName: product.name, image: product.image, onHand: 0, reorder: 5, revision: 0, initialized: false })
    }
  }
  return { balances: [...balances, ...missing], movements: seeded ? INITIAL_MOVEMENTS : [], documents: [] }
}
