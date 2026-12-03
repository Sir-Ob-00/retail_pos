import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('platform console access and support expiry', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const { canVisit } = await server.ssrLoadModule('/src/features/auth/lib/permissions.ts')
    const { expireSupportSessions } = await server.ssrLoadModule('/src/features/platform/lib/supportAccess.ts')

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

    await t.test('expired persisted grants expire immediately, including at the deadline', () => {
      const now = Date.parse('2026-12-03T12:00:00Z')
      const sessions = [
        { id: 'past', status: 'Active', expiresAt: new Date(now - 1).toISOString() },
        { id: 'due', status: 'Active', expiresAt: new Date(now).toISOString() },
        { id: 'future', status: 'Active', expiresAt: new Date(now + 1000).toISOString() },
        { id: 'revoked', status: 'Revoked', expiresAt: new Date(now - 1).toISOString() },
      ]
      const expired = expireSupportSessions(sessions, now)
      assert.deepEqual(expired.map((s) => s.status), ['Expired', 'Expired', 'Active', 'Revoked'])
      assert.equal(sessions[0].status, 'Active')
      assert.equal(expireSupportSessions(expired, now), expired)
      assert.equal(expireSupportSessions(expired, now + 1000)[2].status, 'Expired')
    })
  } finally {
    await server.close()
  }
})
