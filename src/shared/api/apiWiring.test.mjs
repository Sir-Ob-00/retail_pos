import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

// Checks that the API modules added for the remaining Swagger endpoints send the method,
// path, headers and body the backend documents. `fetch` is stubbed; nothing leaves the process.
test('new endpoint clients match the backend contract', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previousFetch = globalThis.fetch
  const calls = []
  let nextResponse = { data: {} }
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, headers: init.headers || {}, body: init.body })
    return new Response(JSON.stringify(nextResponse), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const last = () => calls.at(-1)
  const json = (call) => (call.body ? JSON.parse(call.body) : undefined)

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [customers, suppliers, expenses, terminals, security, system, announcements, users, platformSystem, catalogue, dashboard, billing, operators] =
      await Promise.all([
        load('features/customers/api/customersApi.ts'),
        load('features/suppliers/api/suppliersApi.ts'),
        load('features/expenses/api/expensesApi.ts'),
        load('features/platform/api/platformTerminalsApi.ts'),
        load('features/platform/api/platformSecurityApi.ts'),
        load('shared/api/systemApi.ts'),
        load('features/platform/api/platformAnnouncementsApi.ts'),
        load('features/platform/api/platformUsersApi.ts'),
        load('features/platform/api/platformSystemApi.ts'),
        load('features/catalogue/api/catalogueApi.ts'),
        load('features/home/api/dashboardApi.ts'),
        load('features/platform/api/platformBillingApi.ts'),
        load('features/platform/api/platformOperatorsApi.ts'),
      ])

    await t.test('customers: cursor list, optimistic update and archive with a reason', async () => {
      nextResponse = { data: [{ id: 'c1' }], meta: { nextCursor: 'n2', hasMore: true } }
      const page = await customers.listCustomers('tok', 'biz', { search: 'ama', status: 'active', limit: 500 })
      assert.equal(last().url, '/api/v1/businesses/biz/customers?search=ama&status=active&limit=100')
      assert.equal(last().headers.Authorization, 'Bearer tok')
      assert.deepEqual(page, { items: [{ id: 'c1' }], nextCursor: 'n2', hasMore: true })

      nextResponse = { data: { id: 'c1' } }
      await customers.updateCustomer('tok', 'biz', 'c1', 4, { name: 'Ama' })
      assert.equal(last().method, 'PATCH')
      assert.equal(last().headers['If-Match'], '4')

      await customers.archiveCustomer('tok', 'biz', 'c1', '  moved away ')
      assert.equal(last().url, '/api/v1/businesses/biz/customers/c1/archive')
      assert.deepEqual(json(last()), { reason: 'moved away' })
    })

    await t.test('suppliers: payments carry an idempotency key; delete uses DELETE', async () => {
      nextResponse = { data: { id: 's1' } }
      await suppliers.recordSupplierPayment('tok', 'biz', 's1', { amountMinor: 1250, method: 'cash' }, 'key-1')
      assert.equal(last().url, '/api/v1/businesses/biz/suppliers/s1/payments')
      assert.equal(last().method, 'POST')
      assert.equal(last().headers['Idempotency-Key'], 'key-1')
      assert.equal(json(last()).amountMinor, 1250)
      await suppliers.deleteSupplier('tok', 'biz', 's1')
      assert.equal(last().method, 'DELETE')
    })

    await t.test('expenses: delete passes the reason as a query parameter', async () => {
      await expenses.deleteExpense('tok', 'biz', 'e1', 'duplicate entry')
      assert.equal(last().method, 'DELETE')
      assert.equal(last().url, '/api/v1/businesses/biz/expenses/e1?reason=duplicate+entry')
    })

    await t.test('category image uses multipart form data', async () => {
      await catalogue.setCategoryImage('tok', 'biz', 'cat1', new File([new Uint8Array([1, 2])], 'c.jpg', { type: 'image/jpeg' }))
      assert.equal(last().url, '/api/v1/businesses/biz/categories/cat1/image')
      assert.ok(last().body instanceof FormData)
      assert.equal(last().headers['Content-Type'], undefined)
      await catalogue.removeCategoryImage('tok', 'biz', 'cat1')
      assert.equal(last().method, 'DELETE')
    })

    await t.test('dashboard activity sends tab, branch and limit', async () => {
      nextResponse = { data: [], meta: { hasMore: false } }
      await dashboard.getBusinessDashboardActivity('tok', 'biz', { tab: 'low_stock', branchId: 'br1', limit: 10 })
      assert.equal(last().url, '/api/v1/businesses/biz/dashboard/activity?tab=low_stock&branchId=br1&limit=10')
    })

    await t.test('super admin: terminals, alerts, announcements, users, settings, limits and operators', async () => {
      nextResponse = { data: {} }
      await terminals.revokeTerminal('tok', 't1', 'stolen till')
      assert.equal(last().url, '/api/v1/superadmin/terminals/t1/revoke')
      assert.deepEqual(json(last()), { reason: 'stolen till' })

      await security.updateSecurityAlert('tok', 'a1', 3, { status: 'resolved', note: 'ok' })
      assert.equal(last().method, 'PATCH')
      assert.equal(last().headers['If-Match'], '3')

      await announcements.publishAnnouncement('tok', 'an1', 2)
      assert.equal(last().url, '/api/v1/superadmin/announcements/an1/publish')
      assert.equal(last().headers['If-Match'], '2')

      await users.togglePlatformUserStatus('tok', 'u1', 'fraud review')
      assert.equal(last().url, '/api/v1/superadmin/users/u1/toggle-status')

      await platformSystem.updateGlobalPosConfig('tok', 7, { reason: 'policy', posCheckout: { idleLockMinutes: 5 } })
      assert.equal(last().url, '/api/v1/superadmin/global-pos-config')
      assert.equal(last().headers['If-Match'], '7')
      assert.deepEqual(json(last()), { reason: 'policy', posCheckout: { idleLockMinutes: 5 } })

      await billing.changeBusinessEntitlements('tok', 'biz', { limits: { branches: 5, staff: null }, reason: 'agreed' })
      assert.equal(last().url, '/api/v1/superadmin/businesses/biz/entitlement-changes')
      assert.deepEqual(json(last()), { limits: { branches: 5, staff: null }, reason: 'agreed' })

      await operators.updatePlatformOperator('tok', 'op1', 9, { fullName: ' Kofi ', phone: '' })
      assert.equal(last().method, 'PATCH')
      assert.equal(last().headers['If-Match'], '9')
      assert.deepEqual(json(last()), { fullName: 'Kofi', phone: null })
    })

    await t.test('client config is public (no Authorization header)', async () => {
      nextResponse = { data: { maintenanceMessage: null } }
      await system.getClientConfig()
      assert.equal(last().url, '/api/v1/client-config')
      assert.equal(last().headers.Authorization, undefined)
    })
  } finally {
    globalThis.fetch = previousFetch
    await server.close()
  }
})
