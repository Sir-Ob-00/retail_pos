import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

const SAMPLE_CSV_PREVIEW = [
  { sku: 'SKU-LPT-MBP14', barcode: '8901001001', name: 'MacBook Pro 14" M3', price: 18500, action: 'Update' as const, error: null },
  { sku: 'SKU-LPT-ASUSG14', barcode: '8901001009', name: 'ASUS ROG Zephyrus G14', price: 16800, action: 'Create' as const, error: null },
  { sku: 'SKU-MON-SAM32', barcode: '8901003001', name: 'Samsung 32" Smart Monitor', price: 4200, action: 'Error' as const, error: 'Duplicate barcode (8901003001)' },
]

export function CatalogueImportPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { importSampleCsv } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const handleImport = () => {
    importSampleCsv()
    navigate('/catalogue', {
      state: { notice: 'CSV import completed: 1 created, 1 updated, 1 duplicate barcode skipped.' },
    })
  }

  return (
    <div className="space-y-4 pb-8 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link
          to="/catalogue"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to catalogue"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">Import Catalogue CSV</h1>
          <p className="text-xs text-ink-muted">Row validation &amp; duplicate barcode check</p>
        </div>
      </div>

      <div className="rounded-xl border border-primary/20 bg-surface shadow-2xs overflow-hidden">
        <div className="border-b border-primary/15 bg-selected/55 px-4 py-3 text-xs font-bold uppercase tracking-wider text-primary">
          Import Preview (3 rows)
        </div>

        <div className="divide-y divide-divider/50">
          {SAMPLE_CSV_PREVIEW.map((row) => (
            <div key={row.sku} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="font-semibold text-ink text-sm">{row.name}</div>
                <div className="font-mono text-xs text-ink-muted mt-0.5">
                  {row.sku} &middot; {row.barcode} &middot; {currency} {formatMoney(row.price)}
                </div>
                {row.error && <div className="text-xs text-rose-700 font-medium mt-1">{row.error}</div>}
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold shrink-0 ${
                  row.action === 'Create'
                    ? 'bg-emerald-100 text-emerald-800'
                    : row.action === 'Update'
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-rose-100 text-rose-800'
                }`}
              >
                {row.action}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-divider bg-app/30 px-4 py-3.5">
          <Link
            to="/catalogue"
            className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={handleImport}
            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Import Valid Rows (2)</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default CatalogueImportPage
