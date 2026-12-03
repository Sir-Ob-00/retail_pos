import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('connected branch archive blockers and reactivation', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const originalWindow = globalThis.window
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const { branchArchiveBlockers } = await load('features/branches/lib/archive.ts')
    const branch = { id: 'br_osu_01', name: 'Osu Flagship Store', code: 'OSU-01', status: 'Active' }
    const empty = { shifts: [], outbox: [], transfers: [] }
    const event = (status, id = status) => ({ id, branchId: 'br_osu', tillCode: 'OSU-TILL-01', status, attempts: 1, payload: {} })

    await t.test('legacy branch IDs match live open shifts and closed shifts clear the blocker', () => {
      const shift = { id: 'SHIFT-1', branchId: 'br_osu' }
      assert.equal(branchArchiveBlockers(branch, { ...empty, shifts: [shift] }, [], [])[0].kind, 'open_shift')
      assert.deepEqual(branchArchiveBlockers(branch, { ...empty, shifts: [{ ...shift, closedAt: '2026-12-03T12:00:00Z' }] }, [], []), [])
      assert.deepEqual(branchArchiveBlockers(branch, { ...empty, shifts: [{ ...shift, branchId: 'other' }] }, [], []), [])
    })
    await t.test('live and legacy transfers block both ends without duplicate or stale summaries', () => {
      for (const status of ['Draft', 'Dispatched', 'Shortfall']) {
        const transfer = { id: 'TRANSFER', fromBranchId: 'br_osu', toBranchId: 'br_east_legon', fromBranch: 'Osu Flagship Shop', toBranch: 'East Legon Branch', status }
        const legacy = { ...transfer, fromBranchId: undefined, toBranchId: undefined }
        delete legacy.fromBranchId; delete legacy.toBranchId
        const blockers = branchArchiveBlockers(branch, { ...empty, transfers: [transfer] }, [legacy], [])
        assert.equal(blockers[0].label, '1 unresolved stock transfer')
        assert.equal(branchArchiveBlockers({ ...branch, id: 'br_airport_02', name: 'Airport City Mall' }, { ...empty, transfers: [transfer] }, [], [])[0].kind, 'unresolved_transfer')
        assert.deepEqual(branchArchiveBlockers(branch, { ...empty, transfers: [{ ...transfer, status: 'Received' }] }, [legacy], []), [])
      }
    })
    await t.test('only pending events block; live queues supersede summaries and revoked pending tills still count', () => {
      const till = { branchId: branch.id, code: 'OSU-TILL-01', queuedEvents: 10, status: 'Offline' }
      assert.deepEqual(branchArchiveBlockers(branch, { ...empty, outbox: [event('accepted')] }, [], [till]), [])
      for (const status of ['queued', 'sending', 'retry', 'review']) {
        const blockers = branchArchiveBlockers(branch, { ...empty, outbox: [event(status), event('accepted')] }, [], [till])
        assert.equal(blockers[0].label, '1 pending till transaction')
        assert.ok(blockers[0].resolveHref.startsWith('/sync?till='))
      }
      assert.equal(branchArchiveBlockers(branch, empty, [], [{ ...till, status: 'Revoked', queuedEvents: 2 }])[0].label, '2 pending till transactions')
      assert.deepEqual(branchArchiveBlockers(branch, { ...empty, outbox: [{ ...event('review'), branchId: 'other' }] }, [], []), [])
      const airport = { ...branch, id: 'br_airport_02', name: 'Airport City Mall' }
      const live = { ...event('accepted'), branchId: 'br_east_legon', tillCode: 'EL-TILL-01' }
      assert.deepEqual(branchArchiveBlockers(airport, { ...empty, outbox: [live] }, [], [{ ...till, branchId: airport.id, code: 'AIR-TILL-01' }]), [])
    })

    const [{ AuthContext }, { DemoContext }, { WorkspaceDataProvider }, { useWorkspaceData }, { createDemoState }, { createTransfer }] = await Promise.all([
      load('features/auth/context/authContextDef.ts'), load('features/demo/context/demoContextDef.ts'), load('app/context/WorkspaceDataProvider.tsx'),
      load('app/context/useWorkspaceData.ts'), load('features/demo/data/createDemoState.ts'), load('features/demo/lib/operations.ts'),
    ])
    const assignments = [{ id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01' }, { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' }]
    const business = { businessId: 'branch-test', role: 'business_owner', branches: assignments }
    const actor = { businessId: business.businessId, branchIds: assignments.map((b) => b.id), id: 'owner', name: 'Owner', role: 'business_owner' }
    let state = createDemoState(business.businessId, assignments)
    const capture = (fixture = {}) => {
      globalThis.window = { localStorage: { getItem: () => JSON.stringify({ branches: [branch], staff: [], transfers: [], tills: [], ...fixture }) } }
      let api
      function Consumer() { api = useWorkspaceData(); return null }
      renderToStaticMarkup(h(AuthContext.Provider, { value: { session: { activeBusiness: business }, user: { id: 'owner', fullName: 'Owner' } } },
        h(DemoContext.Provider, { value: { state, mutate: (update) => { state = update(state, actor) } } }, h(WorkspaceDataProvider, {}, h(Consumer)))))
      return api
    }
    await t.test('the provider blocks archive until a connected transfer is dispatched and received through visible actions', () => {
      const source = state.balances.find((b) => b.branchId === 'br_osu')
      state = { ...state, balances: state.balances.map((b) => b.id === source.id ? { ...b, onHand: 10, initialized: true } : b) }
      state = createTransfer(state, { id: 'LIVE-TRANSFER', productId: source.productId, fromBranchId: 'br_osu', toBranchId: 'br_east_legon', quantity: 1 }, actor, '2026-12-03T12:00:00Z')
      let api = capture()
      assert.ok(api.transfers.some((tr) => tr.id === 'LIVE-TRANSFER'))
      assert.equal(api.toggleArchiveBranch(branch.id).ok, false)
      api.dispatchTransfer('LIVE-TRANSFER')
      api = capture()
      assert.equal(api.toggleArchiveBranch(branch.id).ok, false)
      api.receiveTransfer('LIVE-TRANSFER', 1)
      api = capture()
      assert.equal(api.getBranchArchiveBlockers(branch.id).length, 0)
      const before = JSON.stringify(state)
      assert.equal(api.toggleArchiveBranch(branch.id).ok, true)
      assert.equal(JSON.stringify(state), before, 'archiving must retain all trading records')
    })
    await t.test('reactivation respects subscription restrictions and the current active-shop cap', () => {
      const archived = { ...branch, id: 'archive', name: 'Archived Shop', status: 'Archived' }
      const subscription = { planId: 'starter', status: 'Active', billingCycle: 'monthly', trialEndsAt: '2099-01-01', graceEndsAt: '2099-01-01', invoices: [] }
      assert.equal(capture({ branches: [branch, archived], subscription }).toggleArchiveBranch(archived.id).ok, false)
      assert.equal(capture({ branches: [branch, archived], subscription: { ...subscription, planId: 'growth' } }).toggleArchiveBranch(archived.id).ok, true)
      for (const status of ['Past Due', 'Grace Period', 'Suspended', 'Cancelled']) assert.equal(capture({ branches: [archived], subscription: { ...subscription, status } }).toggleArchiveBranch(archived.id).ok, false)
    })
    await t.test('branch page displays the selected plan name', async () => {
      const [{ WorkspaceDataContext }, { BranchesPage }] = await Promise.all([load('app/context/workspaceDataDef.ts'), load('features/branches/pages/BranchesPage.tsx')])
      const html = renderToStaticMarkup(h(MemoryRouter, {}, h(WorkspaceDataContext.Provider, { value: { branches: [], planMaxShops: 10, currentPlan: { name: 'Enterprise' }, subscription: { status: 'Active' } } }, h(BranchesPage))))
      assert.ok(html.includes('Enterprise'))
      assert.ok(!html.includes('Growth'))
    })
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
    await server.close()
  }
})
