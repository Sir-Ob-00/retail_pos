import { printHtmlDocument } from '../../../shared/lib/exportUtils'
import type { SystemSettings } from '../../settings/types'
import type { SaleRecord } from '../types'
import { buildReceiptHtml } from './receiptHtml'

export function printSaleReceipt(sale: SaleRecord, currency: string, settings: Pick<SystemSettings, 'business' | 'receipt'>) {
  printHtmlDocument(`Receipt ${sale.id}`, buildReceiptHtml(sale, currency, settings))
}
