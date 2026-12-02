import { useCallback, useMemo, useState } from 'react'
import type { RefundSubmitPayload } from '../components/RefundModal'
import { INITIAL_SALES_DATA } from '../data/mockSales'
import { INITIAL_POS_PRODUCTS } from '../data/posCatalog'
import type { SaleRecord } from '../types'
import { SalesContext, type PosProduct } from './salesContextDef'

export function SalesProvider({ children }: { children: React.ReactNode }) {
  const [sales, setSales] = useState<SaleRecord[]>(INITIAL_SALES_DATA)
  const [products, setProducts] = useState<PosProduct[]>(INITIAL_POS_PRODUCTS)

  const addSale = useCallback((sale: SaleRecord) => {
    setSales((prev) => [sale, ...prev])
    setProducts((prev) =>
      prev.map((prod) => {
        const soldLine = sale.lines.find((l) => l.productId === prod.id)
        if (!soldLine) return prod
        return { ...prod, stock: Math.max(0, prod.stock - soldLine.quantity) }
      }),
    )
  }, [])

  const reprintSale = useCallback(
    (saleId: string) => {
      let nextCount = 1
      setSales((prev) =>
        prev.map((s) => {
          if (s.id !== saleId) return s
          nextCount = s.reprintCount + 1
          return { ...s, reprintCount: nextCount }
        }),
      )
      return nextCount
    },
    [],
  )

  const refundSale = useCallback(
    (saleId: string, payload: RefundSubmitPayload, actorName: string) => {
      const refundId = `REF-${Math.floor(1000 + Math.random() * 9000)}`

      setSales((prev) =>
        prev.map((sale) => {
          if (sale.id !== saleId) return sale

          const updatedLines = sale.lines.map((line) => {
            const match = payload.items.find((it) => it.lineId === line.id)
            if (!match) return line
            return { ...line, refundedQty: line.refundedQty + match.quantity }
          })

          const newRefundedAmount = Math.min(
            sale.totalAmount,
            sale.refundedAmount + payload.totalRefunded,
          )
          const fullyRefunded = updatedLines.every((l) => l.refundedQty >= l.quantity)

          return {
            ...sale,
            lines: updatedLines,
            refundedAmount: newRefundedAmount,
            status: fullyRefunded ? 'Refunded' : 'Partially Refunded',
            refunds: [
              {
                id: refundId,
                refundedAt: 'Just now',
                actorName,
                reason: payload.reason,
                disposition: payload.disposition,
                items: payload.items,
                totalRefunded: payload.totalRefunded,
              },
              ...sale.refunds,
            ],
          }
        }),
      )

      // Restock sellable returns back to inventory
      if (payload.disposition === 'sellable') {
        setProducts((prev) =>
          prev.map((prod) => {
            const returned = payload.items.find((it) => it.sku === prod.sku)
            if (!returned) return prod
            return { ...prod, stock: prod.stock + returned.quantity }
          }),
        )
      }

      return refundId
    },
    [],
  )

  const approveReview = useCallback((saleId: string) => {
    setSales((prev) =>
      prev.map((s) =>
        s.id === saleId
          ? { ...s, status: 'Confirmed', syncState: 'synced', reviewNote: undefined }
          : s,
      ),
    )
  }, [])

  const value = useMemo(
    () => ({
      sales,
      products,
      addSale,
      reprintSale,
      refundSale,
      approveReview,
    }),
    [sales, products, addSale, reprintSale, refundSale, approveReview],
  )

  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>
}

export default SalesProvider
