import { createContext } from 'react'
import type { RefundSubmitPayload } from '../components/RefundModal'
import type { CashierShift, SaleRecord } from '../types'

export interface PosProduct {
  id: string
  name: string
  sku: string
  barcode: string
  category: string
  unit?: string
  price: number
  stock: number
  trackStock?: boolean
  image: string
}

export interface SalesContextValue {
  shifts: CashierShift[]
  activeShift: CashierShift | undefined
  openCashierShift: (openingFloat: number) => void
  closeCashierShift: (countedCash: number, note: string) => void
  sales: SaleRecord[]
  products: PosProduct[]
  addSale: (sale: SaleRecord) => SaleRecord
  reprintSale: (saleId: string) => number
  refundSale: (saleId: string, payload: RefundSubmitPayload, actorName: string) => string
  approveReview: (saleId: string, reason: string) => void
}

export const SalesContext = createContext<SalesContextValue | null>(null)
