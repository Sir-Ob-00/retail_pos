import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('settings drive receipt printing and persistent inactivity locks', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage }
  const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) } }
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [{ createActivityLock, validateUnlockInput }, { completeSaleWithReceipt }, { DEFAULT_SYSTEM_SETTINGS }, { SessionLock }, { AuthContext }, { SettingsContext }, { AuthProvider }, { ProductFormPage }, { WorkspaceDataContext }] = await Promise.all([
      load('features/auth/lib/activityLock.ts'), load('features/sales/lib/completeSale.ts'), load('features/settings/context/settingsUtils.ts'),
      load('features/auth/components/SessionLock.tsx'), load('features/auth/context/authContextDef.ts'), load('features/settings/context/settingsContextDef.ts'),
      load('features/auth/context/AuthContext.tsx'), load('features/catalogue/pages/ProductFormPage.tsx'), load('app/context/workspaceDataDef.ts'),
    ])
    await t.test('sale commits once before printing; failure never loses or reposts a sale', () => {
      let commits = 0, prints = 0
      const input = { id: 'sale', tender: 'Cash', reprintCount: 0 }
      const posted = { ...input, syncState: 'queued' }
      const commit = () => { commits++; return posted }
      const print = (sale) => { prints++; assert.equal(sale, posted); assert.equal(sale.reprintCount, 0) }
      const settings = structuredClone(DEFAULT_SYSTEM_SETTINGS)
      settings.receipt.autoPrintOnComplete = false
      assert.equal(completeSaleWithReceipt(input, commit, 'GHS', settings, print).printMessage, '')
      assert.equal(prints, 0)
      settings.receipt.autoPrintOnComplete = true
      assert.equal(completeSaleWithReceipt(input, commit, 'GHS', settings, print).sale, posted)
      assert.equal(prints, 1)
      const failedPrint = completeSaleWithReceipt(input, commit, 'GHS', settings, () => { throw new Error('No printer') })
      assert.equal(failedPrint.sale, posted)
      assert.match(failedPrint.printMessage, /Sale saved/)
      assert.equal(commits, 3)
      assert.throws(() => completeSaleWithReceipt(input, () => { throw new Error('Stock changed') }, 'GHS', settings, print), /Stock changed/)
      assert.equal(prints, 1)
    })
    await t.test('activity resets deadlines; expiry, reload, disabled timers and cleanup behave consistently', () => {
      const storage = memory()
      let now = 1000, next = 0
      const timers = new Map()
      const options = { storage, key: 'till', minutes: 1, reason: 'till', now: () => now, schedule: (fn, delay) => { timers.set(++next, { fn, at: now + delay }); return next }, cancel: (id) => timers.delete(id) }
      const lock = createActivityLock(options)
      const stop = lock.start()
      now += 59_000; lock.activity()
      now += 59_000; lock.check()
      assert.equal(lock.getSnapshot(), null)
      now += 1000; lock.activity() // First activity after a sleeping tab locks, rather than extending.
      assert.equal(lock.getSnapshot(), 'till')
      lock.activity()
      assert.equal(createActivityLock(options).getSnapshot(), 'till')
      assert.ok(validateUnlockInput('', '', false))
      assert.ok(validateUnlockInput('secret-pass', '      ', true))
      assert.equal(validateUnlockInput('secret-pass', '123456', true), null)
      lock.unlock()
      assert.equal(lock.getSnapshot(), null)
      assert.equal(createActivityLock(options).getSnapshot(), null)
      stop(); assert.equal(timers.size, 0)
      const disabled = createActivityLock({ ...options, key: 'disabled', minutes: 0 })
      disabled.start(); now += 10_000_000; disabled.check()
      assert.equal(disabled.getSnapshot(), null)
      storage.setItem('expired', JSON.stringify({ lastActivity: now - 60_000, locked: null }))
      assert.equal(createActivityLock({ ...options, key: 'expired', reason: 'session' }).getSnapshot(), 'session')
      assert.equal(createActivityLock({ ...options, key: 'another-business' }).getSnapshot(), null)
      const scheduled = createActivityLock({ ...options, key: 'scheduled' })
      scheduled.start(); now += 60_000
      const due = [...timers.values()].find((timer) => timer.at <= now)
      assert.ok(due); due.fn()
      assert.equal(scheduled.getSnapshot(), 'till')
    })
    await t.test('expired workspace renders an inert preserved page and a credential lock; zero disables till auto-lock', () => {
      const storage = memory()
      globalThis.window = { sessionStorage: storage }
      const session = { token: 'test-token', user: { id: 'user', fullName: 'Owner' }, activeBusiness: { businessId: 'business', role: 'business_owner' } }
      const key = 'retail_pos_activity:user:test-token:business'
      storage.setItem(key, JSON.stringify({ lastActivity: Date.now() - 16 * 60_000, locked: null }))
      const render = (settings, path) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(AuthContext.Provider, { value: { session } }, h(SettingsContext.Provider, { value: { settings } }, h(SessionLock, {}, h('p', {}, 'Saved basket'))))))
      const html = render(DEFAULT_SYSTEM_SETTINGS, '/pos')
      assert.match(html, /Till locked/)
      assert.match(html, /inert=""/)
      assert.match(html, /Saved basket/)
      assert.match(html, /Verification code/)
      assert.ok(!/password123|Frontend demo/i.test(html))
      const disabled = render({ ...DEFAULT_SYSTEM_SETTINGS, posCheckout: { ...DEFAULT_SYSTEM_SETTINGS.posCheckout, idleLockMinutes: 0 } }, '/pos')
      assert.ok(!disabled.includes('Till locked'))
      storage.setItem(key, JSON.stringify({ lastActivity: Date.now() - 61 * 60_000, locked: null }))
      assert.match(render(DEFAULT_SYSTEM_SETTINGS, '/reports'), /Session locked/)
    })
    await t.test('API MFA login responses and session storage rememberMe work with product threshold defaults', async () => {
      globalThis.localStorage = memory(); globalThis.sessionStorage = memory()
      globalThis.window = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage, addEventListener() {}, removeEventListener() {} }
      let auth
      function Probe() { return h(AuthContext.Consumer, {}, (value) => { auth = value; return null }) }
      const managerUser = {
        id: 'usr_mgr',
        email: 'manager@company.example',
        fullName: 'Manager',
        memberships: [{ businessId: 'biz_01', businessName: 'Store', currency: 'GHS', timezone: 'Africa/Accra', role: 'branch_manager', branches: [{ id: 'br_1', name: 'Main', code: 'M-1' }] }],
      }
      const render = (mfaRequired) => {
        const mockApi = {
          login: async () =>
            mfaRequired
              ? { mfaRequired: true, challengeId: 'chg_1', email: managerUser.email, role: 'branch_manager' }
              : { user: managerUser, activeBusiness: managerUser.memberships[0], activeBranch: managerUser.memberships[0].branches[0], token: 'tok_mgr' },
        }
        return renderToStaticMarkup(h(AuthProvider, { api: mockApi }, h(Probe)))
      }
      render(true)
      assert.equal((await auth.login('manager@company.example', 'ValidPass1!')).mfaRequired, true)
      render(false)
      const result = await auth.login('manager@company.example', 'ValidPass1!', false)
      assert.equal(result.success, true)
      assert.equal(result.mfaRequired, undefined)
      assert.ok(globalThis.sessionStorage.getItem('retail_pos_auth_session'))
      const html = renderToStaticMarkup(h(MemoryRouter, {}, h(AuthContext.Provider, { value: { session: { activeBusiness: { branches: [] } } } }, h(SettingsContext.Provider, { value: { settings: { ...DEFAULT_SYSTEM_SETTINGS, inventory: { ...DEFAULT_SYSTEM_SETTINGS.inventory, defaultLowStockThreshold: 37 } } } }, h(WorkspaceDataContext.Provider, { value: { catalogue: [], catalogueCategories: [], productUnits: [] } }, h(ProductFormPage))))))
      assert.match(html, /value="37"/)
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value }
    await server.close()
  }
})
