import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('CSV parsing, printing and downloads', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previousWindow = globalThis.window, previousDocument = globalThis.document
  const previousCreateUrl = URL.createObjectURL, previousRevokeUrl = URL.revokeObjectURL
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const io = await load('shared/lib/exportUtils.ts')
    await t.test('CSV parsing supports BOM, CRLF, quoted commas, escaped quotes and multiline fields', () => {
      assert.deepEqual(io.parseCsvText('\ufeffname,sku\r\n"Item, with ""quotes""\nand newline",ABC\r\n'), [['name', 'sku'], ['Item, with "quotes"\nand newline', 'ABC']])
      for (const text of ['name\n"unfinished', 'name\nvalue"bad', 'name\n"closed"extra']) assert.throws(() => io.parseCsvText(text), /Malformed CSV/)
    })
    let written = '', prints = 0, mainPrints = 0, removed = false, afterprint
    const target = { document: { open() {}, write: (html) => { written = html }, close() {} }, focus() {}, print: () => { prints++ }, addEventListener: (name, fn) => { if (name === 'afterprint') afterprint = fn } }
    globalThis.window = { open: () => target, print: () => { mainPrints++ }, setTimeout: (fn) => fn() }
    await t.test('blocked pop-ups print the prepared document in a frame, never the application page', () => {
      globalThis.window.open = () => null
      globalThis.document = { createElement: (tag) => { assert.equal(tag, 'iframe'); return { style: {}, contentWindow: target, remove: () => { removed = true } } }, body: { appendChild() {} } }
      io.printHtmlDocument('Invoice', '<!doctype html><html><body>Prepared invoice</body></html>')
      assert.equal(written, '<!doctype html><html><body>Prepared invoice</body></html>')
      assert.equal(prints, 1)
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
