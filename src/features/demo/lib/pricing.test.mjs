import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router'
import { createServer } from 'vite'

test('branch pricing reaches forms, checkout, cached tills and immutable receipts', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [pricing, operations, engine, { createDemoState }, { scopeDemoState }, { AuthContext }, { DemoContext }, { SalesProvider }, { SalesContext }, { WorkspaceDataProvider }, { WorkspaceDataContext }, { useWorkspaceData }, { SettingsContext }, { DEFAULT_SYSTEM_SETTINGS }, { ProductFormPage }] = await Promise.all([
      load('features/demo/lib/pricing.ts'), load('features/demo/lib/operations.ts'), load('features/demo/sync/engine.ts'), load('features/demo/data/createDemoState.ts'), load('features/demo/lib/access.ts'),
      load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'), load('features/sales/context/SalesProvider.tsx'), load('features/sales/context/salesContextDef.ts'),
      load('app/context/WorkspaceDataProvider.tsx'), load('app/context/workspaceDataDef.ts'), load('app/context/useWorkspaceData.ts'),
      load('features/settings/context/settingsContextDef.ts'), load('features/settings/context/settingsUtils.ts'), load('features/catalogue/pages/ProductFormPage.tsx'),
    ])
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const owner = { id: 'owner', name: 'Owner', role: 'business_owner', businessId: 'pricing-business', branchIds: ['a', 'b'] }
    const cashier = { ...owner, id: 'cashier', name: 'Cashier', role: 'cashier', branchIds: ['a'] }
    const at = '2026-12-03T12:00:00Z'
    const later = (seconds) => new Date(Date.parse(at) + seconds * 1000).toISOString()
    const fresh = () => {
      let state = createDemoState(owner.businessId, branches, new Date(at))
      const product = { ...state.products[0], id: 'priced-product', name: 'Branch-priced product', sku: 'BRANCH-PRICE', barcode: 'BRANCH-BC', price: 100, branchPrices: { a: 80, b: 120 } }
      state = operations.saveProduct(state, product, owner)
      state = { ...state, balances: state.balances.map((b) => b.productId === product.id ? { ...b, onHand: 10, initialized: true } : b) }
      return engine.openCheckoutShift(state, { id: 'shift', businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', tillCode: 'A-TILL-01', cashierId: cashier.id, cashierName: cashier.name, currency: 'GHS', openedAt: at, openingFloat: 10, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }, cashier, at, { taxRatePercent: 0, taxIncludedInPrice: true })
    }
    const product = (state) => state.products.find((p) => p.id === 'priced-product')
    const sale = (amount = 80) => ({ id: 'placeholder', saleUuid: crypto.randomUUID(), businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillName: 'Counter', tillCode: 'A-TILL-01', shiftId: 'shift', cashierName: cashier.name, cashierAvatar: '', date: '2026-12-03', dateLabel: 'Today', dateGroup: 'today', time: '12:00 PM', tender: 'Cash', amountTendered: amount, changeGiven: 0, subtotal: amount, discountAmount: 0, taxAmount: 0, totalAmount: amount, taxIncludedInPrice: true, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'line', productId: 'priced-product', name: 'Branch-priced product', sku: 'BRANCH-PRICE', image: '', category: 'Laptops', quantity: 1, refundedQty: 0, unitPrice: amount, taxRatePercent: 0 }], refunds: [] })
    const session = (branchId, actor = owner) => ({ user: { id: actor.id, fullName: actor.name }, activeBusiness: { businessId: actor.businessId, role: actor.role, branches, currency: 'GHS' }, activeBranch: branches.find((b) => b.id === branchId) })
    const salesApi = (state, branchId, actor = owner) => {
      let api
      function Consumer() { api = useContext(SalesContext); return null }
      renderToStaticMarkup(h(AuthContext.Provider, { value: { session: session(branchId, actor), user: { id: actor.id } } }, h(DemoContext.Provider, { value: { state, mutate() {} } },
        h(SettingsContext.Provider, { value: { settings: DEFAULT_SYSTEM_SETTINGS } }, h(WorkspaceDataContext.Provider, { value: { subscription: { status: 'Active' }, isCheckoutBlocked: false, logAudit() {} } }, h(SalesProvider, {}, h(Consumer)))))))
      return api
    }
    const finish = (state) => {
      state = engine.changeConnection(state, 'A-TILL-01', 'online', cashier, later(10))
      state = engine.requestSync(state, 'A-TILL-01', cashier, later(10))
      state = engine.advanceSync(state, 'A-TILL-01', later(11))
      return engine.advanceSync(state, 'A-TILL-01', later(12))
    }

    await t.test('prices vary by branch and clearing one restores the default without affecting another', () => {
      let state = fresh()
      assert.equal(salesApi(state, 'a').products.find((p) => p.id === 'priced-product').price, 80)
      assert.equal(salesApi(state, 'b').products.find((p) => p.id === 'priced-product').price, 120)
      state = operations.saveProduct(state, { ...product(state), branchPrices: { b: 120 } }, owner)
      assert.equal(pricing.productPrice(product(state), 'a'), 100)
      assert.equal(pricing.productPrice(product(state), 'b'), 120)
      const persisted = JSON.parse(JSON.stringify(state))
      assert.equal(pricing.productPrice(product(persisted), 'b'), 120)
      assert.equal(pricing.productPrice({ price: 100, branchPrices: { a: 0 } }, 'a'), 0)
    })
    await t.test('price validation and branch assignments are enforced and hidden branch prices survive scoped edits', () => {
      const state = fresh()
      for (const price of [-1, NaN, Infinity, 1.234]) assert.throws(() => operations.saveProduct(state, { ...product(state), branchPrices: { a: price } }, owner), /Branch prices/)
      const scopedOwner = { ...owner, branchIds: ['a'] }
      assert.throws(() => operations.saveProduct(state, { ...product(state), branchPrices: { a: 90, b: 130 } }, scopedOwner), /unassigned/)
      const updated = operations.saveProduct(state, { ...product(state), branchPrices: { a: 90 } }, scopedOwner)
      assert.equal(product(updated).branchPrices.b, 120)
      assert.deepEqual(scopeDemoState(updated, scopedOwner).products.find((p) => p.id === 'priced-product').branchPrices, { a: 90 })
      assert.throws(() => operations.saveProduct(state, product(state), cashier), /Access denied/)
    })
    await t.test('online checkout validates effective branch prices and never rewrites old receipts', () => {
      let state = fresh()
      for (const wrong of [100, 120]) assert.throws(() => engine.recordCheckout(state, sale(wrong), cashier, later(1)), /catalogue changed/)
      state = engine.recordCheckout(state, sale(), cashier, later(1))
      const receipt = JSON.stringify(state.sales[0])
      state = operations.saveProduct(state, { ...product(state), price: 110, branchPrices: { a: 90, b: 140 } }, owner)
      assert.equal(JSON.stringify(state.sales[0]), receipt)
      assert.throws(() => engine.recordCheckout(state, sale(80), cashier, later(2)), /catalogue changed/)
      state = engine.recordCheckout(state, sale(90), cashier, later(2))
      assert.equal(state.sales[0].totalAmount, 90)
    })
    await t.test('offline checkout retains its cached branch price and flags changes only for that branch', () => {
      for (const changeOwnBranch of [false, true]) {
        let state = engine.changeConnection(fresh(), 'A-TILL-01', 'offline', cashier, later(1))
        state = operations.saveProduct(state, { ...product(state), branchPrices: { a: changeOwnBranch ? 90 : 80, b: 150 } }, owner)
        const cache = state.tills.find((t) => t.code === 'A-TILL-01').catalogue.find((p) => p.id === 'priced-product')
        assert.equal(cache.price, 80)
        assert.deepEqual(cache.branchPrices, { a: 80 })
        assert.equal(salesApi(state, 'a', cashier).products.find((p) => p.id === 'priced-product').price, 80)
        state = engine.recordCheckout(state, sale(80), cashier, later(2))
        state = finish(state)
        assert.equal(state.sales[0].syncState, changeOwnBranch ? 'review' : 'synced')
        assert.equal(state.sales[0].lines[0].unitPrice, 80)
        state = engine.renewPermit(state, 'A-TILL-01', cashier, later(13))
        assert.equal(state.tills.find((t) => t.code === 'A-TILL-01').catalogue.find((p) => p.id === 'priced-product').price, changeOwnBranch ? 90 : 80)
      }
    })
    await t.test('product form and workspace update expose and save distinct branch overrides', () => {
      let state = fresh()
      let api
      function Consumer() { api = useWorkspaceData(); return h(ProductFormPage) }
      const render = () => renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/catalogue/priced-product/edit'] }, h(AuthContext.Provider, { value: { session: session('a'), user: { id: owner.id, fullName: owner.name } } },
        h(DemoContext.Provider, { value: { state, mutate: (update) => { state = update(state, owner) } } }, h(SettingsContext.Provider, { value: { settings: DEFAULT_SYSTEM_SETTINGS } }, h(WorkspaceDataProvider, {}, h(Routes, {}, h(Route, { path: '/catalogue/:id/edit', element: h(Consumer) }))))))))
      const html = render()
      assert.ok(html.includes('Branch Prices (Optional)'))
      assert.ok(html.includes('Shop A (GHS)'))
      assert.ok(html.includes('Shop B (GHS)'))
      assert.ok(html.includes('value="80"'))
      assert.ok(html.includes('value="120"'))
      api.updateProduct('priced-product', { price: 105, branchPrices: { a: 85, b: 125 } })
      render()
      assert.equal(api.catalogue.find((p) => p.id === 'priced-product').branchOverridePrice, 85)
      assert.equal(salesApi(state, 'b').products.find((p) => p.id === 'priced-product').price, 125)
      api.updateProduct('priced-product', { branchPrices: { b: 125 } })
      assert.equal(salesApi(state, 'a').products.find((p) => p.id === 'priced-product').price, 105)
      const created = api.addProduct({ name: 'New branch-priced product', sku: 'NEW-PRICED', barcode: 'NEW-PRICED-BC', category: 'Laptops', price: 100, branchPrices: { a: 70, b: 95 }, stock: 3, reorderThreshold: 5, trackStock: true, image: '' })
      assert.equal(salesApi(state, 'a').products.find((p) => p.id === created.id).price, 70)
      assert.equal(salesApi(state, 'b').products.find((p) => p.id === created.id).price, 95)
    })
  } finally { await server.close() }
})
