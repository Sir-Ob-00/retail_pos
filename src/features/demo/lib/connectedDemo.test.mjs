import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('connected retail demo workflows', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const [operations, { createDemoState }, ledger, shifts, reporting] = await Promise.all([
      server.ssrLoadModule('/src/features/demo/lib/operations.ts'),
      server.ssrLoadModule('/src/features/demo/data/createDemoState.ts'),
      server.ssrLoadModule('/src/features/inventory/context/stockLedger.ts'),
      server.ssrLoadModule('/src/features/sales/context/shiftLedger.ts'),
      server.ssrLoadModule('/src/features/demo/lib/reporting.ts'),
    ])
    const { saveProduct, postSale, postRefund, refundableLineAmount, createTransfer, advanceTransfer } = operations
    const { reportData, dateRange } = reporting
    const now = new Date('2026-12-02T12:00:00Z')
    const at = now.toISOString()
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const actor = { id: 'owner', name: 'Owner', businessId: 'business-1', role: 'business_owner', branchIds: ['a', 'b'] }
    const product = { id: 'new-product', name: 'Connected demo product', sku: 'NEW-01', barcode: 'NEW-BC', category: 'Accessories', price: 100, reorderThreshold: 5, image: '', status: 'Active', trackStock: true }
    const stock = (state, branch = 'a') => state.balances.find((b) => b.productId === product.id && b.branchId === branch)
    const open = (state, id = 'shift-1') => ({ ...state, shifts: shifts.openShift(state.shifts, { id, businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', tillCode: 'A-TILL-01', cashierId: actor.id, cashierName: actor.name, currency: 'GHS', openedAt: at, openingFloat: 100, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }) })
    const fresh = () => saveProduct(createDemoState(actor.businessId, branches, now), product, actor)
    const ready = () => open(ledger.postManualStockMovement(fresh(), { id: 'RCV-1', balanceId: stock(fresh()).id, delta: 10, type: 'Received', reason: 'Delivery' }, actor, at))
    const sale = (overrides = {}) => ({ id: 'REC-NEW-1', saleUuid: 'uuid-1', businessId: actor.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillName: 'Shop A counter', tillCode: 'A-TILL-01', shiftId: 'shift-1', cashierName: actor.name, cashierAvatar: '', date: '2026-12-02', dateLabel: 'Today', dateGroup: 'today', postedAt: at, time: '12:00 PM', tender: 'Cash', amountTendered: 100, changeGiven: 0, subtotal: 100, discountAmount: 0, taxAmount: 0, totalAmount: 100, taxIncludedInPrice: true, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'line-1', productId: product.id, name: product.name, sku: product.sku, image: '', category: product.category, quantity: 1, refundedQty: 0, unitPrice: 100, taxRatePercent: 0 }], refunds: [], ...overrides })
    const refund = (state, quantity = 1, disposition = 'sellable') => ({ items: [{ lineId: 'line-1', name: product.name, sku: product.sku, quantity, amount: refundableLineAmount(state.sales[0], 'line-1', quantity) }], reason: 'Returned item', disposition, totalRefunded: refundableLineAmount(state.sales[0], 'line-1', quantity) })

    await t.test('new catalogue product creates zero-stock shop records and shares edits by stable product ID', () => {
      let state = fresh()
      assert.equal(stock(state).onHand, 0)
      assert.equal(stock(state, 'b').initialized, false)
      state = saveProduct(state, { ...product, name: 'Renamed product', sku: 'RENAMED', price: 120, reorderThreshold: 3 }, actor)
      assert.equal(stock(state).productName, 'Renamed product')
      assert.equal(stock(state, 'b').sku, 'RENAMED')
      assert.equal(stock(state).reorder, 3)
      assert.throws(() => saveProduct(state, { ...product, id: 'different', sku: 'RENAMED', barcode: 'OTHER' }, actor), /SKU/)
      assert.throws(() => saveProduct(state, { ...product, id: 'different', sku: 'OTHER' }, actor), /barcode/)
    })

    await t.test('opening stock, checkout, stock ledger, shift and report totals form one journey', () => {
      let state = fresh()
      state = ledger.createStockDocument(state, { id: 'OPN-NEW', kind: 'opening', branchId: 'a', reference: 'Setup', balanceIds: [stock(state).id] }, actor, at)
      state = ledger.updateStockDraft(state, 'OPN-NEW', { quantities: { [stock(state).id]: 10 } }, actor)
      for (const action of ['submit', 'approve', 'post']) state = ledger.transitionStockDocument(state, 'OPN-NEW', action, actor, at)
      state = open(state)
      state = postSale(state, sale(), actor)
      assert.equal(stock(state).onHand, 9)
      assert.equal(stock(state, 'b').onHand, 0)
      assert.equal(state.movements[0].type, 'Sale')
      assert.equal(state.shifts[0].cashSales, 100)
      assert.equal(shifts.expectedCash(state.shifts[0]), 200)
      const report = reportData(state, dateRange('today', 'Africa/Accra', undefined, now))
      assert.equal(report.totals.net, 100)
      assert.equal(report.sales.length, 1)
      assert.equal(report.categories.find((c) => c.category === 'Accessories').revenue, 100)
      assert.equal(reportData(state, dateRange('all'), 'b').totals.net, 0)
    })

    await t.test('a sale invalidates an approved count and cannot post the stale quantity', () => {
      let state = ready()
      state = ledger.createStockDocument(state, { id: 'CNT-NEW', kind: 'count', branchId: 'a', reference: 'Count', balanceIds: [stock(state).id] }, actor, at)
      state = ledger.updateStockDraft(state, 'CNT-NEW', { quantities: { [stock(state).id]: 10 } }, actor)
      state = ledger.transitionStockDocument(state, 'CNT-NEW', 'submit', actor, at)
      state = ledger.transitionStockDocument(state, 'CNT-NEW', 'approve', actor, at)
      state = postSale(state, sale(), actor)
      assert.throws(() => ledger.transitionStockDocument(state, 'CNT-NEW', 'post', actor, at), /Stock changed/)
      state = ledger.transitionStockDocument(state, 'CNT-NEW', 'recount', actor, at)
      assert.equal(state.documents[0].lines[0].expected, 9)
      assert.equal(state.documents[0].lines[0].counted, null)
    })

    await t.test('failed, duplicate, oversold, stale-price and retired-product sales leave all records unchanged', () => {
      const state = ready()
      const snapshot = structuredClone(state)
      assert.throws(() => postSale(state, sale({ lines: [{ ...sale().lines[0], quantity: 11 }], subtotal: 1100, totalAmount: 1100, amountTendered: 1100 }), actor), /Insufficient stock/)
      assert.throws(() => postSale(state, sale({ totalAmount: 50 }), actor), /totals/)
      assert.throws(() => postSale(state, sale({ shiftId: 'missing' }), actor), /active cashier/)
      assert.deepEqual(state, snapshot)
      const posted = postSale(state, sale(), actor)
      assert.throws(() => postSale(posted, sale(), actor), /already recorded/)
      const changed = saveProduct(state, { ...product, price: 101 }, actor)
      assert.throws(() => postSale(changed, sale(), actor), /catalogue changed/)
      const retired = saveProduct(state, { ...product, status: 'Retired' }, actor)
      assert.throws(() => postSale(retired, sale(), actor), /catalogue changed/)
    })

    await t.test('cash refunds restore sellable stock and shift cash; damaged returns do not restore stock', () => {
      const posted = postSale(ready(), sale(), actor)
      let state = postRefund(posted, 'REC-NEW-1', refund(posted), actor, 'REF-1', at)
      assert.equal(stock(state).onHand, 10)
      assert.equal(state.movements[0].type, 'Return')
      assert.equal(state.shifts[0].cashRefunds, 100)
      assert.equal(reportData(state, dateRange('all')).totals.net, 0)
      assert.throws(() => postRefund(state, 'REC-NEW-1', refund(state), actor, 'REF-2', at), /remaining sold quantity/)
      state = postRefund(posted, 'REC-NEW-1', refund(posted, 1, 'damaged'), actor, 'REF-3', at)
      assert.equal(stock(state).onHand, 9)
      assert.equal(state.shifts[0].cashRefunds, 100)
    })

    await t.test('partial refunds allocate discounted charged totals exactly to the cent', () => {
      let state = saveProduct(ready(), { ...product, price: 33.33 }, actor)
      const charged = sale({ lines: [{ ...sale().lines[0], unitPrice: 33.33, quantity: 3 }], subtotal: 99.99, discountAmount: 10, totalAmount: 89.99, changeGiven: 10.01 })
      state = postSale(state, charged, actor)
      for (let index = 0; index < 3; index += 1) state = postRefund(state, charged.id, refund(state), actor, `REF-${index}`, at)
      assert.equal(state.sales[0].refundedAmount, 89.99)
      assert.equal(stock(state).onHand, 10)
      assert.equal(shifts.expectedCash(state.shifts[0]), 100)
    })

    await t.test('refunds from an earlier sale appear on refund posting date without changing closed shift totals', () => {
      let state = ready()
      state = postSale(state, sale({ date: '2026-12-01', postedAt: '2026-12-01T12:00:00Z' }), actor)
      state = { ...state, shifts: shifts.closeShift(state.shifts, 'shift-1', 200, '', '2026-12-01T18:00:00Z') }
      const originalShift = structuredClone(state.shifts[0])
      state = open(state, 'shift-2')
      state = postRefund(state, 'REC-NEW-1', refund(state), actor, 'REF-TODAY', at)
      assert.deepEqual(state.shifts.find((s) => s.id === 'shift-1'), originalShift)
      assert.equal(state.shifts.find((s) => s.id === 'shift-2').cashRefunds, 100)
      const today = reportData(state, dateRange('today', 'Africa/Accra', undefined, now))
      assert.equal(today.sales.length, 0)
      assert.equal(today.totals.refunds, 100)
      assert.equal(today.totals.net, -100)
      assert.equal(today.categories[0].units, -1)
    })

    await t.test('transfer dispatch and receipt change opposite shops once and retain shortfalls', () => {
      let state = ready()
      state = createTransfer(state, { id: 'TRF-1', productId: product.id, fromBranchId: 'a', toBranchId: 'b', quantity: 7 }, actor, at)
      assert.equal(stock(state).onHand, 10)
      state = advanceTransfer(state, 'TRF-1', 'dispatch', actor, at)
      assert.equal(stock(state).onHand, 3)
      assert.equal(stock(state, 'b').onHand, 0)
      assert.throws(() => advanceTransfer(state, 'TRF-1', 'dispatch', actor, at), /Only draft/)
      state = advanceTransfer(state, 'TRF-1', 'receive', actor, at, 5)
      assert.equal(stock(state, 'b').onHand, 5)
      assert.equal(state.transfers[0].status, 'Shortfall')
      assert.throws(() => advanceTransfer(state, 'TRF-1', 'receive', actor, at, 5), /received once/)
      state = advanceTransfer(state, 'TRF-1', 'writeoff', actor, at)
      assert.equal(state.transfers[0].writtenOffQty, 2)
      assert.equal(stock(state, 'b').onHand, 5)
      assert.equal(state.movements.filter((m) => m.sourceRef === 'TRF-1').length, 2)
    })

    await t.test('transfer validation rejects same-shop, fractional, overstock and over-receipt operations', () => {
      let state = ready()
      const input = { id: 'TRF-1', productId: product.id, fromBranchId: 'a', toBranchId: 'b', quantity: 2 }
      assert.throws(() => createTransfer(state, { ...input, toBranchId: 'a' }, actor, at), /different/)
      assert.throws(() => createTransfer(state, { ...input, quantity: 1.2 }, actor, at), /whole number/)
      assert.throws(() => createTransfer(state, input, { ...actor, branchIds: ['a'] }, at), /branch access/)
      state = createTransfer(state, { ...input, quantity: 11 }, actor, at)
      assert.throws(() => advanceTransfer(state, 'TRF-1', 'dispatch', actor, at), /Insufficient/)
      assert.equal(stock(state).onHand, 10)
      state = createTransfer(ready(), input, actor, at)
      state = advanceTransfer(state, 'TRF-1', 'dispatch', actor, at)
      assert.throws(() => advanceTransfer(state, 'TRF-1', 'receive', actor, at, 3), /accepted quantity/)
    })

    await t.test('business and branch records do not leak into other accounts or shop reports', () => {
      const source = postSale(ready(), sale(), actor)
      const other = createDemoState('other-business', [{ id: 'other-shop', name: 'Other', code: 'O-01' }], now)
      assert.equal(other.sales.length, 0)
      assert.equal(other.products.some((p) => p.id === product.id), false)
      assert.equal(reportData(source, dateRange('all'), 'b').sales.length, 0)
      assert.throws(() => postSale(ready(), sale(), { ...actor, businessId: 'other-business' }), /another business/)
      assert.throws(() => postSale(ready(), sale(), { ...actor, branchIds: ['b'] }), /branch access/)
    })

    await t.test('seed totals reconcile across daily and category reports; date filters respect business time zones', () => {
      const seeded = createDemoState('biz_apex_01', [], now)
      const all = reportData(seeded, dateRange('all'))
      for (const balance of seeded.balances) {
        const changes = seeded.movements.filter((m) => m.branchId === balance.branchId && m.sku === balance.sku)
        assert.equal(changes.reduce((sum, movement) => sum + movement.qtyChange, 0), balance.onHand)
      }
      const charged = shifts.roundCash(seeded.sales.reduce((sum, s) => sum + s.totalAmount, 0))
      const returned = shifts.roundCash(seeded.sales.reduce((sum, s) => sum + s.refunds.reduce((r, refund) => r + refund.totalRefunded, 0), 0))
      assert.equal(all.totals.net, shifts.roundCash(charged - returned))
      assert.equal(shifts.roundCash(all.categories.reduce((sum, c) => sum + c.revenue, 0)), all.totals.net)
      assert.deepEqual(dateRange('7days', 'Africa/Accra', undefined, now), { start: '2026-11-26', end: '2026-12-02' })
      assert.equal(reporting.businessDate(new Date('2026-12-02T00:30:00Z'), 'America/Los_Angeles'), '2026-12-01')
      assert.equal(reporting.csvText([['name', 'A, B', 'quoted "name"']]), '"name","A, B","quoted ""name"""')
    })
  } finally { await server.close() }
})
