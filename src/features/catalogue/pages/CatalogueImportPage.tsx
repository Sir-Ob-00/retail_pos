import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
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

interface ParsedCsvRow {
  rowNumber: number
  name: string
  sku: string
  barcode: string
  category: CategoryType
  price: number
  stock: number
  reorderThreshold: number
  errors: string[]
}

const VALID_CATEGORIES: CategoryType[] = ['Laptops', 'Desktops', 'Monitors', 'Accessories']

function pickImageForCategory(category: CategoryType): string {
  if (category === 'Laptops') return PRODUCT_IMAGES.thinkpad
  if (category === 'Desktops') return PRODUCT_IMAGES.miniPc
  if (category === 'Monitors') return PRODUCT_IMAGES.monitorUltrawide
  return PRODUCT_IMAGES.nvmeSsd
}

export function CatalogueImportPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { catalogue, importProductsBatch } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [fileName, setFileName] = useState<string | null>(null)
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [parseError, setParseError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const validatedRows: ParsedCsvRow[] = useMemo(() => {
    if (rawRows.length < 2) return []
    const headers = rawRows[0].map((h) => h.trim().toLowerCase())
    const idx = (names: string[]) => headers.findIndex((h) => names.includes(h))

    const nameIdx = idx(['name', 'product', 'product_name', 'title'])
    const skuIdx = idx(['sku', 'code'])
    const barcodeIdx = idx(['barcode', 'ean', 'upc'])
    const catIdx = idx(['category', 'type'])
    const priceIdx = idx(['price', 'selling_price', 'unit_price'])
    const stockIdx = idx(['stock', 'qty', 'quantity', 'initial_stock'])
    const reorderIdx = idx(['reorder', 'reorder_threshold', 'min_stock'])

    const existingSkus = new Set(catalogue.map((c) => c.sku.toLowerCase()))
    const existingBarcodes = new Set(catalogue.map((c) => c.barcode.toLowerCase()))
    const seenSkus = new Set<string>()
    const seenBarcodes = new Set<string>()

    return rawRows.slice(1).map((cols, i) => {
      const errors: string[] = []
      const name = (nameIdx >= 0 ? cols[nameIdx] : cols[0] || '').trim()
      const sku = (skuIdx >= 0 ? cols[skuIdx] : cols[1] || '').trim().toUpperCase()
      const barcode = (barcodeIdx >= 0 ? cols[barcodeIdx] : cols[2] || '').trim()
      const rawCat = (catIdx >= 0 ? cols[catIdx] : cols[3] || 'Accessories').trim()
      const matchedCat =
        VALID_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Accessories'
      const price = Number(priceIdx >= 0 ? cols[priceIdx] : cols[4] || '')
      const stock = Number(stockIdx >= 0 ? cols[stockIdx] : cols[5] || '0')
      const reorderThreshold = Number(reorderIdx >= 0 ? cols[reorderIdx] : cols[6] || '5')

      if (!name) errors.push('Missing product name')
      if (!sku) errors.push('Missing SKU')
      if (sku && existingSkus.has(sku.toLowerCase())) errors.push(`SKU ${sku} already exists`)
      if (sku && seenSkus.has(sku.toLowerCase())) errors.push(`Duplicate SKU ${sku} in file`)
      if (barcode && existingBarcodes.has(barcode.toLowerCase())) {
        errors.push(`Barcode ${barcode} already exists`)
      }
      if (barcode && seenBarcodes.has(barcode.toLowerCase())) {
        errors.push(`Duplicate barcode ${barcode} in file`)
      }
      if (!VALID_CATEGORIES.some((c) => c.toLowerCase() === rawCat.toLowerCase())) {
        errors.push(`Invalid category "${rawCat}" (use Laptops, Desktops, Monitors, or Accessories)`)
      }
      if (!Number.isFinite(price) || price <= 0) errors.push('Price must be > 0')
      if (!Number.isInteger(stock) || stock < 0) errors.push('Stock must be an integer >= 0')

      if (sku) seenSkus.add(sku.toLowerCase())
      if (barcode) seenBarcodes.add(barcode.toLowerCase())

      return {
        rowNumber: i + 2,
        name,
        sku,
        barcode: barcode || `5900000${String(i + 1).padStart(6, '0')}`,
        category: matchedCat,
        price: Number.isFinite(price) ? price : 0,
        stock: Number.isFinite(stock) ? stock : 0,
        reorderThreshold: Number.isFinite(reorderThreshold) && reorderThreshold >= 0 ? reorderThreshold : 5,
        errors,
      }
    })
  }, [rawRows, catalogue])

  const validRows = validatedRows.filter((r) => r.errors.length === 0)
  const invalidRows = validatedRows.filter((r) => r.errors.length > 0)

  const processFile = (file: File) => {
    setParseError(null)
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setParseError('Please select a valid .csv file.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const parsed = parseCsvText(text)
      if (parsed.length < 2) {
        setParseError('CSV file must include a header row and at least one product row.')
        setRawRows([])
        return
      }
      setFileName(file.name)
      setRawRows(parsed)
    }
    reader.onerror = () => {
      setParseError('Could not read the selected file.')
    }
    reader.readAsText(file)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  const handleDownloadTemplate = () => {
    downloadCsvFile('catalogue_import_template.csv', [
      ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold'],
      ['Anker 737 PowerCore 24K Power Bank', 'ACC-ANK-737', '5901234567901', 'Accessories', 1850, 15, 5],
      ['ASUS ROG Strix 27" 1440p Monitor', 'MON-ROG-27Q', '5901234567902', 'Monitors', 5900, 7, 3],
      ['Lenovo ThinkCentre M70q Tiny PC', 'DSK-LNV-M70Q', '5901234567903', 'Desktops', 8400, 4, 2],
    ])
  }

  const handleLoadSampleInBrowser = () => {
    setFileName('sample_hardware_catalogue.csv')
    setParseError(null)
    setRawRows([
      ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold'],
      ['Anker 737 PowerCore 24K Power Bank', 'ACC-ANK-737', '5901234567901', 'Accessories', '1850', '15', '5'],
      ['ASUS ROG Strix 27" 1440p Monitor', 'MON-ROG-27Q', '5901234567902', 'Monitors', '5900', '7', '3'],
      ['Lenovo ThinkCentre M70q Tiny PC', 'DSK-LNV-M70Q', '5901234567903', 'Desktops', '8400', '4', '2'],
    ])
  }

  const handleImport = () => {
    if (validRows.length === 0) return
    const created = importProductsBatch(
      validRows.map((row) => ({
        name: row.name,
        sku: row.sku,
        barcode: row.barcode,
        category: row.category,
        price: row.price,
        stock: row.stock,
        reorderThreshold: row.reorderThreshold,
        trackStock: true,
        image: pickImageForCategory(row.category),
      })),
    )
    navigate('/catalogue', {
      state: {
        notice: `Imported ${created.length} product${created.length > 1 ? 's' : ''} from ${fileName || 'CSV'}. They are now live in Catalogue, Inventory, and POS.`,
      },
    })
  }

  return (
    <div className="space-y-4 pb-8 max-w-4xl">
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
            Required columns: <code className="font-mono">name, sku, barcode, category, price, stock, reorder_threshold</code>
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
              <span>Import {validRows.length} Valid Product{validRows.length === 1 ? '' : 's'}</span>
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
                  <th className="py-2.5 px-4">Validation</th>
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
                      <td className="py-2.5 px-3 text-xs text-ink">{row.category}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {currency} {formatMoney(row.price)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.stock}</td>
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
