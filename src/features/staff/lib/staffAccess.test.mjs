import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('staff access, invitation lifecycle and connected onboarding', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const previousStorage = globalThis.localStorage
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const access = await load('features/staff/lib/staffAccess.ts')
    const now = Date.parse('2026-12-03T12:00:00Z')
    const member = { id: 'new-staff', name: 'New Staff', email: 'staff@example.test', role: 'Stockkeeper', branches: ['Osu Flagship Store', 'Airport City Mall'], status: 'Invited', mfaEnabled: false, expiresAt: '2099-12-08T12:00:00Z', business: { businessId: 'existing-business', businessName: 'Existing Retailer', currency: 'GHS', timezone: 'Africa/Accra' } }
    const branches = [
      { id: 'br_osu_01', name: 'Osu Flagship Store', code: 'OSU-01', status: 'Active' },
      { id: 'br_airport_02', name: 'Airport City Mall', code: 'AIR-02', status: 'Active' },
    ]
    await t.test('expiry rejects pending invitations at or after their deadline and accepted/revoked records', () => {
      const due = { ...member, expiresAt: new Date(now).toISOString() }
      assert.equal(access.expireStaffInvites([due], now)[0].status, 'Expired')
      for (const invalid of [due, { ...member, status: 'Revoked' }, { ...member, status: 'Active' }]) assert.throws(() => access.acceptStaffInvitation(invalid, 'Name', now), /expired or unavailable/)
      const accepted = access.acceptStaffInvitation(member, 'Accepted Staff', now)
      assert.equal(accepted.status, 'Active')
      assert.equal(accepted.acceptedAt, new Date(now).toISOString())
      assert.equal(accepted.name, 'Accepted Staff')
    })
    await t.test('saved staff roles, branch edits and revoked status determine subsequent login access', () => {
      let record = { ...member, status: 'Active' }
      globalThis.localStorage = { getItem: () => JSON.stringify({ staff: [record], branches }) }
      let user = access.storedStaffUser(member.email)
      assert.equal(user.memberships[0].businessId, 'existing-business')
      assert.equal(user.memberships[0].role, 'stockkeeper')
      assert.deepEqual(user.memberships[0].branches.map((b) => b.id), ['br_osu', 'br_east_legon'])
      record = { ...record, role: 'Cashier', branches: ['Airport City Mall'] }
      user = access.storedStaffUser(member.email)
      assert.equal(user.memberships[0].role, 'cashier')
      assert.deepEqual(user.memberships[0].branches.map((b) => b.id), ['br_east_legon'])
      record = { ...record, status: 'Revoked' }
      assert.equal(access.storedStaffUser(member.email), null)
      record = { ...record, id: 'stf_03', status: 'Active' }
      assert.equal(access.storedStaffUser('cashier@retailpos.gh').memberships[0].role, 'cashier')
    })
    await t.test('onboarding reads the selected invitation and rejects missing or expired links', async () => {
      const [{ AuthContext }, { WorkspaceDataContext }, { AcceptInvitePage }] = await Promise.all([
        load('features/auth/context/authContextDef.ts'), load('app/context/workspaceDataDef.ts'), load('features/auth/pages/AcceptInvitePage.tsx'),
      ])
      const render = (staff, query = '?invite=new-staff') => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [`/auth/invite${query}`] },
        h(AuthContext.Provider, { value: { activateStaffSession: () => {} } }, h(WorkspaceDataContext.Provider, { value: { staff, branches, acceptStaffInvite: () => {} } }, h(AcceptInvitePage)))))
      const html = render([member])
      for (const text of ['Existing Retailer', 'Stockkeeper', member.email, 'Airport City Mall']) assert.ok(html.includes(text), text)
      assert.ok(render([member], '').includes('expired or unavailable'))
      assert.ok(render([{ ...member, status: 'Expired' }]).includes('expired or unavailable'))
      assert.ok(render([{ ...member, status: 'Active' }]).includes('already been accepted'))
    })
    await t.test('mobile staff cards show pending and expired states and the selected invite link', async () => {
      const [{ WorkspaceDataContext }, { StaffPage }] = await Promise.all([load('app/context/workspaceDataDef.ts'), load('features/staff/pages/StaffPage.tsx')])
      const html = renderToStaticMarkup(h(MemoryRouter, {}, h(WorkspaceDataContext.Provider, { value: { staff: [member, { ...member, id: 'expired', status: 'Expired' }], planMaxStaff: 20 } }, h(StaffPage))))
      const mobile = html.slice(html.indexOf('md:hidden'), html.indexOf('hidden md:block'))
      assert.ok(mobile.includes('Pending Invite'))
      assert.ok(mobile.includes('Expired'))
      assert.ok(mobile.includes('/auth/invite?invite=new-staff'))
    })
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = previousStorage
    await server.close()
  }
})
