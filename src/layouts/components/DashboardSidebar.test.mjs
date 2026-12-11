import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('sidebar highlights only the most specific visible navigation link', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [{ default: Sidebar }, { AuthContext }, { WorkspaceDataContext }] = await Promise.all([
      load('layouts/components/DashboardSidebar.tsx'), load('features/auth/context/authContextDef.ts'), load('app/context/workspaceDataDef.ts'),
    ])
    const render = (path, mobile) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] },
      h(AuthContext.Provider, { value: { session: { user: { fullName: 'Admin' }, activeBusiness: { role: 'business_owner', currency: 'GHS' } } } },
        h(WorkspaceDataContext.Provider, { value: { branches: [], planMaxShops: 3, exceptions: [] } },
          h(Sidebar, { isMobileOpen: mobile, onCloseMobile: () => {} })))))
    for (const mobile of [false, true]) {
      for (const [path, expected] of [
        ['/inventory', '/inventory'], ['/inventory/transfers', '/inventory/transfers'],
        ['/inventory/transfers/new', '/inventory/transfers'],
        ['/inventory/counts?entry=COUNT-1', '/inventory/counts'], ['/inventory/counts/', '/inventory/counts'],
        ['/inventory/receive', '/inventory'], ['/inventory/deliveries/GRN-1', '/inventory'],
        ['/catalogue/new', '/catalogue'],
      ]) {
        const selected = [...render(path, mobile).matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map(([tag]) => tag.match(/href="([^"]+)"/)[1])
        assert.deepEqual(selected, Array(mobile ? 2 : 1).fill(expected), `${path}, mobile=${mobile}`)
      }
      assert.ok(!render('/catalogue-extra', mobile).includes('aria-current="page"'))
    }

    const ownerHtml = render('/dashboard', false)
    for (const label of [
      'Main',
      'Catalogue',
      'Inventory',
      'Finance &amp; Insights',
      'Workspace',
      'Point of Sale',
      'Stock Levels',
      'Stock Counts',
      'Subscription',
    ]) {
      assert.ok(ownerHtml.includes(label), `expected sidebar label ${label}`)
    }
    assert.ok(!ownerHtml.includes('/demo/roles'))
    assert.ok(!ownerHtml.includes('/approvals'))
    assert.ok(!ownerHtml.includes('/tills'))
  } finally { await server.close() }
})
