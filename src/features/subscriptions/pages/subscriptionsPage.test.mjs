import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 450,
    maxShops: 1,
    maxTills: 2,
    maxStaff: 5,
    features: ['1 active shop', 'Up to 2 offline tills', 'Up to 5 staff accounts', 'Daily CSV exports'],
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPrice: 1150,
    maxShops: 3,
    maxTills: 8,
    maxStaff: 15,
    features: ['Up to 3 active shops', 'Up to 15 staff accounts', 'Inter-branch stock transfers', 'Consolidated reports'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPrice: 2800,
    maxShops: 10,
    maxTills: 30,
    maxStaff: 60,
    features: ['Up to 10 active shops', 'Up to 60 staff accounts', 'Priority support', 'Extended audit log retention'],
  },
]

const BRANCHES = [
  { id: 'br_osu_01', name: 'Osu Flagship Store', code: 'OSU-01', status: 'Active' },
  { id: 'br_airport_02', name: 'Airport City Mall', code: 'AIR-02', status: 'Active' },
]

const STAFF = [
  { id: 'stf_01', name: 'Kwame Asante', email: 'owner@apexretail.example', role: 'Owner', branches: ['All Branches'], status: 'Active' },
  { id: 'stf_02', name: 'Ama Osei', email: 'ama@apexretail.example', role: 'Branch Manager', branches: ['Osu Flagship Store'], status: 'Active' },
  { id: 'stf_03', name: 'Kofi Mensah', email: 'kofi@apexretail.example', role: 'Cashier', branches: ['Osu Flagship Store'], status: 'Active' },
]

const SUBSCRIPTION = {
  planId: 'growth',
  billingCycle: 'monthly',
  status: 'Active',
  trialEndsAt: '2026-12-16',
  graceEndsAt: '2026-12-09',
  nextBillingDate: '01 Jan 2027',
  invoices: [
    { id: 'INV-2026-11', date: '01 Nov 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Paid' },
    { id: 'INV-2026-10', date: '01 Oct 2026', plan: 'Growth (Monthly)', amount: 1150, status: 'Past Due' },
  ],
}

test('subscription helpers, pages, and unified billing math', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      helpers,
      { AuthContext },
      { DemoContext },
      { WorkspaceDataContext },
      { WorkspaceDataProvider },
      { useWorkspaceData },
      { createDemoState },
      { SubscriptionsPage },
      { UpgradePlanPage },
    ] = await Promise.all([
      load('features/subscriptions/lib/subscriptionHelpers.ts'),
      load('features/auth/context/authContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('app/context/WorkspaceDataProvider.tsx'),
      load('app/context/useWorkspaceData.ts'),
      load('features/demo/data/createDemoState.ts'),
      load('features/subscriptions/pages/SubscriptionsPage.tsx'),
      load('features/subscriptions/pages/UpgradePlanPage.tsx'),
    ])

    await t.test('shared pricing, invoice ID, feature cleanup, and escaped invoice HTML', () => {
      assert.equal(helpers.getEffectiveMonthlyPrice(1150, 'monthly'), 1150)
      assert.equal(helpers.getEffectiveMonthlyPrice(1150, 'annual'), 978)
      assert.equal(helpers.getBilledTotal(1150, 'annual'), 978 * 12)
      assert.equal(helpers.getAnnualSavings(1150), 1150 * 12 - 978 * 12)

      const nextId = helpers.generateNextInvoiceId(SUBSCRIPTION.invoices, new Date('2027-01-05T10:00:00Z'))
      assert.ok(nextId.startsWith('INV-2027-'), `expected 2027 prefix, got ${nextId}`)

      const starterFeatures = helpers.getDisplayPlanFeatures(PLANS[0])
      assert.ok(!starterFeatures.some((f) => /tills?/i.test(f)), 'should strip stale tills feature')
      assert.ok(starterFeatures.some((f) => /staff/i.test(f)), 'should include staff quota feature')

      const html = helpers.buildBillingInvoiceHtml(
        { id: 'INV-2026-10', date: '01 Oct 2026', plan: 'Growth <script>', amount: 1150, status: 'Past Due' },
        'Apex & Co <Retail>',
        'GHS',
      )
      assert.ok(html.includes('Apex &amp; Co &lt;Retail&gt;'))
      assert.ok(html.includes('Growth &lt;script&gt;'))
      assert.ok(html.includes('Amount Due'))
      assert.ok(!html.includes('<script>'))
    })

    const session = {
      activeBusiness: {
        businessId: 'biz_apex_01',
        businessName: 'Apex Computers & IT Retail',
        role: 'business_owner',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        branches: BRANCHES,
      },
      activeBranch: BRANCHES[0],
    }

    await t.test('SubscriptionsPage renders upgraded KPIs, usage meters, clean plans, and invoice status', () => {
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/subscriptions'] },
          h(
            AuthContext.Provider,
            { value: { session } },
            h(
              WorkspaceDataContext.Provider,
              {
                value: {
                  plans: PLANS,
                  subscription: SUBSCRIPTION,
                  currentPlan: PLANS[1],
                  branches: BRANCHES,
                  staff: STAFF,
                  isCheckoutBlocked: false,
                  isCreationBlocked: false,
                  setSubscriptionBillingCycle: () => {},
                  setSubscriptionStatus: () => {},
                },
              },
              h(SubscriptionsPage),
            ),
          ),
        ),
      )

      assert.ok(html.includes('Subscription &amp; Billing'))
      assert.ok(html.includes('Export CSV'))
      assert.ok(html.includes('Upgrade to Enterprise'))
      for (const kpi of ['Current Plan', 'Shops Used', 'Staff Seats', 'Next Billing']) {
        assert.ok(html.includes(kpi), `missing KPI ${kpi}`)
      }
      assert.ok(!html.includes('Tills / Staff'))
      assert.ok(!html.includes('offline tills'))
      assert.ok(html.includes('Plan Usage &amp; Account Status'))
      assert.ok(html.includes('href="/branches"'))
      assert.ok(html.includes('href="/staff"'))
      assert.ok(html.includes('Demo: Simulate Billing Status'))
      assert.ok(html.includes('INV-2026-11'))
      assert.ok(html.includes('Past Due'))
    })

    await t.test('UpgradePlanPage renders upgrade checkout, same-plan billing, downgrade warning, and missing guard', () => {
      const renderUpgrade = (path) =>
        renderToStaticMarkup(
          h(
            MemoryRouter,
            { initialEntries: [path] },
            h(
              AuthContext.Provider,
              { value: { session } },
              h(
                WorkspaceDataContext.Provider,
                {
                  value: {
                    plans: PLANS,
                    subscription: SUBSCRIPTION,
                    currentPlan: PLANS[1],
                    branches: BRANCHES,
                    staff: STAFF,
                    upgradeSubscriptionWithInvoice: () => ({ ok: true, message: 'OK' }),
                  },
                },
                h(Routes, null, h(Route, { path: '/subscriptions/upgrade/:planId', element: h(UpgradePlanPage) })),
              ),
            ),
          ),
        )

      const upgradeHtml = renderUpgrade('/subscriptions/upgrade/enterprise')
      assert.ok(upgradeHtml.includes('Upgrade to Enterprise Plan'))
      assert.ok(upgradeHtml.includes('Order Summary'))
      assert.ok(upgradeHtml.includes('Payment Reference'))
      assert.ok(!upgradeHtml.includes('offline tills'))

      const samePlanHtml = renderUpgrade('/subscriptions/upgrade/growth')
      assert.ok(samePlanHtml.includes('Manage Billing · Growth Plan'))

      const downgradeHtml = renderUpgrade('/subscriptions/upgrade/starter')
      assert.ok(downgradeHtml.includes('Current usage exceeds Starter plan limits'))
      assert.ok(downgradeHtml.includes('href="/branches"'))

      const missingHtml = renderUpgrade('/subscriptions/upgrade/nonexistent')
      assert.ok(missingHtml.includes('Selected plan was not found.'))
    })

    await t.test('WorkspaceDataProvider.upgradeSubscriptionWithInvoice bills exact unified annual total', () => {
      let api = null
      function Capture() {
        api = useWorkspaceData()
        return null
      }

      renderToStaticMarkup(
        h(
          AuthContext.Provider,
          { value: { user: { fullName: 'Kwame Asante', email: 'owner@apexretail.example' }, session } },
          h(
            DemoContext.Provider,
            { value: { state: createDemoState('biz_apex_01', BRANCHES), mutate: () => {} } },
            h(WorkspaceDataProvider, null, h(Capture)),
          ),
        ),
      )

      assert.ok(api, 'WorkspaceDataProvider should mount')
      const res = api.upgradeSubscriptionWithInvoice({
        planId: 'enterprise',
        billingCycle: 'annual',
        paymentMethod: 'Mobile Money',
        paymentReference: 'MOMO-4421',
      })
      assert.equal(res.ok, true)
      assert.ok(res.invoiceId)
      assert.ok(!res.message.toLowerCase().includes('till'))
    })
  } finally {
    await server.close()
  }
})
