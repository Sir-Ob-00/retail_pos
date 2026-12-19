import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('business settings stay isolated per business', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage }
  const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) } }
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [utils, { AuthProvider }, { AuthContext }, { SettingsProvider }, { SettingsContext }] = await Promise.all([
      load('features/settings/context/settingsUtils.ts'), load('features/auth/context/AuthContext.tsx'), load('features/auth/context/authContextDef.ts'), load('features/settings/context/SettingsProvider.tsx'), load('features/settings/context/settingsContextDef.ts'),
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
    let auth, settings
    function Probe() { auth = useContext(AuthContext); settings = useContext(SettingsContext); return null }
    const render = () => renderToStaticMarkup(h(AuthProvider, {}, h(SettingsProvider, {}, h(Probe))))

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
