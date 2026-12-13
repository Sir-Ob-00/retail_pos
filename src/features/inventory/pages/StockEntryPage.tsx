import { LiveStockAdjustmentFormView } from '../components/LiveStockAdjustmentFormView'

export interface StockEntryPageProps {
  mode: 'receive' | 'adjust'
}

export function StockEntryPage({ mode: _mode }: StockEntryPageProps) {
  void _mode
  return <LiveStockAdjustmentFormView />
}

export default StockEntryPage
