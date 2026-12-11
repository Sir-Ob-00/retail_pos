import type { BranchAssignment } from '../../auth/types'
import { createInventoryState } from '../../inventory/data/createInventoryState'
import { INITIAL_POS_PRODUCTS } from '../../sales/data/posCatalog'
import { INITIAL_SALES_DATA } from '../../sales/data/mockSales'
import { roundCash } from '../../sales/context/shiftLedger'
import type { CashierShift } from '../../sales/types'
import type { DemoState } from '../types'
import { seedStockHistory } from './seedStockHistory'
import { seedSync } from '../sync/seedSync'
import { catalogueOptions } from '../../catalogue/lib/options'

export function createDemoState(businessId: string, branches: BranchAssignment[], now = new Date(), timezone = 'Africa/Accra'): DemoState {
  const inventory = createInventoryState(businessId, branches)
  const products = INITIAL_POS_PRODUCTS.map((p) => ({ id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, category: p.category, price: p.price, image: p.image, reorderThreshold: p.category === 'Accessories' ? 10 : 5, trackStock: true, status: 'Active' as const }))
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const shiftDate = (offset: number) => { const day = new Date(`${today}T12:00:00Z`); day.setUTCDate(day.getUTCDate() - offset); return day.toISOString().slice(0, 10) }
  const sales = businessId !== 'biz_apex_01' ? [] : INITIAL_SALES_DATA.map((sale) => {
    const date = shiftDate(sale.dateGroup === 'today' ? 0 : sale.dateGroup === 'yesterday' ? 1 : 3)
    return { ...sale, currency: 'GHS', timezone, cashierId: sale.cashierName === 'Kofi Mensah' ? 'usr_cashier_01' : `sample-${sale.cashierName}`, businessId, date, shiftId: `${sale.shiftId}-${date}`, postedAt: undefined,
      lines: sale.lines.map((line) => {
        const product = products.find((p) => p.id === line.productId || p.sku === line.sku)
        return { ...line, productId: product?.id ?? line.productId, category: product?.category ?? 'Accessories' }
      }),
      refunds: sale.refunds.map((refund) => ({ ...refund, refundedAt: `${date}T12:00:00Z` })),
    }
  })
  const shifts: CashierShift[] = []
  for (const sale of sales) {
    let shift = shifts.find((s) => s.id === sale.shiftId)
    if (!shift) {
      shift = { id: sale.shiftId, businessId, branchId: sale.branchId, branchName: sale.branchName, tillCode: sale.tillCode, cashierId: sale.cashierId, cashierName: sale.cashierName, currency: 'GHS', openedAt: `${sale.date}T08:00:00Z`, closedAt: `${sale.date}T18:00:00Z`, openingFloat: 500, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }
      shifts.push(shift)
    }
    shift.saleCount += 1
    if (sale.tender === 'Cash') { shift.cashSales = roundCash(shift.cashSales + sale.totalAmount); shift.cashRefunds = roundCash(shift.cashRefunds + sale.refundedAmount) }
    else shift.nonCashSales = roundCash(shift.nonCashSales + sale.totalAmount)
    shift.countedCash = roundCash(shift.openingFloat + shift.cashSales - shift.cashRefunds)
  }
  const stock = seedStockHistory(inventory, sales, products, shiftDate(7))
  const state = { ...inventory, ...stock, products, sales, shifts, transfers: [], approvals: [], baskets: {} }
  return { ...state, ...catalogueOptions(state), ...seedSync(state, branches, now.toISOString()) }
}
