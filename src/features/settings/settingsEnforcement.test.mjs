import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('settings drive persistent inactivity locks', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage }
  const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) } }
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [{ createActivityLock, validateUnlockInput }, { DEFAULT_SYSTEM_SETTINGS }, { SessionLock }, { AuthContext }, { SettingsContext }, { AuthProvider }, { ProductFormPage }] = await Promise.all([
      load('features/auth/lib/activityLock.ts'), load('features/settings/context/settingsUtils.ts'),
      load('features/auth/components/SessionLock.tsx'), load('features/auth/context/authContextDef.ts'), load('features/settings/context/settingsContextDef.ts'),
      load('features/auth/context/AuthContext.tsx'), load('features/catalogue/pages/ProductFormPage.tsx'),
    ])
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
      assert.ok(validateUnlockInput(''))
      assert.equal(validateUnlockInput('secret-pass'), null)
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
      assert.match(html, /Resume session/)
      assert.ok(!/Verification code|password123|Frontend demo/i.test(html))
      const disabled = render({ ...DEFAULT_SYSTEM_SETTINGS, posCheckout: { ...DEFAULT_SYSTEM_SETTINGS.posCheckout, idleLockMinutes: 0 } }, '/pos')
      assert.ok(!disabled.includes('Till locked'))
      storage.setItem(key, JSON.stringify({ lastActivity: Date.now() - 61 * 60_000, locked: null }))
      assert.match(render(DEFAULT_SYSTEM_SETTINGS, '/reports'), /Session locked/)
    })
    await t.test('API 2-step email OTP login completes session in memory and product defaults use configured threshold', async () => {
      globalThis.localStorage = memory(); globalThis.sessionStorage = memory()
      globalThis.window = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout }
      let auth
      function Probe() { return h(AuthContext.Consumer, {}, (value) => { auth = value; return null }) }
      const mockApi = {
        login: async () => ({
          mfaRequired: true,
          challenge: {
            challengeId: 'chg_mgr_1',
            method: 'email_otp',
            expiresAt: '2099-01-01T00:15:00.000Z',
            maskedEmail: 'm**@company.example',
            resendAvailableAt: '2099-01-01T00:01:00.000Z',
          },
        }),
        verifyChallenge: async () => ({
          user: { id: 'usr_mgr', email: 'manager@company.example', fullName: 'Manager', emailVerified: true, passwordChangeRequired: false, platformRole: null },
          memberships: [{ membershipId: 'mem_1', businessId: 'biz_01', businessName: 'Store', businessStatus: 'active', role: 'branch_manager', branchIds: ['br_1'], capabilities: [] }],
          activeContext: { businessId: 'biz_01', branchId: 'br_1' },
          sessionId: 'sess_1',
          accessToken: 'tok_mgr',
          accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
        }),
      }
      renderToStaticMarkup(h(AuthProvider, { api: mockApi, skipBootstrap: true }, h(Probe)))
      const step1 = await auth.login('manager@company.example', 'ValidPass1!', false)
      assert.equal(step1.success, true)
      assert.equal(step1.otpRequired, true)
      const step2 = await auth.verifyAuthCode('123456')
      assert.equal(step2.success, true)
      assert.equal(step2.role, 'branch_manager')
      assert.equal(globalThis.localStorage.getItem('retail_pos_auth_session'), null)
      const html = renderToStaticMarkup(h(MemoryRouter, {}, h(AuthContext.Provider, { value: { session: { activeBusiness: { branches: [] } } } }, h(SettingsContext.Provider, { value: { settings: { ...DEFAULT_SYSTEM_SETTINGS, inventory: { ...DEFAULT_SYSTEM_SETTINGS.inventory, defaultLowStockThreshold: 37 } } } }, h(ProductFormPage)))))
      assert.match(html, /value="37"/)
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value }
    await server.close()
  }
})
