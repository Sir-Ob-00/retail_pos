import type { SaleRecord } from '../types'
import type { SystemSettings } from '../../settings/types'
import { printSaleReceipt } from './printReceipt'

export function completeSaleWithReceipt(sale: SaleRecord, commit: (sale: SaleRecord) => SaleRecord, currency: string, settings: Pick<SystemSettings, 'business' | 'receipt'>, print = printSaleReceipt) {
  const posted = commit(sale)
  let printMessage = ''
  if (settings.receipt.autoPrintOnComplete) {
    try { print(posted, currency, settings); printMessage = 'Receipt print dialog requested.' }
    catch { printMessage = 'Sale saved. Automatic printing could not open; use Print to retry.' }
  }
  return { sale: posted, printMessage }
}
