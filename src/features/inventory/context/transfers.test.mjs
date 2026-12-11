import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('new transfers use live catalogue and stock across their full lifecycle', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previousWindow = globalThis.window
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [{ AuthContext }, { DemoContext }, { WorkspaceDataProvider }, { useWorkspaceData }, { NewTransferPage }, { createDemoState }, operations, ledger, { TransfersPage }] = await Promise.all([
      load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'), load('app/context/WorkspaceDataProvider.tsx'),
      load('app/context/useWorkspaceData.ts'), load('features/inventory/pages/NewTransferPage.tsx'), load('features/demo/data/createDemoState.ts'),
      load('features/demo/lib/operations.ts'), load('features/inventory/context/stockLedger.ts'), load('features/inventory/pages/TransfersPage.tsx'),
    ])
    const branches = [{ id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01' }, { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' }]
    const adminBranches = [{ id: 'br_osu_01', name: 'Osu Flagship Store', status: 'Active' }, { id: 'br_airport_02', name: 'Airport City Mall', status: 'Active' }]
    const owner = { id: 'owner', name: 'Owner', businessId: 'transfer-test', role: 'business_owner', branchIds: branches.map((b) => b.id) }
    const at = '2026-12-03T12:00:00Z'
    const fresh = () => {
      let current = createDemoState(owner.businessId, branches)
      const product = { ...current.products[0], id: 'new-product', name: 'New live product', sku: 'LIVE-NEW', barcode: 'LIVE-BC' }
      current = operations.saveProduct(current, product, owner)
      for (const [branchId, qty] of [['br_osu', 10], ['br_east_legon', 2]]) {
        const balance = current.balances.find((b) => b.productId === product.id && b.branchId === branchId)
        current = { ...current, ...ledger.postManualStockMovement(current, { id: `RCV-${branchId}`, balanceId: balance.id, delta: qty, type: 'Received', reason: 'Test delivery' }, owner, at) }
      }
      return current
    }
    let state = fresh()
    const stock = (branchId) => state.balances.find((b) => b.productId === 'new-product' && b.branchId === branchId).onHand
    const input = { productId: 'new-product', fromBranchId: 'br_osu', toBranchId: 'br_east_legon', quantity: 4 }
    const capture = ({ actor = owner, rows = adminBranches } = {}, page = false) => {
      globalThis.window = { localStorage: { getItem: () => JSON.stringify({ branches: rows, staff: [], transfers: [], tills: [] }) } }
      let api
      function Consumer() { api = useWorkspaceData(); return page === 'transfers' ? h(TransfersPage) : page ? h(NewTransferPage) : null }
      const session = { user: { id: actor.id, fullName: actor.name }, activeBusiness: { businessId: actor.businessId, role: actor.role, branches: branches.filter((b) => actor.branchIds.includes(b.id)) }, activeBranch: branches[0] }
      const html = renderToStaticMarkup(h(MemoryRouter, {}, h(AuthContext.Provider, { value: { session, user: session.user } },
        h(DemoContext.Provider, { value: { state, mutate: (update) => { state = update(state, actor) } } }, h(WorkspaceDataProvider, {}, h(Consumer))))))
      return { api, html }
    }
    await t.test('form shows newly created live products and stock, and handles insufficient branch access', () => {
      const { html } = capture({}, true)
      assert.ok(html.includes('New live product (LIVE-NEW)'))
      assert.ok(html.includes('Available at source'))
      assert.ok(!html.includes('SKU-LPT-MBP14'))
      const restricted = capture({ actor: { ...owner, branchIds: ['br_osu'] } }, true).html
      assert.ok(restricted.includes('at least two active branches'))
      assert.ok(!restricted.includes('<option value="br_east_legon"'))
      const archived = capture({ rows: adminBranches.map((b, i) => i ? { ...b, status: 'Archived' } : b) }, true).html
      assert.ok(archived.includes('at least two active branches'))
    })
    await t.test('draft survives serialization, dispatch deducts source, and partial receipt credits only accepted stock', () => {
      let api = capture().api
      const draft = api.createTransfer(input)
      assert.equal(draft.status, 'Draft')
      assert.equal(draft.productId, 'new-product')
      assert.equal(draft.fromBranchId, 'br_osu')
      assert.equal(draft.toBranchId, 'br_east_legon')
      assert.equal(stock('br_osu'), 10)
      assert.equal(stock('br_east_legon'), 2)
      state = JSON.parse(JSON.stringify(state))
      api = capture().api
      assert.ok(api.transfers.some((tr) => tr.id === draft.id))
      api.dispatchTransfer(draft.id)
      assert.equal(stock('br_osu'), 6)
      assert.equal(stock('br_east_legon'), 2)
      api = capture().api
      assert.deepEqual(api.receiveTransfer(draft.id, 3), { isShortfall: true, shortfall: 1 })
      assert.equal(stock('br_east_legon'), 5)
      assert.equal(state.transfers[0].status, 'Shortfall')
      api = capture().api
      api.resolveShortfall(draft.id)
      assert.equal(state.transfers[0].status, 'Received')
      assert.equal(state.transfers[0].writtenOffQty, 1)
      const settled = JSON.stringify(state)
      api = capture().api
      assert.throws(() => api.dispatchTransfer(draft.id), /draft/)
      assert.throws(() => api.receiveTransfer(draft.id, 3), /once/)
      assert.equal(JSON.stringify(state), settled)
      assert.equal(state.movements.filter((m) => m.sourceRef === draft.id).length, 2)
    })
    await t.test('additional receipts and returns reconcile incrementally without double counting stock', () => {
      state = fresh()
      const draft = capture().api.createTransfer({ ...input, quantity: 6 })
      capture().api.dispatchTransfer(draft.id)
      capture().api.receiveTransfer(draft.id, 1)
      assert.equal(stock('br_osu'), 4)
      assert.equal(stock('br_east_legon'), 3)
      capture().api.resolveShortfall(draft.id, 'additional', 2, 'Late carton arrived')
      assert.equal(stock('br_east_legon'), 5)
      assert.equal(state.transfers[0].status, 'Shortfall')
      capture().api.resolveShortfall(draft.id, 'return', 2, 'Driver returned sealed carton')
      assert.equal(stock('br_osu'), 6)
      assert.equal(stock('br_east_legon'), 5)
      capture().api.resolveShortfall(draft.id, 'writeoff', 1, 'Lost in transit')
      const trf = state.transfers[0]
      assert.equal(trf.status, 'Received')
      assert.equal(trf.receivedQty + trf.returnedQty + trf.writtenOffQty, 6)
      assert.equal(trf.resolutions.length, 3)
      const html = capture({}, 'transfers').html
      assert.ok(html.includes('Driver returned sealed carton'))
      assert.ok(html.includes('returned 2'))
      assert.ok(html.includes('written off 1'))
      assert.equal(trf.resolutions[1].reason, 'Driver returned sealed carton')
      assert.equal(trf.resolutions[1].actor, owner.name)
      assert.ok(trf.resolutions[1].at)
      assert.equal(state.movements.filter((m) => m.sourceRef === draft.id).length, 4)
      state = JSON.parse(JSON.stringify(state))
      const before = JSON.stringify(state)
      for (const action of ['additional', 'return', 'writeoff']) assert.throws(() => capture().api.resolveShortfall(draft.id, action, 1, 'Repeat'), /open transfer shortfall/)
      assert.equal(JSON.stringify(state), before)
    })
    await t.test('shortfall validation and roles prevent invalid stock credits', () => {
      state = fresh()
      const draft = capture().api.createTransfer(input)
      capture().api.dispatchTransfer(draft.id)
      capture().api.receiveTransfer(draft.id, 1)
      const before = JSON.stringify(state)
      for (const quantity of [0, -1, 0.5, 4, NaN, Infinity]) assert.throws(() => capture().api.resolveShortfall(draft.id, 'additional', quantity, 'Invalid'))
      assert.throws(() => capture().api.resolveShortfall(draft.id, 'return', 1, '  '), /reason/)
      const keeper = { ...owner, role: 'stockkeeper' }
      assert.throws(() => capture({ actor: keeper }).api.resolveShortfall(draft.id, 'return', 1, 'Return'), /manager or owner/)
      assert.throws(() => capture({ actor: keeper }).api.resolveShortfall(draft.id, 'writeoff', 1, 'Loss'), /manager or owner/)
      assert.throws(() => capture({ actor: { ...owner, branchIds: ['br_east_legon'] } }).api.resolveShortfall(draft.id, 'return', 1, 'Return'), /branch access/)
      assert.equal(JSON.stringify(state), before)
      capture({ actor: keeper }).api.resolveShortfall(draft.id, 'additional', 3, 'Balance arrived')
      assert.equal(stock('br_east_legon'), 6)
      assert.equal(state.transfers[0].status, 'Received')
    })
    await t.test('invalid, excessive, unassigned, archived and retired selections leave state unchanged', () => {
      state = fresh()
      const before = JSON.stringify(state)
      for (const quantity of [0, -1, 1.5, NaN, Infinity, 11]) assert.throws(() => capture().api.createTransfer({ ...input, quantity }))
      assert.throws(() => capture().api.createTransfer({ ...input, toBranchId: 'br_osu' }), /different/)
      assert.throws(() => capture({ actor: { ...owner, branchIds: ['br_osu'] } }).api.createTransfer(input), /assigned/)
      assert.throws(() => capture({ actor: { ...owner, role: 'cashier' } }).api.createTransfer(input), /cannot create/)
      assert.throws(() => capture({ rows: adminBranches.map((b, i) => i ? { ...b, status: 'Archived' } : b) }).api.createTransfer(input), /active/)
      assert.throws(() => capture().api.createTransfer({ ...input, productId: 'unknown' }), /stocked product/)
      assert.equal(JSON.stringify(state), before)
      for (const patch of [{ status: 'Retired' }, { trackStock: false }]) {
        state = { ...fresh(), products: fresh().products.map((p) => p.id === 'new-product' ? { ...p, ...patch } : p) }
        assert.throws(() => capture().api.createTransfer(input), /stocked product/)
        assert.ok(!capture({}, true).html.includes('New live product (LIVE-NEW)'))
      }
    })
    await t.test('dispatch rechecks stock changed after drafting and does not partially post', () => {
      state = fresh()
      const draft = capture().api.createTransfer(input)
      const source = state.balances.find((b) => b.productId === 'new-product' && b.branchId === 'br_osu')
      state = { ...state, ...ledger.postManualStockMovement(state, { id: 'ADJ-LATER', balanceId: source.id, delta: -8, type: 'Adjusted', reason: 'Later stock correction' }, owner, at) }
      const before = JSON.stringify(state)
      assert.throws(() => capture().api.dispatchTransfer(draft.id), /Insufficient source stock/)
      assert.equal(JSON.stringify(state), before)
    })
    await t.test('a destination without a balance can receive its first stock through a transfer', () => {
      state = fresh()
      state = { ...state, balances: state.balances.filter((b) => !(b.productId === 'new-product' && b.branchId === 'br_east_legon')) }
      assert.ok(capture({}, true).html.includes('New live product (LIVE-NEW)'))
      const draft = capture().api.createTransfer(input)
      assert.equal(stock('br_east_legon'), 0)
      assert.equal(stock('br_osu'), 10)
      capture().api.dispatchTransfer(draft.id)
      capture().api.receiveTransfer(draft.id, 4)
      assert.equal(stock('br_east_legon'), 4)
      assert.equal(stock('br_osu'), 6)
    })
  } finally {
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow
    await server.close()
  }
})
