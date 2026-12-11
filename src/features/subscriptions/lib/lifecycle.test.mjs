import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('subscription lifecycle and entitlement enforcement', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const originalWindow = globalThis.window
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const policy = await load('features/subscriptions/lib/lifecycle.ts')
    const now = Date.parse('2026-12-03T12:00:00Z')
    const base = { planId: 'growth', status: 'Active', billingCycle: 'monthly', trialEndsAt: new Date(now).toISOString(), graceEndsAt: new Date(now + 1000).toISOString(), invoices: [] }

    await t.test('all six states have the expected checkout and expansion behavior', () => {
      for (const status of ['Trial', 'Active', 'Past Due', 'Grace Period', 'Suspended', 'Cancelled']) {
        assert.equal(policy.checkoutBlocked(status), ['Suspended', 'Cancelled'].includes(status), status)
        assert.equal(policy.expansionBlocked(status), !['Trial', 'Active'].includes(status), status)
      }
    })
    await t.test('deadlines transition at the boundary, including after a long offline period', () => {
      assert.equal(policy.advanceSubscription({ ...base, status: 'Trial' }, now - 1).status, 'Trial')
      const pastDue = policy.advanceSubscription({ ...base, status: 'Trial' }, now)
      assert.equal(pastDue.status, 'Past Due')
      assert.equal(Date.parse(pastDue.graceEndsAt), now + 7 * 86400000)
      assert.equal(policy.advanceSubscription(pastDue, now + 7 * 86400000).status, 'Suspended')
      assert.equal(policy.advanceSubscription({ ...base, status: 'Trial' }, now + 30 * 86400000).status, 'Suspended')
      for (const status of ['Past Due', 'Grace Period']) assert.equal(policy.advanceSubscription({ ...base, status }, now + 1000).status, 'Suspended')
      assert.equal(policy.advanceSubscription(base, now + 30 * 86400000), base)
      assert.equal(Date.parse(policy.selectSubscriptionStatus(base, 'Trial', '', now).trialEndsAt), now + 14 * 86400000)
      assert.equal(Date.parse(policy.selectSubscriptionStatus(base, 'Grace Period', '', now).graceEndsAt), now + 7 * 86400000)
    })

    const [{ AuthContext }, { DemoContext }, { WorkspaceDataProvider }, { useWorkspaceData }, { createDemoState }] = await Promise.all([
      load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'),
      load('app/context/WorkspaceDataProvider.tsx'), load('app/context/useWorkspaceData.ts'), load('features/demo/data/createDemoState.ts'),
    ])
    const branches = [{ id: 'br_osu', name: 'Shop A', code: 'OSU-01', status: 'Active' }]
    const session = { activeBusiness: { businessId: 'biz_apex_01', role: 'business_owner', currency: 'GHS', branches }, activeBranch: branches[0] }
    const capture = (fixture = {}) => {
      globalThis.window = { localStorage: { getItem: () => JSON.stringify(fixture) } }
      let api
      function Consumer() { api = useWorkspaceData(); return null }
      renderToStaticMarkup(h(AuthContext.Provider, { value: { session } }, h(DemoContext.Provider, { value: { state: createDemoState('biz_apex_01', branches), mutate: () => {} } }, h(WorkspaceDataProvider, {}, h(Consumer)))))
      return api
    }
    const active = { ...base, trialEndsAt: '2099-01-01T00:00:00Z', graceEndsAt: '2099-01-01T00:00:00Z' }

    await t.test('creation, restoration, resend and reactivation reject restricted states in the real provider', () => {
      for (const status of ['Past Due', 'Grace Period', 'Suspended', 'Cancelled']) {
        const api = capture({ subscription: { ...active, status }, tills: [{ id: 'revoked', status: 'Revoked' }], staff: [{ id: 'revoked', branches: [], role: 'Cashier', status: 'Revoked' }, { id: 'expired', status: 'Expired' }] })
        assert.equal(api.isCheckoutBlocked, ['Suspended', 'Cancelled'].includes(status))
        assert.equal(api.isCreationBlocked, true)
        for (const action of [() => api.addBranch({}), () => api.enrolTill({}), () => api.inviteStaff({}), () => api.toggleRevokeTill('revoked'), () => api.toggleRevokeStaff('revoked'), () => api.resendStaffInvite('expired')]) assert.throws(action, /Subscription is/)
        assert.equal(api.toggleArchiveBranch('br_eastlegon_03').ok, false)
      }
    })
    await t.test('restored seats and expired resends cannot bypass caps; pending resend retains its reserved seat', () => {
      const staff = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, branches: [], role: 'Cashier', status: i === 0 ? 'Invited' : 'Active', expiresAt: '2099-01-01T00:00:00Z' }))
      const api = capture({ subscription: { ...active, planId: 'starter' }, branches, staff: [...staff, { id: 'revoked', branches: [], role: 'Cashier', status: 'Revoked' }, { id: 'expired', status: 'Expired' }], tills: [{ id: 'a', status: 'Online' }, { id: 'b', status: 'Offline' }, { id: 'revoked', status: 'Revoked' }] })
      for (const action of [() => api.addBranch({}), () => api.enrolTill({}), () => api.inviteStaff({}), () => api.toggleRevokeTill('revoked'), () => api.toggleRevokeStaff('revoked'), () => api.resendStaffInvite('expired')]) assert.throws(action, /Plan limit reached/)
      assert.doesNotThrow(() => api.resendStaffInvite('s0'))
    })
    await t.test('owner and operator plan changes reject over-cap usage; reload advances expired grace', () => {
      const api = capture()
      assert.equal(api.setSubscriptionPlan('starter').ok, false)
      assert.throws(() => api.updatePlatformBusiness('biz_apex_01', { planId: 'starter' }, 'test'), /Cannot switch/)
      const plan = api.plans.find((p) => p.id === 'starter')
      for (const usage of [{ shops: 2, tills: 0, staff: 0 }, { shops: 1, tills: 3, staff: 0 }, { shops: 1, tills: 1, staff: 6 }]) assert.ok(policy.planLimitError(plan, usage))
      assert.equal(capture({ subscription: { ...base, status: 'Grace Period', graceEndsAt: '2000-01-01' } }).isCheckoutBlocked, true)
    })
    await t.test('sale and shift actions reject suspended, cancelled and expired-grace checkout before mutation', async () => {
      const [{ SalesProvider }, { SalesContext }, { SettingsContext }, { DEFAULT_SYSTEM_SETTINGS }, { WorkspaceDataContext }] = await Promise.all([
        load('features/sales/context/SalesProvider.tsx'), load('features/sales/context/salesContextDef.ts'),
        load('features/settings/context/settingsContextDef.ts'), load('features/settings/context/settingsUtils.ts'), load('app/context/workspaceDataDef.ts'),
      ])
      for (const subscription of [{ ...active, status: 'Suspended' }, { ...active, status: 'Cancelled' }, { ...active, status: 'Grace Period', graceEndsAt: '2000-01-01' }]) {
        let sales
        function Consumer() { sales = useContext(SalesContext); return null }
        renderToStaticMarkup(h(AuthContext.Provider, { value: { session, user: { id: 'owner', fullName: 'Owner' } } },
          h(DemoContext.Provider, { value: { state: createDemoState('biz_apex_01', branches), mutate: () => assert.fail('Blocked checkout must not mutate') } },
            h(SettingsContext.Provider, { value: { settings: DEFAULT_SYSTEM_SETTINGS } },
              h(WorkspaceDataContext.Provider, { value: { subscription, isCheckoutBlocked: policy.checkoutBlocked(subscription.status), logAudit: () => {} } },
                h(SalesProvider, {}, h(Consumer)))))))
        assert.throws(() => sales.addSale({}), /Checkout is blocked/)
        assert.throws(() => sales.openCashierShift(0), /Checkout is blocked/)
      }
    })
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
    await server.close()
  }
})
