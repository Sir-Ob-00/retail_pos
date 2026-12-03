import { useSettings } from '../../settings'
import { buildReceiptHtml } from '../lib/receiptHtml'
import type { SaleRecord } from '../types'

export interface ThermalReceiptViewProps {
  sale: SaleRecord
  currency: string
}

export function ThermalReceiptView({ sale, currency }: ThermalReceiptViewProps) {
  const { settings } = useSettings()
  return <div className="mx-auto w-full max-w-[330px] rounded-xl border border-divider bg-white shadow-sm" dangerouslySetInnerHTML={{ __html: buildReceiptHtml(sale, currency, settings) }} />
}
export default ThermalReceiptView
