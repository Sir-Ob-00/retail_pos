import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router'
import { createServer } from 'vite'

test('general retail categories and fixed selling units', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [options, operations, engine, storage, { createDemoState }, { validateCatalogueCsv }, { reportData }, { buildReceiptHtml }, { DEFAULT_SYSTEM_SETTINGS }, { canVisit }] = await Promise.all([
      load('features/catalogue/lib/options.ts'), load('features/demo/lib/operations.ts'), load('features/demo/sync/engine.ts'), load('features/demo/sync/persistence.ts'),
      load('features/demo/data/createDemoState.ts'), load('features/catalogue/lib/csvImport.ts'), load('features/demo/lib/reporting.ts'), load('features/sales/lib/receiptHtml.ts'),
      load('features/settings/context/settingsUtils.ts'), load('features/auth/lib/permissions.ts'),
    ])
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const owner = { id: 'owner', name: 'Owner', role: 'business_owner', businessId: 'general-retail', branchIds: ['a', 'b'] }
    const at = '2026-12-03T12:00:00Z'
    const fresh = () => {
      let state = createDemoState(owner.businessId, branches, new Date(at))
      state = options.saveOption(state, 'categories', { id: 'groceries', name: 'Groceries' }, owner)
      state = options.saveOption(state, 'units', { id: 'jar', name: 'Jar' }, owner)
      state = operations.saveProduct(state, { ...state.products[0], id: 'retail-product', name: 'Peanut Butter', sku: 'GROC-PB', barcode: 'GROC-BC', category: 'Groceries', unit: 'Jar', price: 12.5 }, owner)
      state = { ...state, balances: state.balances.map((b) => b.productId === 'retail-product' ? { ...b, onHand: 10, initialized: true } : b) }
      return engine.openCheckoutShift(state, { id: 'shift', businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', tillCode: 'A-TILL-01', cashierId: owner.id, cashierName: owner.name, currency: 'GHS', openedAt: at, openingFloat: 10, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }, owner, at, { taxRatePercent: 0, taxIncludedInPrice: true })
    }
    const sale = (quantity = 2, unit = 'Jar') => ({ id: 'placeholder', saleUuid: crypto.randomUUID(), businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillName: 'Counter', tillCode: 'A-TILL-01', shiftId: 'shift', cashierName: owner.name, cashierAvatar: '', date: '2026-12-03', dateLabel: 'Today', dateGroup: 'today', time: '12:00 PM', tender: 'Cash', amountTendered: quantity * 12.5, changeGiven: 0, subtotal: quantity * 12.5, discountAmount: 0, taxAmount: 0, totalAmount: quantity * 12.5, taxIncludedInPrice: true, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'line', productId: 'retail-product', name: 'Peanut Butter', sku: 'GROC-PB', image: '', category: 'Groceries', unit, quantity, refundedQty: 0, unitPrice: 12.5, taxRatePercent: 0 }], refunds: [] })

    await t.test('owners configure names with uniqueness and role checks', () => {
      const state = fresh()
      assert.ok(options.catalogueOptions(state).categories.some((o) => o.name === 'Groceries'))
      assert.ok(options.catalogueOptions(state).units.some((o) => o.name === 'Jar'))
      for (const name of [' groceries ', '', 'All']) assert.throws(() => options.saveOption(state, 'categories', { id: 'new', name }, owner))
      assert.throws(() => options.saveOption(state, 'units', { id: 'new', name: 'Bag' }, { ...owner, role: 'stockkeeper' }), /Access denied/)
      assert.equal(canVisit('business_owner', '/catalogue/options'), true)
      assert.equal(canVisit('branch_manager', '/catalogue/options'), false)
      assert.throws(() => operations.saveProduct(state, { ...state.products[0], unit: 'Unknown' }, owner), /active selling unit/)
      assert.throws(() => operations.saveProduct(state, { ...state.products[0], category: 'Unknown' }, owner), /active category/)
    })
    await t.test('in-use entries cannot be archived and archived entries can be restored', () => {
      let state = fresh()
      assert.throws(() => options.toggleOption(state, 'categories', 'groceries', owner), /Active products/)
      assert.throws(() => options.toggleOption(state, 'units', 'jar', owner), /Active products/)
      const product = state.products.find((p) => p.id === 'retail-product')
      state = operations.saveProduct(state, { ...product, status: 'Retired' }, owner)
      state = options.toggleOption(state, 'categories', 'groceries', owner)
      state = options.toggleOption(state, 'units', 'jar', owner)
      assert.throws(() => operations.saveProduct(state, { ...product, status: 'Active' }, owner), /active category/)
      state = options.toggleOption(state, 'categories', 'groceries', owner)
      state = options.toggleOption(state, 'units', 'jar', owner)
      state = operations.saveProduct(state, { ...product, status: 'Active' }, owner)
      assert.equal(state.products.find((p) => p.id === product.id).status, 'Active')
    })
    await t.test('CSV accepts configured category/unit names and keeps legacy files compatible', () => {
      const headers = ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold', 'unit']
      const lists = { categories: ['Groceries'], units: ['Each', 'Jar'] }
      const row = ['Peanut Butter', 'GROC-PB', '', 'groceries', '12.50', '5', '2', 'jar']
      let result = validateCatalogueCsv([headers, row], [], lists)
      assert.equal(result.rows[0].unit, 'Jar')
      assert.equal(result.rows[0].category, 'Groceries')
      assert.deepEqual(result.rows[0].errors, [])
      assert.equal(validateCatalogueCsv([headers.slice(0, -1), row.slice(0, -1)], [], lists).rows[0].unit, 'Each')
      result = validateCatalogueCsv([headers, row], [], { categories: [], units: ['Each'] })
      assert.equal(result.rows[0].errors.length, 2)
    })
    await t.test('whole selling units reach receipts and reports; rename preserves past records and quantities', () => {
      let state = fresh()
      assert.throws(() => engine.recordCheckout(state, sale(1.5), owner, at), /whole sale quantities/)
      assert.throws(() => engine.recordCheckout(state, sale(2, 'Each'), owner, at), /catalogue changed/)
      state = engine.recordCheckout(state, sale(), owner, at)
      const receipt = JSON.stringify(state.sales[0])
      const balances = JSON.stringify(state.balances)
      state = options.saveOption(state, 'categories', { id: 'groceries', name: 'Food' }, owner)
      state = options.saveOption(state, 'units', { id: 'jar', name: 'Container' }, owner)
      assert.equal(state.products.find((p) => p.id === 'retail-product').category, 'Food')
      assert.equal(state.products.find((p) => p.id === 'retail-product').unit, 'Container')
      assert.equal(JSON.stringify(state.sales[0]), receipt)
      assert.equal(JSON.stringify(state.balances), balances)
      assert.ok(buildReceiptHtml(state.sales[0], 'GHS', DEFAULT_SYSTEM_SETTINGS).includes('2 Jar'))
      assert.equal(reportData(state, { start: '2026-12-03', end: '2026-12-03' }).categories[0].category, 'Groceries')
    })
    await t.test('SKU update previews validate matches and retain omitted metadata', () => {
      const existing = [{ id: 'one', name: 'Old Soap', sku: 'SOAP', barcode: 'BC1', category: 'General', unit: 'Box', price: 20, reorderThreshold: 1 }, { id: 'two', sku: 'OTHER', barcode: 'BC2' }]
      const header = ['name', 'sku', 'barcode', 'category', 'price', 'stock', 'reorder_threshold']
      const row = ['New Soap', 'soap', '', 'General', '25', '', '2']
      const check = (rows) => validateCatalogueCsv([header, ...rows], existing, undefined, 'update')
      const preview = check([row]).rows[0]
      assert.deepEqual(preview.errors, [])
      assert.equal(preview.productId, 'one')
      assert.equal(preview.barcode, 'BC1')
      assert.equal(preview.unit, 'Box')
      assert.ok(preview.changes.some((c) => c.includes('20 -> 25')))
      assert.ok(check([row, row]).rows[1].errors.some((e) => e.includes('Duplicate SKU')))
      assert.ok(check([[...row.slice(0, 1), 'UNKNOWN', ...row.slice(2)]]).rows[0].errors.some((e) => e.includes('not found')))
      const conflicting = [...row]; conflicting[2] = 'BC2'
      assert.ok(check([conflicting]).rows[0].errors.some((e) => e.includes('already exists')))
      const stock = [...row]; stock[5] = '0'
      assert.ok(check([stock]).rows[0].errors.some((e) => e.includes('Leave stock blank')))
      assert.ok(validateCatalogueCsv([header, row], existing).rows[0].errors.some((e) => e.includes('already exists')))
    })
    await t.test('older browser data gains lists without rewriting sales or queued payloads', () => {
      const old = fresh()
      delete old.categories; delete old.units
      const original = JSON.stringify({ sales: old.sales, outbox: old.outbox })
      const restored = storage.loadDemo({ getItem: () => JSON.stringify({ version: 1, businesses: { [owner.businessId]: old } }) })[owner.businessId]
      assert.ok(restored.categories.some((o) => o.name === 'Groceries'))
      assert.ok(restored.units.some((o) => o.name === 'Jar'))
      assert.equal(JSON.stringify({ sales: restored.sales, outbox: restored.outbox }), original)
    })
    await t.test('offline receipts retain cached selling units and changed units require sync review', () => {
      let state = engine.changeConnection(fresh(), 'A-TILL-01', 'offline', owner, at)
      state = options.saveOption(state, 'units', { id: 'jar', name: 'Container' }, owner)
      assert.throws(() => engine.recordCheckout(state, sale(2, 'Container'), owner, at), /catalogue changed/)
      state = engine.recordCheckout(state, sale(), owner, at)
      state = engine.changeConnection(state, 'A-TILL-01', 'online', owner, '2026-12-03T12:00:10Z')
      state = engine.requestSync(state, 'A-TILL-01', owner, '2026-12-03T12:00:10Z')
      state = engine.advanceSync(state, 'A-TILL-01', '2026-12-03T12:00:11Z')
      state = engine.advanceSync(state, 'A-TILL-01', '2026-12-03T12:00:12Z')
      assert.equal(state.sales[0].syncState, 'review')
      assert.equal(state.sales[0].lines[0].unit, 'Jar')
    })
    await t.test('management, product form, catalogue, POS and provider imports share the configured lists', async () => {
      const [{ AuthContext }, { DemoContext }, { WorkspaceDataProvider }, { useWorkspaceData }, { SettingsContext }, { SalesProvider }, { default: OptionsPage }, { ProductFormPage }, { CataloguePage }, { PosPage }] = await Promise.all([
        load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'), load('app/context/WorkspaceDataProvider.tsx'), load('app/context/useWorkspaceData.ts'),
        load('features/settings/context/settingsContextDef.ts'), load('features/sales/context/SalesProvider.tsx'), load('features/catalogue/pages/CatalogueOptionsPage.tsx'),
        load('features/catalogue/pages/ProductFormPage.tsx'), load('features/catalogue/pages/CataloguePage.tsx'), load('features/sales/pages/PosPage.tsx'),
      ])
      let state = fresh(), api
      const session = { user: { id: owner.id, fullName: owner.name }, activeBusiness: { businessId: owner.businessId, role: owner.role, currency: 'GHS', timezone: 'Africa/Accra', branches }, activeBranch: branches[0] }
      const render = (page, path = '/catalogue') => {
        function Consumer() { api = useWorkspaceData(); return page }
        return renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(AuthContext.Provider, { value: { session, user: session.user } },
          h(DemoContext.Provider, { value: { state, mutate: (update) => { state = update(state, owner) } } }, h(SettingsContext.Provider, { value: { settings: DEFAULT_SYSTEM_SETTINGS } },
            h(WorkspaceDataProvider, {}, h(SalesProvider, {}, h(Routes, {}, h(Route, { path: '*', element: h(Consumer) })))))))))
      }
      assert.ok(render(h(OptionsPage)).includes('Groceries'))
      const form = render(h(Routes, {}, h(Route, { path: '/catalogue/:id/edit', element: h(ProductFormPage) })), '/catalogue/retail-product/edit')
      assert.ok(form.includes('value="Groceries"'))
      assert.ok(form.includes('Selling Unit'))
      assert.ok(render(h(CataloguePage)).includes('Groceries / Jar'))
      const pos = render(h(PosPage), '/pos')
      assert.ok(pos.includes('Groceries'))
      assert.ok(pos.includes('/ Jar'))
      api.saveCatalogueOption('categories', 'Household')
      api.saveCatalogueOption('units', 'Carton')
      render(null)
      assert.ok(api.catalogueCategories.some((o) => o.name === 'Household'))
      const imported = api.importProductsBatch([{ name: 'Soap', sku: 'SOAP', barcode: 'SOAP-BC', category: 'Household', unit: 'Carton', price: 20, stock: 2, reorderThreshold: 1, trackStock: true, image: '' }])
      assert.equal(state.products.find((p) => p.id === imported[0].id).unit, 'Carton')
      const id = imported[0].id
      state = { ...state, products: state.products.map((p) => p.id === id ? { ...p, branchPrices: { a: 19 }, status: 'Retired' } : p) }
      render(null)
      const beforeBalances = JSON.stringify(state.balances.map((b) => [b.id, b.onHand, b.revision]))
      const history = JSON.stringify(state.sales)
      const updated = api.importProductsBatch([{ ...imported[0], name: 'Renamed Soap', price: 24, stock: 999 }], 'update')
      assert.equal(updated[0].id, id)
      const product = state.products.find((p) => p.id === id)
      assert.equal(product.price, 24)
      assert.equal(product.name, 'Renamed Soap')
      assert.deepEqual(product.branchPrices, { a: 19 })
      assert.equal(product.status, 'Retired')
      assert.equal(JSON.stringify(state.balances.map((b) => [b.id, b.onHand, b.revision])), beforeBalances)
      assert.equal(JSON.stringify(state.sales), history)
      const before = JSON.stringify(state)
      assert.throws(() => api.importProductsBatch([{ ...imported[0], sku: 'MISSING' }], 'update'), /not found/)
      assert.equal(JSON.stringify(state), before)
      assert.throws(() => api.importProductsBatch([{ ...imported[0], name: 'Must not persist' }, { ...imported[0], sku: 'MISSING' }], 'update'), /not found/)
      assert.equal(JSON.stringify(state), before)

    })
  } finally { await server.close() }
})
