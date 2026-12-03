import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('CSV validation, downloads and consistent receipt printing', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previousWindow = globalThis.window, previousDocument = globalThis.document
  const previousCreateUrl = URL.createObjectURL, previousRevokeUrl = URL.revokeObjectURL
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const io = await load('shared/lib/exportUtils.ts')
    const { validateCatalogueCsv } = await load('features/catalogue/lib/csvImport.ts')
    const headers = ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold']
    const row = ['Quoted product', 'SKU-NEW', '', 'Accessories', '12.50', '2', '5']
    await t.test('CSV parsing supports BOM, CRLF, quoted commas, escaped quotes and multiline fields', () => {
      assert.deepEqual(io.parseCsvText('\ufeffname,sku\r\n"Item, with ""quotes""\nand newline",ABC\r\n'), [['name', 'sku'], ['Item, with "quotes"\nand newline', 'ABC']])
      for (const text of ['name\n"unfinished', 'name\nvalue"bad', 'name\n"closed"extra']) assert.throws(() => io.parseCsvText(text), /Malformed CSV/)
    })
    await t.test('missing and duplicate headers fail clearly; short rows and invalid numeric values never crash', () => {
      assert.ok(validateCatalogueCsv([['name'], ['Item']], []).errors.some((e) => e.includes('sku')))
      assert.ok(validateCatalogueCsv([[...headers, 'selling_price'], [...row, '10']], []).errors.some((e) => e.includes('Duplicate column: price')))
      const short = validateCatalogueCsv([headers, ['Item']], [])
      assert.ok(short.rows[0].errors.some((e) => e.includes('cells')))
      for (const value of ['', '-1', '1.5', 'invalid', 'Infinity']) {
        const invalid = [...row]; invalid[6] = value
        assert.ok(validateCatalogueCsv([headers, invalid], []).rows[0].errors.some((e) => e.includes('Reorder')))
      }
      const invalid = [...row]; invalid[4] = '1.234'; invalid[5] = '-1'
      assert.equal(validateCatalogueCsv([headers, invalid], []).rows[0].errors.length, 2)
    })
    await t.test('generated barcodes avoid catalogue and later-file values; duplicates remain validation errors', () => {
      const catalog = [{ sku: 'EXISTING', barcode: '5900000000001' }]
      const later = [...row]; later[1] = 'SKU-SECOND'; later[2] = '5900000000002'
      const result = validateCatalogueCsv([headers, row, later], catalog)
      assert.equal(result.rows[0].barcode, '5900000000003')
      assert.ok(result.rows.every((r) => !r.errors.length))
      assert.ok(validateCatalogueCsv([headers, later, later], []).rows[1].errors.some((e) => e.includes('Duplicate barcode')))
      assert.ok(validateCatalogueCsv([headers, later], [{ sku: 'SKU-SECOND', barcode: later[2] }]).rows[0].errors.length >= 2)
    })

    const { buildReceiptHtml } = await load('features/sales/lib/receiptHtml.ts')
    const { printSaleReceipt } = await load('features/sales/lib/printReceipt.ts')
    const { DEFAULT_SYSTEM_SETTINGS } = await load('features/settings/context/settingsUtils.ts')
    const { INITIAL_SALES_DATA } = await load('features/sales/data/mockSales.ts')
    const sale = { ...INITIAL_SALES_DATA[0], reprintCount: 2 }
    const settings = { ...DEFAULT_SYSTEM_SETTINGS, receipt: { ...DEFAULT_SYSTEM_SETTINGS.receipt, headerTradingName: 'Custom <Store>', headerTagline: 'Our tagline', footerMessage: 'Our return policy', showCashierName: false } }
    let written = '', prints = 0, mainPrints = 0, removed = false, afterprint
    const target = { document: { open() {}, write: (html) => { written = html }, close() {} }, focus() {}, print: () => { prints++ }, addEventListener: (name, fn) => { if (name === 'afterprint') afterprint = fn } }
    globalThis.window = { open: () => target, print: () => { mainPrints++ }, setTimeout: (fn) => fn() }
    await t.test('receipt print uses current copy, configured branding and exactly the same markup as preview', async () => {
      const markup = buildReceiptHtml(sale, 'GHS', settings)
      printSaleReceipt(sale, 'GHS', settings)
      assert.ok(written.includes(markup))
      for (const text of ['REPRINT COPY #2', 'Custom &lt;Store&gt;', 'Our tagline', 'Our return policy']) assert.ok(written.includes(text), text)
      assert.ok(!written.includes('Cashier:'))
      assert.equal(prints, 1)
      const [{ ThermalReceiptView }, { SettingsContext }] = await Promise.all([load('features/sales/components/ThermalReceiptView.tsx'), load('features/settings/context/settingsContextDef.ts')])
      const preview = renderToStaticMarkup(h(SettingsContext.Provider, { value: { settings } }, h(ThermalReceiptView, { sale, currency: 'GHS' })))
      assert.ok(preview.includes(markup))
    })
    await t.test('blocked pop-ups print the prepared document in a frame, never the application page', () => {
      globalThis.window.open = () => null
      globalThis.document = { createElement: (tag) => { assert.equal(tag, 'iframe'); return { style: {}, contentWindow: target, remove: () => { removed = true } } }, body: { appendChild() {} } }
      io.printHtmlDocument('Invoice', '<!doctype html><html><body>Prepared invoice</body></html>')
      assert.equal(written, '<!doctype html><html><body>Prepared invoice</body></html>')
      assert.equal(prints, 2)
      assert.equal(mainPrints, 0)
      afterprint()
      assert.equal(removed, true)
    })
    await t.test('CSV and HTML downloads create actual files and trigger the download action', async () => {
      let blob, filename, clicks = 0
      URL.createObjectURL = (value) => { blob = value; return 'blob:test' }
      URL.revokeObjectURL = () => {}
      globalThis.document = { createElement: () => ({ set download(value) { filename = value }, click: () => { clicks++ } }), body: { appendChild() {}, removeChild() {} } }
      io.downloadCsvFile('dashboard.csv', [['Shop', 'Sales'], ['Shop, A', 12.5]])
      assert.equal(filename, 'dashboard.csv')
      assert.ok((await blob.text()).includes('"Shop, A",12.5'))
      io.downloadHtmlFile('invoice.html', '<html><body>Invoice</body></html>')
      assert.equal(filename, 'invoice.html')
      assert.equal(await blob.text(), '<html><body>Invoice</body></html>')
      assert.equal(clicks, 2)
    })
  } finally {
    URL.createObjectURL = previousCreateUrl; URL.revokeObjectURL = previousRevokeUrl
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument
    await server.close()
  }
})
