import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

test('offline checkout and replay-safe sync scenarios', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule('/src/features/' + path)
    const [engine, { createDemoState }, operations, storage, access, permissions, auth, demo, settings, syncPage, sales, pos, header] = await Promise.all([
      load('demo/sync/engine.ts'), load('demo/data/createDemoState.ts'), load('demo/lib/operations.ts'),
      load('demo/sync/persistence.ts'), load('demo/lib/access.ts'), load('auth/lib/permissions.ts'),
      load('auth/context/authContextDef.ts'), load('demo/context/demoContextDef.ts'),
      load('settings/context/SettingsProvider.tsx'), load('demo/pages/SyncPage.tsx'),
      load('sales/context/SalesProvider.tsx'), load('sales/pages/PosPage.tsx'), server.ssrLoadModule('/src/layouts/components/DashboardHeader.tsx'),
    ])
    const { WorkspaceDataProvider } = await server.ssrLoadModule('/src/app/context/WorkspaceDataProvider.tsx')
    const at = '2026-12-02T12:00:00.000Z'
    const later = (seconds) => new Date(Date.parse(at) + seconds * 1000).toISOString()
    const actor = { id: 'cashier', name: 'Cashier', businessId: 'sync-business', role: 'cashier', branchIds: ['a'] }
    const manager = { ...actor, id: 'manager', name: 'Manager', role: 'branch_manager' }
    const owner = { ...actor, role: 'business_owner' }
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const code = 'A-TILL-01'
    const fresh = () => {
      let state = createDemoState(actor.businessId, branches, new Date(at))
      const product = state.products[0]
      state = { ...state, balances: state.balances.map((b) => b.productId === product.id && b.branchId === 'a' ? { ...b, onHand: 10 } : b) }
      return engine.openCheckoutShift(state, { id: 'shift-offline', businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', tillCode: code, cashierId: actor.id, cashierName: actor.name, currency: 'GHS', openedAt: at, openingFloat: 100, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }, actor, at, { taxRatePercent: 0, taxIncludedInPrice: true })
    }
    const sale = (state, overrides = {}) => {
      const product = state.tills.find((t) => t.code === code).catalogue[0]
      return { id: 'placeholder', saleUuid: crypto.randomUUID(), businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillName: 'Counter', tillCode: code, shiftId: 'shift-offline', cashierName: actor.name, cashierAvatar: '', date: '2026-12-02', dateLabel: 'Today', dateGroup: 'today', time: '12:00 PM', tender: 'Cash', amountTendered: product.price, changeGiven: 0, subtotal: product.price, discountAmount: 0, taxAmount: 0, totalAmount: product.price, taxIncludedInPrice: true, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'line-1', productId: product.id, name: product.name, sku: product.sku, image: '', category: product.category, quantity: 1, refundedQty: 0, unitPrice: product.price, taxRatePercent: 0 }], refunds: [], ...overrides }
    }
    const offline = () => engine.changeConnection(fresh(), code, 'offline', actor, later(1))
    const queued = () => { const state = offline(); return engine.recordCheckout(state, sale(state), actor, later(2)) }
    const till = (s) => s.tills.find((t) => t.code === code)
    const effects = (s) => JSON.stringify({ balances: s.balances, movements: s.movements, totals: s.shifts.map(({ cashSales, cashRefunds, nonCashSales, saleCount, countedCash }) => ({ cashSales, cashRefunds, nonCashSales, saleCount, countedCash })) })
    const finish = (state, start = 10) => {
      state = engine.requestSync(state, code, actor, later(start))
      state = engine.advanceSync(state, code, later(start + 1))
      assert.equal(till(state).connection, 'syncing')
      return engine.advanceSync(state, code, later(start + 2))
    }

    await t.test('cash checkout records stock, cash, receipt sequence and outbox once; cashless checkout fails without changes', () => {
      const state = offline()
      const before = structuredClone(state)
      for (const tender of ['Card', 'Mobile Money']) assert.throws(() => engine.recordCheckout(state, sale(state, { tender }), actor, later(2)), /Only cash/)
      assert.deepEqual(state, before)
      const next = engine.recordCheckout(state, sale(state), actor, later(2))
      assert.equal(next.sales[0].id, 'REC-A-TILL-01-000001')
      assert.equal(next.sales[0].syncState, 'queued')
      assert.equal(next.shifts[0].saleCount, 1)
      assert.equal(next.shifts[0].cashSales, next.sales[0].totalAmount)
      assert.equal(next.balances.find((b) => b.productId === next.sales[0].lines[0].productId && b.branchId === 'a').onHand, 9)
      assert.equal(next.outbox.at(-1).status, 'queued')
      assert.equal(next.shifts[0].syncState, 'queued')
      const synced = finish(engine.changeConnection(next, code, 'online', actor, later(9)))
      assert.equal(synced.sales[0].syncState, 'synced')
      assert.equal(synced.outbox.at(-1).status, 'accepted')
      assert.equal(synced.shifts[0].syncState, 'synced')
      assert.equal(effects(synced), effects(next))
    })

    await t.test('server failure supports manual and automatic retry; lost acknowledgement replays the exact result', () => {
      for (const outcome of ['server_error', 'lost_ack']) {
        let state = queued()
        const original = effects(state)
        const eventId = state.outbox.at(-1).id
        state = engine.configureSync(state, code, { nextOutcome: outcome }, actor)
        state = finish(engine.changeConnection(state, code, 'online', actor, later(9)))
        assert.equal(till(state).connection, 'error')
        assert.equal(state.sales[0].syncState, 'queued')
        assert.equal(state.outbox.at(-1).attempts, 1)
        assert.equal(Boolean(state.serverOutcomes[eventId]), outcome === 'lost_ack')
        const committedAt = state.serverOutcomes[eventId]?.committedAt
        assert.equal(engine.nextSyncAt(state), Date.parse(later(22)))
        assert.equal(engine.advanceSync(state, code, later(20)), state)
        state = engine.advanceSync(state, code, later(22))
        assert.equal(till(state).connection, 'reconnecting')
        state = engine.advanceSync(state, code, later(23))
        state = engine.advanceSync(state, code, later(24))
        assert.equal(state.outbox.at(-1).attempts, 2)
        assert.equal(state.outbox.at(-1).id, eventId)
        assert.equal(state.sales.length, 1)
        assert.equal(state.sales[0].syncState, 'synced')
        assert.equal(effects(state), original)
        if (committedAt) assert.equal(state.serverOutcomes[eventId].committedAt, committedAt)
      }
    })

    await t.test('refresh recovers an interrupted upload and preserves receipt counters and remote outcomes', () => {
      let state = queued()
      state = engine.changeConnection(state, code, 'online', actor, later(9))
      state = engine.advanceSync(state, code, later(10))
      assert.equal(state.outbox.at(-1).status, 'sending')
      const memory = { raw: null, getItem() { return this.raw }, setItem(_key, value) { this.raw = value } }
      const raw = storage.saveDemo({ [actor.businessId]: state }, memory, null)
      assert.equal(raw, memory.raw)
      state = storage.loadDemo(memory)[actor.businessId]
      assert.equal(state.outbox.at(-1).status, 'retry')
      assert.equal(till(state).connection, 'online')
      const original = effects(state)
      state = finish(state, 20)
      assert.equal(effects(state), original)
      state = engine.recordCheckout(state, sale(state), actor, later(30))
      assert.equal(state.sales[0].id, 'REC-A-TILL-01-000002')
      assert.equal(new Set(state.outbox.map((e) => e.id)).size, state.outbox.length)
      const before = memory.raw
      assert.throws(() => storage.saveDemo({}, memory, 'stale snapshot'), /Another tab/)
      assert.equal(memory.raw, before)
      const broken = { getItem: () => '{"version":99,"businesses":{}}', setItem() { throw Error('must not overwrite') } }
      assert.throws(() => storage.loadDemo(broken), /preserved/)
      assert.throws(() => storage.saveDemo({}, { getItem: () => null, setItem() { throw Error('quota') } }), /No transaction was recorded/)
      assert.throws(() => storage.saveDemo({}), /not recorded/)
    })

    await t.test('expired or missing offline permits block new sales but preserve and upload historical sales and closed shift events', () => {
      let state = queued()
      state = engine.expirePermit(state, code, actor, later(3))
      const original = structuredClone(state)
      assert.throws(() => engine.recordCheckout(state, sale(state), actor, later(4)), /expired/)
      assert.throws(() => engine.renewPermit(state, code, actor, later(4)), /Reconnect/)
      assert.deepEqual(state, original)
      state = engine.closeCheckoutShift(state, 'shift-offline', state.shifts[0].openingFloat + state.shifts[0].cashSales, '', actor, later(5))
      assert.equal(state.shifts[0].syncState, 'queued')
      assert.equal(state.outbox.at(-1).type, 'shift.closed')
      const before = effects(state)
      state = finish(engine.changeConnection(state, code, 'online', actor, later(9)))
      assert.equal(effects(state), before)
      assert.equal(state.shifts[0].syncState, 'synced')
      assert.ok(state.shifts[0].closedAt)
      assert.equal(engine.validPermit(till(state), actor.id, later(30)), false)
      state = engine.renewPermit(state, code, actor, later(30))
      assert.equal(engine.validPermit(till(state), actor.id, later(31)), true)
      assert.equal(engine.validPermit(till(state), actor.id, later(30 + 8 * 60 * 60)), false)
      assert.equal(engine.validPermit(till(state), 'another-cashier', later(31)), false)
    })

    await t.test('cached price/stock changes retain captured cash and require an audited manager decision', () => {
      let state = offline()
      const product = state.products[0]
      state = operations.saveProduct(state, { ...product, price: product.price + 1, status: 'Retired' }, owner)
      state = { ...state, balances: state.balances.map((b) => b.productId === product.id && b.branchId === 'a' ? { ...b, onHand: 0 } : b) }
      state = engine.recordCheckout(state, sale(state), actor, later(2))
      assert.equal(state.sales[0].lines[0].unitPrice, product.price)
      assert.equal(state.balances.find((b) => b.branchId === 'a' && b.productId === product.id).onHand, -1)
      state = finish(engine.changeConnection(state, code, 'online', actor, later(9)))
      assert.equal(state.sales[0].syncState, 'review')
      const saleId = state.sales[0].id
      assert.throws(() => operations.postRefund(state, saleId, {}, manager, 'refund', later(30)), /Sync and review/)
      assert.throws(() => engine.resolveSyncReview(state, saleId, 'accept', 'Reviewed receipt', actor, later(30)), /Access denied/)
      assert.throws(() => engine.resolveSyncReview(state, saleId, 'accept', '', manager, later(30)), /reason/)
      assert.throws(() => engine.resolveSyncReview(state, saleId, 'accept', 'Reviewed', { ...manager, branchIds: ['b'] }, later(30)), /outside/)
      const original = effects(state)
      state = engine.resolveSyncReview(state, saleId, 'investigate', 'Check price evidence', manager, later(30))
      assert.equal(state.sales[0].syncState, 'review')
      state = finish(state, 40)
      assert.equal(state.sales[0].syncState, 'review')
      state = engine.resolveSyncReview(state, saleId, 'accept', 'Customer receipt verified', manager, later(50))
      assert.equal(state.sales[0].syncState, 'synced')
      assert.equal(effects(state), original)
      assert.equal(state.syncReviews.length, 2)
      assert.throws(() => engine.resolveSyncReview(state, saleId, 'accept', 'Again', manager, later(51)), /not awaiting/)
    })

    await t.test('offline shift opening, sales and closing upload in sequence without changing frozen cash totals', () => {
      let state = fresh()
      state = engine.closeCheckoutShift(state, 'shift-offline', 100, '', actor, later(1))
      state = engine.changeConnection(state, code, 'offline', actor, later(2))
      const previous = state.shifts[0]
      state = engine.openCheckoutShift(state, { ...previous, id: 'shift-local', openedAt: later(3), closedAt: undefined, countedCash: undefined, closingNote: undefined }, actor, later(3))
      state = engine.recordCheckout(state, sale(state, { shiftId: 'shift-local' }), actor, later(4))
      state = engine.closeCheckoutShift(state, 'shift-local', state.shifts[0].openingFloat + state.shifts[0].cashSales, '', actor, later(5))
      const pending = state.outbox.filter(engine.pendingEvent)
      assert.deepEqual(pending.map((e) => e.type), ['shift.opened', 'sale.completed', 'shift.closed'])
      assert.ok(pending[0].sequence < pending[1].sequence && pending[1].sequence < pending[2].sequence)
      const original = effects(state)
      state = finish(engine.changeConnection(state, code, 'online', actor, later(9)))
      assert.equal(effects(state), original)
      assert.ok(state.shifts.every((s) => s.syncState === 'synced'))
    })

    await t.test('provider saves before publishing; a storage failure retains the old transaction state and retry identity', async () => {
      const [{ DemoProvider }, { useDemo }] = await Promise.all([load('demo/context/DemoProvider.tsx'), load('demo/context/useDemo.ts')])
      const memory = { raw: JSON.stringify({ version: 1, businesses: { [actor.businessId]: offline() } }), fail: false,
        getItem() { return this.raw }, setItem(_key, value) { if (this.fail) throw Error('quota'); this.raw = value } }
      const previousWindow = globalThis.window
      globalThis.window = { localStorage: memory }
      let context
      const Capture = () => { context = useDemo(); return null }
      const user = { id: actor.id, fullName: actor.name }
      const session = { user, activeBusiness: { businessId: actor.businessId, role: actor.role, branches, currency: 'GHS', timezone: 'Africa/Accra' }, activeBranch: branches[0] }
      try {
        renderToStaticMarkup(h(auth.AuthContext.Provider, { value: { session, user } }, h(settings.SettingsProvider, null, h(DemoProvider, null, h(Capture)))))
        const original = memory.raw
        const input = sale(context.state)
        memory.fail = true
        assert.throws(() => context.mutate((s, a) => engine.recordCheckout(s, input, a, later(2))), /No transaction was recorded/)
        assert.equal(memory.raw, original)
        memory.fail = false
        context.mutate((s, a) => {
          assert.equal(s.sales.length, 0)
          assert.equal(till(s).nextReceiptSequence, 1)
          return engine.recordCheckout(s, input, a, later(2))
        })
        const saved = storage.loadDemo(memory)[actor.businessId]
        assert.equal(saved.sales.length, 1)
        assert.equal(saved.sales[0].id, 'REC-A-TILL-01-000001')
        assert.equal(saved.outbox.at(-1).payload.sale.id, saved.sales[0].id)
        assert.equal(saved.shifts[0].saleCount, 1)
      } finally { if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow }
    })

    await t.test('device authorisation and role scopes protect assigned tills and private queue records', () => {
      let state = fresh()
      state = engine.setTillRevoked(state, code, true, owner)
      assert.throws(() => engine.recordCheckout(state, sale(state), actor, later(2)), /revoked/)
      assert.throws(() => engine.setTillRevoked(state, code, false, actor), /Access denied/)
      assert.throws(() => engine.requestSync(state, 'B-TILL-01', actor, later(2)), /outside/)
      const cashierState = access.scopeDemoState(queued(), actor)
      assert.equal(cashierState.tills.length, 1)
      assert.ok(cashierState.outbox.every((e) => e.cashierId === actor.id))
      const stockkeeper = access.scopeDemoState(state, { ...actor, role: 'stockkeeper' })
      assert.equal(stockkeeper.outbox.length, 0)
      assert.equal(stockkeeper.tills.length, 0)
      assert.equal(permissions.canVisit('stockkeeper', '/sync'), false)
      assert.equal(permissions.canVisit('cashier', '/sync'), true)
    })

    await t.test('queue, checkout and header render honest pending/expired/review states with role-specific review controls', () => {
      const render = (Component, state, userActor = actor) => {
        const user = { id: userActor.id, fullName: userActor.name }
        const session = { user, activeBusiness: { businessId: actor.businessId, businessName: 'Sync shop', role: userActor.role, branches: [branches[0]], currency: 'GHS', timezone: 'Africa/Accra' }, activeBranch: branches[0], memberships: [] }
        return renderToStaticMarkup(h(MemoryRouter, null, h(auth.AuthContext.Provider, { value: { session, user, isAuthenticated: true } }, h(settings.SettingsProvider, null, h(demo.DemoContext.Provider, { value: { state: access.scopeDemoState(state, userActor), mutate() {} } }, h(WorkspaceDataProvider, null, h(sales.SalesProvider, null, h(Component, { onToggleMobileSidebar() {} }))))))))
      }
      let state = queued()
      assert.match(render(syncPage.SyncPage, state), /queued/)
      assert.match(render(pos.PosPage, state), /Cash only/)
      assert.doesNotMatch(render(header.DashboardHeader, state), /Tills Synced/)
      state = engine.expirePermit(state, code, actor, at)
      assert.match(render(pos.PosPage, state), /New checkout is blocked/)
      state = engine.configureSync(state, code, { nextOutcome: 'review' }, actor)
      state = finish(engine.changeConnection(state, code, 'online', actor, later(9)))
      assert.match(render(syncPage.SyncPage, state, manager), /Accept recorded sale/)
      assert.doesNotMatch(render(syncPage.SyncPage, state), /Accept recorded sale/)
      assert.match(render(syncPage.SyncPage, state), /manager for this shop/)
    })
  } finally { await server.close() }
})
