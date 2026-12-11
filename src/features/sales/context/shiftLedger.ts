import type { CashierShift, SaleRecord } from '../types'

export const roundCash = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
export const expectedCash = (shift: CashierShift) =>
  roundCash(shift.openingFloat + shift.cashSales - shift.cashRefunds)

export function validCash(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 999999999 && Math.abs(value - roundCash(value)) < 0.000001
}

export function openShift(shifts: CashierShift[], shift: CashierShift): CashierShift[] {
  if (!validCash(shift.openingFloat)) throw new Error('Enter a valid opening float with up to two decimal places.')
  const conflict = shifts.find((s) => !s.closedAt && s.businessId === shift.businessId &&
    (s.cashierId === shift.cashierId || (s.branchId === shift.branchId && s.tillCode === shift.tillCode)))
  if (conflict) throw new Error(`Close shift ${conflict.id} before opening another shift for this cashier or till.`)
  return [shift, ...shifts]
}

export function recordShiftSale(shifts: CashierShift[], sale: SaleRecord): CashierShift[] {
  if (!validCash(sale.totalAmount) || sale.totalAmount === 0) throw new Error('Invalid sale total.')
  const shift = shifts.find((s) => s.id === sale.shiftId && !s.closedAt &&
    s.businessId === sale.businessId && s.branchId === sale.branchId && s.tillCode === sale.tillCode)
  if (!shift) throw new Error('Open a shift for this shop and till before completing a sale.')
  return shifts.map((s) => s.id !== shift.id ? s : {
    ...s,
    saleCount: s.saleCount + 1,
    cashSales: roundCash(s.cashSales + (sale.tender === 'Cash' ? sale.totalAmount : 0)),
    nonCashSales: roundCash(s.nonCashSales + (sale.tender !== 'Cash' ? sale.totalAmount : 0)),
  })
}

export function recordShiftRefund(shifts: CashierShift[], shiftId: string, amount: number): CashierShift[] {
  if (!validCash(amount)) throw new Error('Invalid cash refund amount.')
  if (!shifts.some((s) => s.id === shiftId && !s.closedAt)) throw new Error('Open a shift before issuing a cash refund.')
  return shifts.map((s) => s.id === shiftId ? { ...s, cashRefunds: roundCash(s.cashRefunds + amount) } : s)
}

export function closeShift(shifts: CashierShift[], shiftId: string, countedCash: number, note: string, closedAt: string): CashierShift[] {
  if (!validCash(countedCash)) throw new Error('Enter a valid counted cash amount with up to two decimal places.')
  const shift = shifts.find((s) => s.id === shiftId && !s.closedAt)
  if (!shift) throw new Error('This shift is already closed or no longer available.')
  if (roundCash(countedCash - expectedCash(shift)) !== 0 && !note.trim()) throw new Error('Add a note explaining the cash variance.')
  return shifts.map((s) => s.id === shiftId ? { ...s, countedCash, closingNote: note.trim(), closedAt } : s)
}
