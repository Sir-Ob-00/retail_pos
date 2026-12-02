import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

// Compile the pure ledger without introducing a second app build or test framework.
const source = readFileSync(new URL('./shiftLedger.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } })
const { openShift, recordShiftSale, recordShiftRefund, closeShift, expectedCash, validCash } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const shift = () => ({ id: 'shift-1', businessId: 'business-1', branchId: 'branch-1', branchName: 'Main shop', tillCode: 'MAIN-01', cashierId: 'cashier-1', cashierName: 'Cashier', currency: 'GHS', openedAt: '2026-12-02T09:00:00Z', openingFloat: 100, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 })
const sale = (tender = 'Cash') => ({ shiftId: 'shift-1', businessId: 'business-1', branchId: 'branch-1', tillCode: 'MAIN-01', tender, totalAmount: 40.25, amountTendered: 50, changeGiven: 9.75 })

test('cash sales count the price after change, while non-cash sales stay outside the drawer', () => {
  let ledger = openShift([], shift())
  ledger = recordShiftSale(ledger, sale())
  ledger = recordShiftSale(ledger, sale('Card'))
  ledger = recordShiftSale(ledger, sale('Mobile Money'))
  assert.equal(expectedCash(ledger[0]), 140.25)
  assert.equal(ledger[0].nonCashSales, 80.5)
  assert.equal(ledger[0].saleCount, 3)
})

test('refund cash is charged to the paying shift, keeping a closed original shift unchanged', () => {
  let ledger = recordShiftSale(openShift([], shift()), sale())
  ledger = closeShift(ledger, 'shift-1', 140.25, '', '2026-12-02T12:00:00Z')
  const closed = { ...ledger[0] }
  ledger = openShift(ledger, { ...shift(), id: 'shift-2' })
  ledger = recordShiftRefund(ledger, 'shift-2', 20.25)
  assert.equal(expectedCash(ledger[0]), 79.75)
  assert.deepEqual(ledger[1], closed)
  assert.throws(() => recordShiftRefund(ledger, 'shift-1', 1), /Open a shift/)
})

test('balanced, short, surplus, and zero-cash closes preserve counted amounts and notes', () => {
  for (const counted of [100, 90, 110, 0]) {
    const ledger = closeShift([shift()], 'shift-1', counted, counted === 100 ? '' : 'Count checked', '2026-12-02T12:00:00Z')
    assert.equal(ledger[0].countedCash, counted)
    assert.equal(ledger[0].closedAt, '2026-12-02T12:00:00Z')
    assert.throws(() => closeShift(ledger, 'shift-1', counted, '', ''), /already closed/)
    assert.throws(() => recordShiftSale(ledger, sale()), /Open a shift/)
  }
  assert.throws(() => closeShift([shift()], 'shift-1', 90, '  ', ''), /note/)
})

test('duplicate cashier or till is blocked within a business; businesses remain separate', () => {
  const ledger = [shift()]
  assert.throws(() => openShift(ledger, { ...shift(), id: 'other' }), /Close shift/)
  assert.throws(() => openShift(ledger, { ...shift(), id: 'other', cashierId: 'other' }), /Close shift/)
  assert.throws(() => openShift(ledger, { ...shift(), id: 'other', branchId: 'other', tillCode: 'other' }), /Close shift/)
  assert.equal(openShift(ledger, { ...shift(), id: 'other', businessId: 'other' }).length, 2)
  assert.throws(() => recordShiftSale(ledger, { ...sale(), businessId: 'other' }), /Open a shift/)
  assert.throws(() => recordShiftSale(ledger, { ...sale(), branchId: 'other' }), /Open a shift/)
  assert.throws(() => recordShiftSale(ledger, { ...sale(), tillCode: 'other' }), /Open a shift/)
})

test('invalid currency inputs are rejected and decimal additions reconcile exactly', () => {
  for (const amount of [-1, NaN, Infinity, 1.001, 1000000000]) {
    assert.equal(validCash(amount), false)
    assert.throws(() => openShift([], { ...shift(), openingFloat: amount }))
    assert.throws(() => closeShift([shift()], 'shift-1', amount, 'note', ''))
  }
  assert.equal(validCash(0), true)
  let ledger = openShift([], { ...shift(), openingFloat: 0.1 })
  ledger = recordShiftSale(ledger, { ...sale(), totalAmount: 0.2 })
  assert.equal(expectedCash(ledger[0]), 0.3)
  assert.equal(closeShift(ledger, 'shift-1', 0.3, '', 'now')[0].countedCash, 0.3)
})
