import type { CatalogueItem, CategoryType } from '../../../app/context/workspaceDataDef'

export interface ParsedCsvRow {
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
const columns = {
  name: ['name', 'product', 'product_name', 'title'], sku: ['sku', 'code'],
  barcode: ['barcode', 'ean', 'upc'], category: ['category', 'type'],
  price: ['price', 'selling_price', 'unit_price'], stock: ['stock', 'qty', 'quantity', 'initial_stock'],
  reorder_threshold: ['reorder', 'reorder_threshold', 'min_stock'],
}
const categories: CategoryType[] = ['Laptops', 'Desktops', 'Monitors', 'Accessories']

export function validateCatalogueCsv(raw: string[][], catalogue: Pick<CatalogueItem, 'sku' | 'barcode'>[]) {
  if (!raw.length) return { rows: [] as ParsedCsvRow[], errors: [] as string[] }
  const headers = raw[0].map((h) => h.trim().toLowerCase())
  const indexes = Object.fromEntries(Object.entries(columns).map(([key, aliases]) => [key, headers.findIndex((h) => aliases.includes(h))]))
  const errors = Object.entries(columns).flatMap(([key, aliases]) => {
    const matches = headers.filter((h) => aliases.includes(h)).length
    return matches === 0 ? [`Missing required column: ${key}`] : matches > 1 ? [`Duplicate column: ${key}`] : []
  })
  if (raw.length < 2) errors.push('Add at least one product row.')
  if (errors.length) return { rows: [] as ParsedCsvRow[], errors }
  const existingSkus = new Set(catalogue.map((p) => p.sku.toLowerCase()))
  const existingBarcodes = new Set(catalogue.map((p) => p.barcode.toLowerCase()).filter(Boolean))
  const reservedBarcodes = new Set([...existingBarcodes, ...raw.slice(1).map((row) => (row[indexes.barcode] || '').trim().toLowerCase()).filter(Boolean)])
  const seenSkus = new Set<string>()
  const seenBarcodes = new Set<string>()
  let generated = 1
  const rows: ParsedCsvRow[] = raw.slice(1).map((row, index) => {
    const cell = (key: keyof typeof columns) => (row[indexes[key]] || '').trim()
    const rowErrors: string[] = []
    const name = cell('name'), sku = cell('sku').toUpperCase(), rawCategory = cell('category')
    const category = categories.find((c) => c.toLowerCase() === rawCategory.toLowerCase())
    const price = Number(cell('price')), stock = Number(cell('stock')), reorderThreshold = Number(cell('reorder_threshold'))
    let barcode = cell('barcode')
    if (row.length !== headers.length) rowErrors.push(`Expected ${headers.length} cells; found ${row.length}`)
    if (!name) rowErrors.push('Missing product name')
    if (!sku) rowErrors.push('Missing SKU')
    if (existingSkus.has(sku.toLowerCase())) rowErrors.push(`SKU ${sku} already exists`)
    if (seenSkus.has(sku.toLowerCase())) rowErrors.push(`Duplicate SKU ${sku} in file`)
    if (barcode && existingBarcodes.has(barcode.toLowerCase())) rowErrors.push(`Barcode ${barcode} already exists`)
    if (barcode && seenBarcodes.has(barcode.toLowerCase())) rowErrors.push(`Duplicate barcode ${barcode} in file`)
    if (!category) rowErrors.push('Category must be Laptops, Desktops, Monitors, or Accessories')
    if (!cell('price') || !Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(Math.round(price * 100)) || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) rowErrors.push('Price must be positive with at most two decimal places')
    if (!cell('stock') || !Number.isSafeInteger(stock) || stock < 0) rowErrors.push('Stock must be a whole number >= 0')
    if (!cell('reorder_threshold') || !Number.isSafeInteger(reorderThreshold) || reorderThreshold < 0) rowErrors.push('Reorder threshold must be a whole number >= 0')
    if (!barcode) {
      do { barcode = `5900000${String(generated++).padStart(6, '0')}` } while (reservedBarcodes.has(barcode.toLowerCase()))
      reservedBarcodes.add(barcode.toLowerCase())
    }
    if (sku) seenSkus.add(sku.toLowerCase())
    seenBarcodes.add(barcode.toLowerCase())
    return { rowNumber: index + 2, name, sku, barcode, category: category || 'Accessories', price: Number.isFinite(price) ? price : 0, stock: Number.isFinite(stock) ? stock : 0, reorderThreshold: Number.isFinite(reorderThreshold) ? reorderThreshold : 0, errors: rowErrors }
  })
  return { rows, errors }
}
