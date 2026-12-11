import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('catalogue, checkout, inventory, dashboard, reports and transfers render the same changed records', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/features/${path}`)
    const [auth, demo, inventory, sales, settings, catalogue, pos, home, reports, transfers, seed, operations, stock, shifts, reporting] = await Promise.all([
      load('auth/context/authContextDef.ts'), load('demo/context/demoContextDef.ts'),
      load('inventory/context/InventoryProvider.tsx'), load('sales/context/SalesProvider.tsx'),
      load('settings/context/SettingsProvider.tsx'), load('catalogue/pages/CataloguePage.tsx'),
      load('sales/pages/PosPage.tsx'), load('home/pages/HomePage.tsx'),
      load('reports/pages/ReportsPage.tsx'), load('inventory/pages/TransfersPage.tsx'),
      load('demo/data/createDemoState.ts'), load('demo/lib/operations.ts'),
      load('inventory/context/stockLedger.ts'), load('sales/context/shiftLedger.ts'), load('demo/lib/reporting.ts'),
    ])
    const { WorkspaceDataProvider } = await server.ssrLoadModule('/src/app/context/WorkspaceDataProvider.tsx')
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const actor = { id: 'owner', name: 'Owner', businessId: 'biz-render', branchIds: ['a', 'b'], role: 'business_owner' }
    const business = { businessId: actor.businessId, businessName: 'Demo retailer', branches, currency: 'GHS', timezone: 'Africa/Accra', role: actor.role }
    const at = new Date().toISOString()
    const product = { id: 'render-product', name: 'Shared retail product', sku: 'SHARED-01', barcode: 'SHARED-BC', price: 100, category: 'Accessories', reorderThreshold: 5, trackStock: true, status: 'Active', image: '/images/products/macbook-pro.jpg' }
    let state = operations.saveProduct(seed.createDemoState(actor.businessId, branches), product, actor)
    state = { ...state, products: [product], balances: state.balances.filter((b) => b.productId === product.id) }
    state = stock.postManualStockMovement(state, { id: 'RCV-RENDER', balanceId: state.balances.find((b) => b.branchId === 'a').id, delta: 10, type: 'Received', reason: 'Delivery' }, actor, at)
    state = { ...state, shifts: shifts.openShift(state.shifts, { id: 'SHF-RENDER', businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', tillCode: 'A-TILL-01', cashierId: actor.id, cashierName: actor.name, currency: 'GHS', openedAt: at, openingFloat: 50, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }) }
    const render = (component, branch = branches[0]) => renderToStaticMarkup(h(MemoryRouter, {}, h(auth.AuthContext.Provider, { value: { session: { user: { id: actor.id, fullName: actor.name }, activeBusiness: business, activeBranch: branch }, user: { id: actor.id, fullName: actor.name } } }, h(demo.DemoContext.Provider, { value: { state, mutate: () => { throw new Error('Render must not mutate data') } } }, h(settings.SettingsProvider, {}, h(inventory.InventoryProvider, {}, h(WorkspaceDataProvider, {}, h(sales.SalesProvider, {}, component))))))))
    assert.ok(render(h(catalogue.CataloguePage)).includes(product.name))
    assert.ok(render(h(pos.PosPage)).includes('10 Each left'))
    state = operations.postSale(state, { id: 'REC-CONNECTED', saleUuid: 'render-sale', businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillCode: 'A-TILL-01', tillName: 'Counter', shiftId: 'SHF-RENDER', cashierName: actor.name, cashierAvatar: '', date: reporting.businessDate(), dateLabel: 'Today', dateGroup: 'today', postedAt: at, time: '12:00 PM', tender: 'Cash', amountTendered: 100, changeGiven: 0, subtotal: 100, discountAmount: 0, taxAmount: 0, totalAmount: 100, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'render-line', productId: product.id, name: product.name, sku: product.sku, image: '', category: product.category, quantity: 1, unitPrice: 100, taxRatePercent: 0, refundedQty: 0 }], refunds: [] }, actor)
    assert.ok(render(h(pos.PosPage)).includes('9 Each left'))
    assert.ok(render(h(catalogue.CataloguePage)).includes('9 Each in stock'))
    assert.ok(render(h(home.default)).includes('REC-CONNECTED'))
    const reportMarkup = render(h(reports.ReportsPage))
    assert.ok(reportMarkup.includes('100.00'))
    assert.ok(reportMarkup.includes('SHF-RENDER'))
    state = operations.createTransfer(state, { id: 'TRF-CONNECTED', productId: product.id, fromBranchId: 'a', toBranchId: 'b', quantity: 3 }, actor, at)
    state = operations.advanceTransfer(state, 'TRF-CONNECTED', 'dispatch', actor, at)
    state = operations.advanceTransfer(state, 'TRF-CONNECTED', 'receive', actor, at, 3)
    assert.ok(render(h(transfers.TransfersPage)).includes('TRF-CONNECTED'))
    assert.ok(render(h(home.default)).includes('3 sent'))
    assert.ok(render(h(pos.PosPage)).includes('6 Each left'))
    assert.ok(render(h(pos.PosPage), branches[1]).includes('3 Each left'))
    // Catalogue totals cover assigned branches; checkout shows the selected branch.
    assert.ok(render(h(catalogue.CataloguePage), branches[1]).includes('9 Each in stock'))
  } finally { await server.close() }
})
