import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('platform console access', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const { canVisit } = await server.ssrLoadModule('/src/features/auth/lib/permissions.ts')

    await t.test('only operators can open console and business detail URLs', () => {
      for (const path of ['/platform', '/platform/', '/platform/businesses/biz_apex_01']) {
        assert.equal(canVisit('platform_operator', path), true)
        for (const role of ['business_owner', 'branch_manager', 'stockkeeper', 'cashier', undefined]) {
          assert.equal(canVisit(role, path), false, `${role}: ${path}`)
        }
      }
      assert.equal(canVisit('business_owner', '/subscriptions'), true)
      assert.equal(canVisit('platform_operator', '/platform/unknown'), false)
    })
  } finally {
    await server.close()
  }
})
