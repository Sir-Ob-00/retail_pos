import { LiveStockDocumentsView } from '../components/LiveStockDocumentsView'
import type { StockDocumentKind } from '../types'

export function StockDocumentsPage({ kind: _kind }: { kind: StockDocumentKind }) {
  void _kind
  return <LiveStockDocumentsView />
}
