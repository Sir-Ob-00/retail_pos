import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('operational exports preserve scoped financial and stock records', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const io = await server.ssrLoadModule('/src/shared/lib/operationalExports.ts')
    const { reportData, csvText } = await server.ssrLoadModule('/src/features/demo/lib/reporting.ts')
    const { parseCsvText } = await server.ssrLoadModule('/src/shared/lib/exportUtils.ts')
    const sale = { id: 'REC-1', branchId: 'a', branchName: 'Shop A', postedAt: '2026-12-01T23:30:00Z', date: '2026-12-01', tillCode: 'A1', shiftId: 'shift', cashierName: 'Owner', tender: 'Cash', totalAmount: 20, amountTendered: 50, changeGiven: 30, discountAmount: 0, taxAmount: 0, status: 'Partially Refunded', syncState: 'review', lines: [], refunds: [{ id: 'RF-1', refundedAt: '2026-12-03T12:00:00Z', totalRefunded: 5, actorName: 'Manager', reason: 'Return, "damaged"', disposition: 'damaged', items: [{ sku: 'SKU', quantity: 1 }] }] }
    const state = { sales: [sale, { ...sale, id: 'OTHER', branchId: 'b' }], shifts: [], products: [] }
    const report = reportData(state, { start: '2026-12-03', end: '2026-12-03' }, 'a')
    assert.equal(io.paymentExportRows(report.sales, 'GHS').length, 1)
    const refunds = io.refundExportRows(report.refunds, 'GHS')
    assert.equal(refunds.length, 2)
    assert.equal(refunds[1][0], 'RF-1')
    assert.equal(refunds[1][8], 5)
    assert.deepEqual(parseCsvText(csvText(refunds))[1], refunds[1].map(String))
    const payments = io.paymentExportRows([sale], 'GHS', 'Asia/Tokyo')
    assert.equal(payments[1][2], '2026-12-02')
    assert.deepEqual(payments[1].slice(9, 12), [20, 50, 30])
    assert.equal(payments[1].at(-1), 'review')
    const balances = io.balanceExportRows([{ id: 'B', branchName: 'Shop A', sku: 'SKU', productName: 'Box', unit: 'Box', onHand: -2, reorder: 5, revision: 3 }])
    assert.deepEqual(balances[1].slice(4), ['Box', -2, 5, 'Negative', 3])
    const movements = io.movementExportRows([{ ref: 'ADJ-1', time: 'Now', branchName: 'Shop A', sku: 'SKU', productName: 'Box', type: 'Adjusted', qtyChange: -3, balanceAfter: -2, actor: 'Manager', note: 'Broken, returned' }])
    assert.deepEqual(movements[1].slice(6), [-3, -2, 'Manager', 'Broken, returned'])
    for (const rows of [io.paymentExportRows([], 'GHS'), io.refundExportRows([], 'GHS'), io.balanceExportRows([]), io.movementExportRows([])]) assert.equal(rows.length, 1)
  } finally { await server.close() }
})
