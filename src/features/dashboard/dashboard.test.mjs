import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('sales dashboard helpers, HomePage workspace, charts, activity ledger, and RoleWorkspace', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      helpers,
      { default: HomePage },
      { DashboardCharts },
      { DashboardActivityTables },
      { RoleWorkspace },
      { AuthContext },
      { DemoContext },
      { SettingsContext },
      { DEFAULT_SYSTEM_SETTINGS },
      { WorkspaceDataContext },
      { createDemoState },
    ] = await Promise.all([
      load('features/dashboard/lib/dashboardHelpers.ts'),
      load('features/home/pages/HomePage.tsx'),
      load('features/dashboard/components/DashboardCharts.tsx'),
      load('features/dashboard/components/DashboardActivityTables.tsx'),
      load('features/demo/pages/RoleWorkspace.tsx'),
      load('features/auth/context/authContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'),
      load('features/settings/context/settingsContextDef.ts'),
      load('features/settings/context/settingsUtils.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/demo/data/createDemoState.ts'),
    ])

    await t.test('helpers match canonical branches, fill multi-day trend gaps, and export expenses + net profit', () => {
      assert.equal(helpers.matchesCanonicalBranch('br_osu_01', 'br_osu'), true)
      assert.equal(helpers.matchesCanonicalBranch('br_osu_01', 'all'), true)
      assert.equal(helpers.matchesCanonicalBranch('br_airport_02', 'br_osu'), false)

      assert.equal(helpers.formatDateRangeSummary('2026-12-06', '2026-12-06'), '06 Dec 2026')
      assert.equal(helpers.formatDateRangeSummary('2026-11-30', '2026-12-06'), '30 Nov – 06 Dec 2026')

      const emptyTrend = helpers.buildSalesTrendSeries(
        {
          sales: [],
          refunds: [],
          range: { start: '2026-12-01', end: '2026-12-03' },
          timezone: 'Africa/Accra',
        },
        false,
      )
      assert.deepEqual(emptyTrend, [])

      const trend = helpers.buildSalesTrendSeries(
        {
          sales: [
            { date: '2026-12-01', time: '10:00 AM', totalAmount: 500 },
            { date: '2026-12-03', time: '02:00 PM', totalAmount: 900 },
          ],
          refunds: [],
          range: { start: '2026-12-01', end: '2026-12-03' },
          timezone: 'Africa/Accra',
        },
        false,
      )
      assert.equal(trend.length, 3, 'missing zero-sale middle day should be filled')
      assert.equal(trend[0].revenue, 500)
      assert.equal(trend[1].revenue, 0)
      assert.equal(trend[2].revenue, 900)

      const exportRows = helpers.buildDashboardExportRows(
        {
          currency: 'GHS',
          timezone: 'Africa/Accra',
          range: { start: '2026-12-01', end: '2026-12-03' },
          days: [
            { date: '2026-12-01', branch: 'Osu Flagship', gross: 600, discount: 0, tax: 78, refunds: 0, net: 600 },
          ],
        },
        [{ id: 'exp_1', branchId: 'br_osu_01', date: '2026-12-01', amount: 150 }],
        'br_osu',
      )
      assert.equal(exportRows.length, 2)
      assert.equal(exportRows[0][7], 'Expenses')
      assert.equal(exportRows[0][8], 'Net Operating Result')
      assert.equal(exportRows[1][7], '150.00')
      assert.equal(exportRows[1][8], '450.00')
    })

    const sessionBranches = [
      { id: 'br_osu', name: 'Osu Flagship Store', code: 'OSU-01', isHeadquarters: true },
    ]
    const demoState = createDemoState('biz_apex_01', sessionBranches)
    const wsBranches = [
      { id: 'br_osu_01', name: 'Osu Flagship Store', code: 'OSU-01', status: 'Active', isHeadquarters: true },
      { id: 'br_kumasi_04', name: 'Kumasi Adum Showroom', code: 'KUM-04', status: 'Active', isHeadquarters: false },
      { id: 'br_old_99', name: 'Closed Pop-Up', code: 'OLD-99', status: 'Archived', isHeadquarters: false },
    ]
    const ownerSession = {
      user: { id: 'u1', fullName: 'Kwame Mensah', email: 'owner@retailpos.gh', memberships: [] },
      activeBusiness: {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retail',
        role: 'business_owner',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        branches: sessionBranches,
      },
      activeBranch: sessionBranches[0],
    }

    await t.test('HomePage renders Sales Dashboard header, live active shops, attention strip, KPIs, and charts', () => {
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/dashboard'] },
          h(
            AuthContext.Provider,
            { value: { session: ownerSession, user: ownerSession.user } },
            h(
              SettingsContext.Provider,
              { value: { settings: DEFAULT_SYSTEM_SETTINGS } },
              h(
                DemoContext.Provider,
                { value: { state: demoState, mutate: () => {} } },
                h(
                  WorkspaceDataContext.Provider,
                  {
                    value: {
                      branches: wsBranches,
                      deliveries: [],
                      expenses: [],
                      customers: [],
                      exceptions: [{ id: 'EXC-1', status: 'Open', branchId: 'br_osu_01' }],
                    },
                  },
                  h(HomePage),
                ),
              ),
            ),
          ),
        ),
      )

      assert.ok(html.includes('Sales Dashboard'))
      assert.ok(html.includes('Kumasi Adum Showroom'), 'live active workspace branch should appear')
      assert.ok(!html.includes('Closed Pop-Up'), 'archived branch should be excluded')
      assert.ok(html.includes('Needs Attention:'))
      assert.ok(html.includes('Review Exceptions'))
      assert.ok(html.includes('Top Products'))
      assert.ok(html.includes('Branches Performance'))
      assert.ok(html.includes('Expenses vs. Sales'))
      assert.ok(html.includes('role="tablist"'))
      assert.ok(!html.includes('Shift &amp; Till'))
    })

    await t.test('DashboardCharts uses Top Products (Revenue | Units) without duplicate Shops toggle', () => {
      const mockReport = {
        currency: 'GHS',
        timezone: 'Africa/Accra',
        range: { start: '2026-12-01', end: '2026-12-06' },
        sales: [],
        refunds: [],
        days: [],
        categories: [],
        totals: { gross: 0, discount: 0, tax: 0, refunds: 0, net: 0 },
        previous: { sales: [], totals: { gross: 0, discount: 0, tax: 0, refunds: 0, net: 0 } },
        state: demoState,
      }

      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            AuthContext.Provider,
            { value: { session: ownerSession, user: ownerSession.user } },
            h(
              WorkspaceDataContext.Provider,
              { value: { branches: wsBranches, expenses: [] } },
              h(DashboardCharts, {
                currency: 'GHS',
                selectedBranchId: 'all',
                datePreset: '7days',
                report: mockReport,
              }),
            ),
          ),
        ),
      )

      assert.ok(html.includes('Top Products'))
      assert.ok(html.includes('Units'))
      assert.ok(!html.includes('Sales by Shop'))
      assert.ok(html.includes('No sales recorded for the selected period.'))

      const tableHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            WorkspaceDataContext.Provider,
            { value: { customers: [] } },
            h(DashboardActivityTables, {
              currency: 'GHS',
              selectedBranchId: 'all',
              report: mockReport,
            }),
          ),
        ),
      )
      assert.ok(tableHtml.includes('role="tablist"'))
      assert.ok(tableHtml.includes('Search receipt, customer, cashier...'))
    })

    await t.test('RoleWorkspace renders tailored links for sales_person without stale approvals copy', () => {
      const salesSession = {
        ...ownerSession,
        activeBusiness: { ...ownerSession.activeBusiness, role: 'sales_person' },
      }
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            AuthContext.Provider,
            { value: { session: salesSession, user: ownerSession.user } },
            h(DemoContext.Provider, { value: { state: demoState } }, h(RoleWorkspace)),
          ),
        ),
      )
      assert.ok(html.includes('Sales Person Workspace'))
      assert.ok(html.includes('href="/customers"'))
      assert.ok(!html.includes('refund approval'))
    })

    await t.test('Cashier demo login and Cashier /dashboard access are removed while Cashier remains a staff role', async () => {
      const [{ LoginPage }, { canVisit, landingPath }, { STAFF_ROLES }] = await Promise.all([
        load('features/auth/pages/LoginPage.tsx'),
        load('features/auth/lib/permissions.ts'),
        load('features/staff/lib/staffHelpers.ts'),
      ])
      assert.equal(canVisit('cashier', '/dashboard'), false)
      assert.equal(canVisit('cashier', '/pos'), true)
      assert.equal(landingPath('cashier'), '/pos')
      assert.ok(STAFF_ROLES.some((r) => r.value === 'Cashier'))

      const loginHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            AuthContext.Provider,
            { value: { login: async () => ({ success: true }), isLoading: false } },
            h(LoginPage),
          ),
        ),
      )
      assert.ok(loginHtml.includes('Super Admin'))
      assert.ok(loginHtml.includes('Business Owner'))
      assert.ok(loginHtml.includes('Sales Person'))
      assert.ok(!loginHtml.includes('Osu checkout'))
    })
  } finally {
    await server.close()
  }
})
