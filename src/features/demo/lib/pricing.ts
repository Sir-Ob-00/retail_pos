import type { DemoProduct } from '../types'
import { validCash } from '../../sales/context/shiftLedger'

export function productPrice(product: Pick<DemoProduct, 'price' | 'branchPrices'>, branchId?: string) {
  return (branchId ? product.branchPrices?.[branchId] : undefined) ?? product.price
}

export function branchCatalogue(products: DemoProduct[], branchId: string): DemoProduct[] {
  return products.map((product) => ({ ...structuredClone(product), price: productPrice(product, branchId),
    branchPrices: product.branchPrices?.[branchId] !== undefined ? { [branchId]: product.branchPrices[branchId] } : undefined }))
}

export function mergeBranchPrices(previous: Record<string, number> | undefined, proposed: Record<string, number>, allowedBranches: string[]) {
  for (const [branchId, price] of Object.entries(proposed)) {
    if (!branchId || !validCash(price)) throw new Error('Branch prices must be non-negative amounts with at most two decimal places.')
    if (!allowedBranches.includes(branchId) && previous?.[branchId] !== price) throw new Error('You cannot change prices for an unassigned branch.')
  }
  const result = { ...previous }
  for (const branchId of allowedBranches) {
    if (Object.hasOwn(proposed, branchId)) result[branchId] = proposed[branchId]
    else delete result[branchId]
  }
  return result
}
