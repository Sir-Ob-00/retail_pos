import type { CatalogueItem, CategoryType } from '../../../app/context/workspaceDataDef'
import { DEFAULT_CATEGORIES, DEFAULT_UNITS } from './options'

export interface ParsedCsvRow {
  productId?: string
  changes: string[]
  rowNumber: number
  name: string
  sku: string
  barcode: string
  category: CategoryType
  unit: string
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
export function validateCatalogueCsv(raw: string[][], catalogue: (Pick<CatalogueItem, 'sku' | 'barcode'> & Partial<CatalogueItem>)[], options: { categories: string[]; units: string[] } = { categories: DEFAULT_CATEGORIES, units: DEFAULT_UNITS }, mode: 'create' | 'update' = 'create') {
  if (!raw.length) return { rows: [] as ParsedCsvRow[], errors: [] as string[] }
  const headers = raw[0].map((h) => h.trim().toLowerCase())
  const indexes = Object.fromEntries(Object.entries(columns).map(([key, aliases]) => [key, headers.findIndex((h) => aliases.includes(h))]))
  const unitColumns = headers.map((h, i) => ['unit', 'uom', 'selling_unit'].includes(h) ? i : -1).filter((i) => i >= 0)
  const errors = Object.entries(columns).flatMap(([key, aliases]) => {
    const matches = headers.filter((h) => aliases.includes(h)).length
    return matches === 0 ? [`Missing required column: ${key}`] : matches > 1 ? [`Duplicate column: ${key}`] : []
  })
  if (raw.length < 2) errors.push('Add at least one product row.')
  if (unitColumns.length > 1) errors.push('Duplicate column: unit')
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
    const category = options.categories.find((c) => c.toLowerCase() === rawCategory.toLowerCase())
    const matched = catalogue.find((p) => p.sku.toLowerCase() === sku.toLowerCase())
    const rawUnit = unitColumns.length ? (row[unitColumns[0]] || '').trim() : mode === 'update' ? matched?.unit || 'Each' : 'Each'
    const unit = options.units.find((u) => u.toLowerCase() === rawUnit.toLowerCase())
    const price = Number(cell('price')), stock = Number(cell('stock')), reorderThreshold = Number(cell('reorder_threshold'))
    let barcode = cell('barcode')
    if (row.length !== headers.length) rowErrors.push(`Expected ${headers.length} cells; found ${row.length}`)
    if (!name) rowErrors.push('Missing product name')
    if (!sku) rowErrors.push('Missing SKU')
    if (mode === 'update' && !matched) rowErrors.push(`SKU ${sku} was not found`)
    if (mode === 'create' && existingSkus.has(sku.toLowerCase())) rowErrors.push(`SKU ${sku} already exists`)
    if (seenSkus.has(sku.toLowerCase())) rowErrors.push(`Duplicate SKU ${sku} in file`)
    if (mode === 'update' && !barcode) barcode = matched?.barcode || ''
    if (barcode && catalogue.some((p) => p.barcode.toLowerCase() === barcode.toLowerCase() && (mode === 'create' || p !== matched))) rowErrors.push(`Barcode ${barcode} already exists`)
    if (barcode && seenBarcodes.has(barcode.toLowerCase())) rowErrors.push(`Duplicate barcode ${barcode} in file`)
    if (!category) rowErrors.push('Unknown or archived category. Add it in Categories & Units first.')
    if (!unit) rowErrors.push('Unknown, blank or archived selling unit. Add it in Categories & Units first.')
    if (!cell('price') || !Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(Math.round(price * 100)) || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) rowErrors.push('Price must be positive with at most two decimal places')
    if (mode === 'update' ? Boolean(cell('stock')) : !cell('stock') || !Number.isSafeInteger(stock) || stock < 0) rowErrors.push(mode === 'update' ? 'Leave stock blank in update mode; use receiving or stock counts to change quantities' : 'Stock must be a whole number >= 0')
    if (!cell('reorder_threshold') || !Number.isSafeInteger(reorderThreshold) || reorderThreshold < 0) rowErrors.push('Reorder threshold must be a whole number >= 0')
    if (!barcode) {
      do { barcode = `5900000${String(generated++).padStart(6, '0')}` } while (reservedBarcodes.has(barcode.toLowerCase()))
      reservedBarcodes.add(barcode.toLowerCase())
    }
    if (sku) seenSkus.add(sku.toLowerCase())
    seenBarcodes.add(barcode.toLowerCase())
    const changes = mode === 'update' && matched ? Object.entries({ name, barcode, category: category || rawCategory, unit: unit || rawUnit, price, reorderThreshold }).filter(([key, value]) => (key === 'unit' ? matched.unit || 'Each' : matched[key as keyof CatalogueItem]) !== value).map(([key, value]) => `${key}: ${String(key === 'unit' ? matched.unit || 'Each' : matched[key as keyof CatalogueItem])} -> ${value}`) : []
    return { productId: matched?.id, changes, rowNumber: index + 2, name, sku, barcode, category: category || rawCategory, unit: unit || rawUnit, price: Number.isFinite(price) ? price : 0, stock: Number.isFinite(stock) ? stock : 0, reorderThreshold: Number.isFinite(reorderThreshold) ? reorderThreshold : 0, errors: rowErrors }
  })
  return { rows, errors }
}
