import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

test('multi-product receiving preserves separate costs and posts cumulative stock with a receipt', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, demo, workspace, context, seed, detail] = await Promise.all([
      load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'),
      load('app/context/WorkspaceDataProvider.tsx'), load('app/context/workspaceDataDef.ts'),
      load('features/demo/data/createDemoState.ts'), load('features/inventory/pages/DeliveryDetailPage.tsx'),
    ])
    const branches = [{ id: 'a', name: 'Shop A', code: 'A' }]
    const session = { activeBusiness: { businessId: 'delivery-test', role: 'business_owner', currency: 'GHS', branches }, activeBranch: branches[0] }
    let state = seed.createDemoState('delivery-test', branches)
    const [first, second] = state.products
    const before = (id) => state.balances.find((b) => b.productId === id && b.branchId === 'a')?.onHand || 0
    const firstBefore = before(first.id)
    const secondBefore = before(second.id)
    let api
    // Capture the real provider API without triggering a mutation during rendering.
    const { useWorkspaceData } = await load('app/context/useWorkspaceData.ts')
    function Consumer() { api = useWorkspaceData(); return null }
    renderToStaticMarkup(h(auth.AuthContext.Provider, { value: { session } },
      h(demo.DemoContext.Provider, { value: { state, mutate: (update) => { state = update(state) } } },
        h(workspace.WorkspaceDataProvider, {}, h(Consumer)))))
    const receipt = api.receiveDelivery({ supplier: 'Demo Supplier', deliveryReference: 'DN-123', branchId: 'a', branchName: 'Shop A', actor: 'Owner', notes: 'Mixed costs', lines: [
      { productId: first.id, quantity: 2, unitCost: 10 },
      { productId: first.id, quantity: 3, unitCost: 12 },
      { productId: second.id, quantity: 4, unitCost: 1.25 },
    ] })
    assert.deepEqual(receipt.lines.map((line) => line.lineTotal), [20, 36, 5])
    assert.equal(receipt.totalCost, 61)
    assert.equal(receipt.totalUnits, 9)
    assert.equal(receipt.status, 'Posted')
    assert.equal(before(first.id), firstBefore + 5)
    assert.equal(before(second.id), secondBefore + 4)
    assert.equal(state.movements.filter((m) => m.ref === receipt.id).length, 3)
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [`/inventory/deliveries/${receipt.id}`] },
      h(auth.AuthContext.Provider, { value: { session } }, h(context.WorkspaceDataContext.Provider, { value: { deliveries: [receipt] } },
        h(Routes, {}, h(Route, { path: '/inventory/deliveries/:id', element: h(detail.DeliveryDetailPage) }))))))
    for (const text of ['Demo Supplier', 'DN-123', '10.00', '12.00', '61.00', 'Posted']) assert.ok(html.includes(text), text)
  } finally { await server.close() }
})
