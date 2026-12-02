import { createContext } from 'react'
import type { RefundSubmitPayload } from '../components/RefundModal'
import type { SaleRecord } from '../types'

export interface PosProduct {
  id: string
  name: string
  sku: string
  barcode: string
  category: 'Laptops' | 'Desktops' | 'Monitors' | 'Accessories'
  price: number
  stock: number
  image: string
}

export interface SalesContextValue {
  sales: SaleRecord[]
  products: PosProduct[]
  addSale: (sale: SaleRecord) => void
  reprintSale: (saleId: string) => number
  refundSale: (saleId: string, payload: RefundSubmitPayload, actorName: string) => string
  approveReview: (saleId: string) => void
}

export const SalesContext = createContext<SalesContextValue | null>(null)
