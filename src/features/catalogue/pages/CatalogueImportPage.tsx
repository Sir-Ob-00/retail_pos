import { useContext, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveProductImportView } from '../components/LiveProductImportView'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CategoryType } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile, parseCsvText } from '../../../shared/lib/exportUtils'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  DownloadIcon,
  PlusIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import { validateCatalogueCsv } from '../lib/csvImport'

function pickImageForCategory(category: CategoryType): string {
  if (category === 'Laptops') return PRODUCT_IMAGES.thinkpad
  if (category === 'Desktops') return PRODUCT_IMAGES.miniPc
  if (category === 'Monitors') return PRODUCT_IMAGES.monitorUltrawide
  return '/images/products/generic-product.svg'
}

export function CatalogueImportPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveProductImportView />
  }
  return <LegacyCatalogueImportPage />
}

function LegacyCatalogueImportPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { catalogue, catalogueCategories, productUnits, importProductsBatch } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [mode, setMode] = useState<'create' | 'update'>('create')
  const [fileName, setFileName] = useState<string | null>(null)
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [parseError, setParseError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const validation = useMemo(() => validateCatalogueCsv(rawRows, catalogue, { categories: catalogueCategories.filter((o) => o.status === 'Active').map((o) => o.name), units: productUnits.filter((o) => o.status === 'Active').map((o) => o.name) }, mode), [rawRows, catalogue, catalogueCategories, productUnits, mode])
  const validatedRows = validation.rows
  const readVersion = useRef(0)

  const validRows = validatedRows.filter((r) => r.errors.length === 0)
  const invalidRows = validatedRows.filter((r) => r.errors.length > 0)

  const processFile = (file: File) => {
    const version = ++readVersion.current
    setParseError(null)
    setRawRows([])
    setFileName(null)
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setParseError('Please select a valid .csv file.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (version !== readVersion.current) return
      let parsed: string[][]
      try { parsed = parseCsvText(String(reader.result || '')) }
      catch (cause) { setParseError(cause instanceof Error ? cause.message : 'Invalid CSV file.'); return }
      if (parsed.length < 2) {
        setParseError('CSV file must include a header row and at least one product row.')
        setRawRows([])
        return
      }
      setFileName(file.name)
      setRawRows(parsed)
    }
    reader.onerror = () => {
      if (version === readVersion.current) setParseError('Could not read the selected file.')
    }
    reader.readAsText(file)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
    e.target.value = ''
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  const sampleRows = () => {
    const category = catalogueCategories.find((o) => o.status === 'Active')?.name || ''
    const unit = productUnits.find((o) => o.name === 'Each' && o.status === 'Active')?.name || productUnits.find((o) => o.status === 'Active')?.name || ''
    if (mode === 'update') return [['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold', 'unit'], ...catalogue.slice(0, 2).map((p) => [p.name, p.sku, p.barcode, p.category, String(p.price), '', String(p.reorderThreshold), p.unit || 'Each'])]
    return [
      ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold', 'unit'],
      ['Sample Retail Product', 'DEMO-ITEM-001', '', category, '10.00', '5', '2', unit],
      ['Second Retail Product', 'DEMO-ITEM-002', '', category, '25.00', '3', '1', unit],
    ]
  }
  const handleDownloadTemplate = () => downloadCsvFile('catalogue_import_template.csv', sampleRows())
  const handleLoadSampleInBrowser = () => {
    readVersion.current += 1
    setFileName('sample_retail_catalogue.csv')
    setParseError(null)
    setRawRows(sampleRows())
  }

  const handleImport = () => {
    if (validRows.length === 0) return
    try {
    const created = importProductsBatch(
      validRows.map((row) => ({
        name: row.name,
        sku: row.sku,
        barcode: row.barcode,
        category: row.category,
        unit: row.unit,
        price: row.price,
        stock: row.stock,
        reorderThreshold: row.reorderThreshold,
        trackStock: true,
        image: pickImageForCategory(row.category),
      })), mode,
    )
    navigate('/catalogue', {
      state: {
        notice: `${mode === 'update' ? 'Updated' : 'Imported'} ${created.length} product${created.length > 1 ? 's' : ''} from ${fileName || 'CSV'}. They are now live in Catalogue, Inventory, and POS.`,
      },
    })
    } catch (cause) { setParseError(cause instanceof Error ? cause.message : 'Unable to import products.') }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
              Import Products via CSV
            </h1>
            <p className="text-xs text-ink-muted">
              Upload a local .csv file, validate SKUs and barcodes row-by-row, and publish to POS
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download CSV Template</span>
        </button>
      </div>

      {parseError && (
        <Alert variant="danger" onDismiss={() => setParseError(null)} className="text-sm">
          {parseError}
        </Alert>
      )}

      {validation.errors.length > 0 && <Alert variant="danger">{validation.errors.join('; ')}</Alert>}
      <div className="rounded-xl border border-divider bg-surface p-4 space-y-2">
        <label className="block text-sm font-semibold" htmlFor="csv-mode">Import mode</label>
        <select id="csv-mode" value={mode} onChange={(e) => { setMode(e.target.value as 'create' | 'update'); setParseError(null) }} className="rounded-lg border border-divider bg-surface px-3 py-2 text-sm">
          <option value="create">Create new products</option>
          <option value="update">Update existing products by SKU</option>
        </select>
        <p className="text-xs text-ink-muted">{mode === 'update' ? 'Matches SKUs without regard to case. Review old / new values below. Leave stock blank; quantities, branch prices, images, tracking and product status are preserved. Blank barcodes and omitted unit columns keep existing values.' : 'Creates new products. Existing SKUs are rejected.'}</p>
      </div>
      {/* Local File Upload / Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center space-y-3 transition ${
          isDragging
            ? 'border-primary bg-selected/50'
            : 'border-divider bg-surface hover:border-primary/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-selected text-primary">
          <PlusIcon className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm font-bold text-ink">
            {fileName ? `Loaded: ${fileName}` : 'Drop your CSV file here or browse from disk'}
          </p>
          <p className="text-xs text-ink-muted mt-0.5">
            Required columns: <code className="font-mono">name, sku, barcode, category, price, stock, reorder_threshold</code>. Optional: <code>unit</code> (defaults to Each). Use active category and unit names from <Link to="/catalogue/options" className="text-primary underline">Categories &amp; Units</Link>.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Choose CSV File</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSampleInBrowser}
            className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            Load Sample CSV Preview
          </button>
        </div>
      </div>

      {/* Validation Results Table */}
      {validatedRows.length > 0 && (
        <div className="rounded-xl border border-divider/90 bg-surface shadow-2xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/70 bg-selected/45 px-4 py-3">
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircleIcon className="h-4 w-4" />
                {validRows.length} valid
              </span>
              {invalidRows.length > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-700">
                  <AlertTriangleIcon className="h-4 w-4" />
                  {invalidRows.length} with errors (skipped)
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={validRows.length === 0}
              onClick={handleImport}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-45 transition cursor-pointer"
            >
              <CheckCircleIcon className="h-3.5 w-3.5" />
              <span>{mode === 'update' ? 'Apply Updates to' : 'Import'} {validRows.length} Valid Product{validRows.length === 1 ? '' : 's'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Row</th>
                  <th className="py-2.5 px-3">Product / SKU</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Price</th>
                  <th className="py-2.5 px-3 text-right">Stock</th>
                  <th className="py-2.5 px-3">Changes</th><th className="py-2.5 px-4">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/50">
                {validatedRows.map((row) => {
                  const ok = row.errors.length === 0
                  return (
                    <tr key={row.rowNumber} className={ok ? 'bg-surface' : 'bg-rose-50/45'}>
                      <td className="py-2.5 px-4 font-mono text-xs text-ink-muted">#{row.rowNumber}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-ink">{row.name || '—'}</div>
                        <div className="font-mono text-[11px] text-ink-muted">
                          {row.sku || '—'} · {row.barcode}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-ink">{row.category} / {row.unit}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {currency} {formatMoney(row.price)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{mode === 'update' ? 'Unchanged' : row.stock}</td>
                      <td className="py-2.5 px-3 text-xs">{mode === 'create' ? 'New product' : row.changes.length ? row.changes.map((change) => <div key={change}>{change}</div>) : 'No changes'}</td>
                      <td className="py-2.5 px-4">
                        {ok ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircleIcon className="h-3 w-3" /> Ready
                          </span>
                        ) : (
                          <div className="space-y-0.5 text-[11px] font-medium text-rose-700">
                            {row.errors.map((err) => (
                              <div key={err}>• {err}</div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default CatalogueImportPage
