import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('business settings stay isolated and drive currency/timezone without rewriting history', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage }
  const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) } }
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [utils, { AuthProvider }, { AuthContext }, { SettingsProvider }, { SettingsContext }, { DemoContext }, { useDemoReport }, { buildReceiptHtml }, { paymentExportRows }, operations, engine, { createDemoState }] = await Promise.all([
      load('features/settings/context/settingsUtils.ts'), load('features/auth/context/AuthContext.tsx'), load('features/auth/context/authContextDef.ts'), load('features/settings/context/SettingsProvider.tsx'), load('features/settings/context/settingsContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'), load('features/demo/context/useDemoReport.ts'), load('features/sales/lib/receiptHtml.ts'), load('shared/lib/operationalExports.ts'), load('features/demo/lib/operations.ts'), load('features/demo/sync/engine.ts'), load('features/demo/data/createDemoState.ts'),
    ])
    const branches = [{ id: 'shop', name: 'Shop', code: 'SHOP-01' }]
    const a = { businessId: 'biz-a', businessName: 'Retail A', currency: 'GHS', timezone: 'Africa/Accra', role: 'business_owner', branches }
    const b = { ...a, businessId: 'biz-b', businessName: 'Retail B', currency: 'EUR', timezone: 'Europe/London' }
    const user = { id: 'owner', email: 'isolated@example.test', fullName: 'Owner', memberships: [a, b] }
    globalThis.localStorage = memory(); globalThis.sessionStorage = memory()
    globalThis.window = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage, dispatchEvent() {} }
    const saveAuth = (business = a) => globalThis.localStorage.setItem('retail_pos_auth_session', JSON.stringify({ user, activeBusiness: business, activeBranch: branches[0], token: 'test' }))
    saveAuth()
    const legacy = { business: { tradingName: 'Legacy A', currency: 'GHS', timezone: 'Africa/Accra' }, receipt: { footerMessage: 'Only A' } }
    globalThis.localStorage.setItem(utils.SETTINGS_STORAGE_KEY, JSON.stringify(legacy))
    let auth, settings, report
    let state = { sales: [], shifts: [], products: [] }
    function Probe() { auth = useContext(AuthContext); settings = useContext(SettingsContext); report = useDemoReport('all', 'all'); return null }
    const render = () => renderToStaticMarkup(h(AuthProvider, {}, h(SettingsProvider, {}, h(DemoContext.Provider, { value: { state } }, h(Probe)))))

    await t.test('legacy settings migrate once; switching, reloading and resetting never copy another business', () => {
      render()
      assert.equal(settings.settings.receipt.footerMessage, 'Only A')
      assert.equal(globalThis.localStorage.getItem(utils.SETTINGS_STORAGE_KEY), JSON.stringify(legacy))
      settings.updateReceiptSettings({ headerTradingName: 'A receipt' })
      settings.updateBusinessSettings({ currency: 'USD', timezone: 'Africa/Nairobi' }) // Both updates in one render survive.
      render()
      assert.equal(auth.session.activeBusiness.currency, 'USD')
      assert.equal(auth.session.activeBusiness.timezone, 'Africa/Nairobi')
      assert.equal(settings.settings.receipt.headerTradingName, 'A receipt')
      assert.equal(report.currency, 'USD')
      assert.equal(report.timezone, 'Africa/Nairobi')
      auth.setActiveTenant(b.businessId)
      render()
      assert.equal(settings.settings.business.tradingName, 'Retail B')
      assert.equal(settings.settings.business.currency, 'EUR')
      assert.equal(settings.settings.receipt.footerMessage, 'Thank you for shopping with us!')
      settings.updateReceiptSettings({ headerTradingName: 'B receipt' })
      render()
      auth.setActiveTenant(a.businessId)
      render()
      assert.equal(settings.settings.receipt.headerTradingName, 'A receipt')
      assert.equal(auth.session.activeBusiness.currency, 'USD')
      settings.resetAllSettingsToDefault()
      render()
      assert.equal(auth.session.activeBusiness.currency, 'GHS')
      assert.equal(utils.getInitialSystemSettings(b).receipt.headerTradingName, 'B receipt')
    })
    await t.test('currency-filtered reports and stored receipts preserve prior amounts; timezone changes business-day grouping', () => {
      const sale = { id: 'historical', currency: 'GHS', branchId: 'shop', branchName: 'Shop', postedAt: '2026-12-03T22:30:00Z', date: '2026-12-03', totalAmount: 100, subtotal: 100, discountAmount: 0, taxAmount: 0, refundedAmount: 0, lines: [], refunds: [], tender: 'Cash', amountTendered: 100, changeGiven: 0, syncState: 'synced', status: 'Confirmed', reprintCount: 0 }
      state = { sales: [sale, { ...sale, id: 'new', currency: 'USD', totalAmount: 25 }], products: [], shifts: [] }
      const before = JSON.stringify(state)
      settings.updateBusinessSettings({ currency: 'USD', timezone: 'Africa/Nairobi' })
      render()
      assert.equal(report.totals.net, 25)
      assert.equal(report.days[0].date, '2026-12-04')
      assert.equal(report.sales[0].id, 'new')
      assert.ok(buildReceiptHtml(sale, 'USD', settings.settings).includes('GHS 100.00'))
      assert.equal(paymentExportRows([sale], 'USD')[1][8], 'GHS')
      assert.equal(JSON.stringify(state), before)
    })
    await t.test('currency changes cannot mix open-shift cash, and offline transactions keep the captured shift currency', () => {
      const actor = { id: 'owner', name: 'Owner', businessId: a.businessId, role: 'business_owner', branchIds: ['shop'], currency: 'GHS', timezone: 'Africa/Accra' }
      const at = '2026-12-03T12:00:00Z'
      let current = createDemoState(a.businessId, branches)
      const product = current.products[0]
      current = { ...current, balances: current.balances.map((row) => row.productId === product.id ? { ...row, onHand: 10 } : row) }
      current = engine.openCheckoutShift(current, { id: 'shift', businessId: a.businessId, branchId: 'shop', branchName: 'Shop', tillCode: 'SHOP-TILL-01', cashierId: actor.id, cashierName: actor.name, currency: 'GHS', timezone: 'Africa/Accra', openedAt: at, openingFloat: 0, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }, actor, at)
      const sale = { id: 'new', saleUuid: 'uuid', currency: 'GHS', businessId: a.businessId, branchId: 'shop', branchName: 'Shop', tillCode: 'SHOP-TILL-01', shiftId: 'shift', date: '2026-12-03', tender: 'Cash', totalAmount: product.price, subtotal: product.price, discountAmount: 0, taxAmount: 0, amountTendered: product.price, changeGiven: 0, lines: [{ id: 'line', productId: product.id, name: product.name, quantity: 1, unitPrice: product.price, taxRatePercent: 0, refundedQty: 0 }], refunds: [], refundedAmount: 0 }
      assert.throws(() => engine.recordCheckout(current, sale, { ...actor, currency: 'USD' }, at), /currency changed/)
      assert.throws(() => operations.postSale(current, { ...sale, currency: 'USD' }, actor), /currency must match/)
      current = engine.changeConnection(current, 'SHOP-TILL-01', 'offline', actor, at)
      current = engine.recordCheckout(current, sale, { ...actor, currency: 'USD' }, at)
      assert.equal(current.sales[0].currency, 'GHS')
      assert.equal(current.outbox.at(-1).payload.sale.currency, 'GHS')
      current = { ...current, sales: current.sales.map((s) => ({ ...s, syncState: 'synced' })), shifts: current.shifts.map((s) => ({ ...s, currency: 'USD' })), tills: current.tills.map((till) => ({ ...till, networkOnline: true, connection: 'online' })) }
      const beforeRefund = JSON.stringify(current)
      assert.throws(() => operations.postRefund(current, current.sales[0].id, { reason: 'Returned item', disposition: 'sellable', items: [{ lineId: 'line', quantity: 1, amount: product.price }], totalRefunded: product.price }, actor, 'REF', at), /original receipt currency/)
      assert.equal(JSON.stringify(current), beforeRefund)

    })
    await t.test('invalid values and failed saves cannot change the active configuration', () => {
      render()
      const original = globalThis.localStorage.getItem(utils.businessSettingsKey(a.businessId))
      settings.updateBusinessSettings({ currency: 'invalid' })
      settings.updateBusinessSettings({ timezone: 'Not/AZone' })
      assert.equal(globalThis.localStorage.getItem(utils.businessSettingsKey(a.businessId)), original)
      const save = globalThis.localStorage.setItem
      globalThis.localStorage.setItem = () => { throw new Error('Storage full') }
      settings.updateBusinessSettings({ currency: 'EUR' })
      globalThis.localStorage.setItem = save
      render()
      assert.equal(auth.session.activeBusiness.currency, 'USD')
      assert.equal(globalThis.localStorage.getItem(utils.businessSettingsKey(a.businessId)), original)
    })
    await t.test('unowned legacy data stays archived and inaccessible to another business', () => {
      const storage = memory()
      storage.setItem(utils.SETTINGS_STORAGE_KEY, JSON.stringify(legacy))
      utils.migrateLegacySettings(storage)
      utils.migrateLegacySettings(storage, b.businessId)
      assert.equal(utils.getInitialSystemSettings(b, storage).business.tradingName, 'Retail B')
      assert.equal(storage.getItem(utils.businessSettingsKey(b.businessId)), null)
      assert.equal(storage.getItem(utils.SETTINGS_STORAGE_KEY), JSON.stringify(legacy))
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value }
    await server.close()
  }
})
