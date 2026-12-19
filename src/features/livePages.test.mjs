import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

// Pages that now load from the API render their first (loading) state without mock data,
// and keep their route permissions. Effects do not run during server rendering, so no
// requests are made here; request shapes are covered by src/shared/api/apiWiring.test.mjs.
test('API-backed pages render their loading state and keep route permissions', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [{ AuthContext }, perms] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('features/auth/lib/permissions.ts'),
    ])
    const branches = [{ id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01', status: 'Active' }]
    const owner = {
      token: 'tok',
      user: { id: 'u1', email: 'owner@shop.test', fullName: 'Ama Mensah', memberships: [] },
      activeBusiness: { businessId: 'biz', businessName: 'Apex Retail', role: 'business_owner', currency: 'GHS', branches },
      activeBranch: branches[0],
    }
    const operator = { ...owner, activeBusiness: { ...owner.activeBusiness, role: 'platform_operator', branches: [] } }
    const render = (session, path, pattern, Page) =>
      renderToStaticMarkup(
        h(MemoryRouter, { initialEntries: [path] },
          h(AuthContext.Provider, { value: { session, user: session.user } },
            h(Routes, {}, h(Route, { path: pattern, element: h(Page) })))),
      )

    await t.test('route permissions are unchanged', () => {
      assert.equal(perms.canVisit('cashier', '/expenses'), false)
      assert.equal(perms.canVisit('branch_manager', '/expenses/e1'), true)
      assert.equal(perms.canVisit('business_owner', '/suppliers'), true)
      assert.equal(perms.canVisit('business_owner', '/subscriptions'), true)
      assert.equal(perms.canVisit('business_owner', '/platform/terminals'), false)
      assert.equal(perms.canVisit('platform_operator', '/platform/terminals'), true)
    })

    await t.test('business pages show loading states, never seeded records', async () => {
      const pages = [
        ['features/customers/pages/CustomersPage.tsx', 'CustomersPage', '/customers', '/customers'],
        ['features/suppliers/pages/SuppliersPage.tsx', 'SuppliersPage', '/suppliers', '/suppliers'],
        ['features/expenses/pages/ExpensesPage.tsx', 'ExpensesPage', '/expenses', '/expenses'],
      ]
      for (const [file, name, path, pattern] of pages) {
        const mod = await load(file)
        const html = render(owner, path, pattern, mod[name] || mod.default)
        assert.ok(html.length > 0, `${name} rendered`)
        for (const seeded of ['Nana Yaw Boateng', 'Tema Harbour Shop', 'Total Supplied']) {
          assert.ok(!html.includes(seeded), `${name} must not show seeded "${seeded}"`)
        }
      }
    })

    await t.test('super admin pages render their loading states', async () => {
      const pages = [
        ['features/platform/pages/PlatformTerminalsPage.tsx', 'PlatformTerminalsPage', '/platform/terminals', /Loading terminals/],
        ['features/platform/pages/PlatformAnnouncementsPage.tsx', 'PlatformAnnouncementsPage', '/platform/announcements', /Loading announcements/],
        ['features/platform/pages/PlatformReportsPage.tsx', 'PlatformReportsPage', '/platform/reports', /Loading report/],
      ]
      for (const [file, name, path, expected] of pages) {
        const mod = await load(file)
        assert.match(render(operator, path, path, mod[name] || mod.default), expected, name)
      }
    })
  } finally {
    await server.close()
  }
})
