import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('connected exception decisions and browsable audit evidence', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/features/${path}`)
    const { decideException, liveExceptions, demoAuditEntries, canReadAudit } = await load('audit/lib/reviews.ts')
    const { reviewApproval } = await load('demo/lib/approvals.ts')
    const at = '2026-12-03T12:00:00Z'
    const business = { businessId: 'b', role: 'branch_manager', branches: [{ id: 'a', name: 'Shop A' }] }
    const actor = { businessId: 'b', branchIds: ['a'], role: 'branch_manager', id: 'reviewer', name: 'Reviewer' }
    const balance = { id: 'balance', branchId: 'a', branchName: 'Shop A', sku: 'SKU', productName: 'Product', onHand: -1, revision: 1 }
    const request = { id: 'request', businessId: 'b', branchId: 'a', requestedById: 'staff', requestedBy: 'Staff', requestedAt: at, summary: 'Correct stock', reason: 'Physical recount', status: 'Pending', payload: { kind: 'stock_adjustment', balanceId: 'balance', delta: 1, revision: 1, movementType: 'Adjusted' } }
    const event = { id: 'event', branchId: 'a', tillCode: 'A-TILL', createdAt: at, attempts: 1, status: 'review', payload: { sale: { id: 'sale' } } }
    const state = { balances: [balance], movements: [{ ref: 'sale', branchId: 'a', sku: 'SKU', balanceAfter: -1, time: at }], documents: [], approvals: [request], sales: [{ id: 'sale', branchId: 'a', refundedAmount: 0 }], tills: [{ code: 'A-TILL', branchId: 'a', branchName: 'Shop A' }], outbox: [event], syncReviews: [] }
    const decide = (target, decision, note = 'Evidence checked', outcome, current = state, access = business) => decideException(target, decision, note, outcome, current, access, 'Reviewer', at)
    const cases = liveExceptions(state)

    await t.test('live negative stock, adjustment requests and sync failures create linked review cases', () => {
      assert.deepEqual(cases.map((c) => c.type).sort(), ['Manual Adjustment', 'Negative Stock', 'Sync Failure'])
      assert.ok(cases.every((c) => c.actionPath && c.relatedId && c.branchId === 'a'))
      const recovered = { ...state, balances: [{ ...balance, onHand: 0 }] }
      assert.ok(liveExceptions(recovered).some((c) => c.type === 'Negative Stock'), 'correcting stock must retain incident for review')
    })
    await t.test('reasons, valid transitions and assigned branches are enforced beneath the UI', () => {
      const target = cases[0]
      assert.throws(() => decide(target, 'Under Review', ' '), /reason/)
      assert.throws(() => decide(target, 'Open'), /transition/)
      assert.throws(() => decide(target, 'Under Review', 'Checked', undefined, state, { ...business, branches: [{ id: 'other' }] }), /assigned/)
      assert.throws(() => decide(target, 'Under Review', 'Checked', undefined, state, { ...business, role: 'cashier' }), /Access denied/)
      const reviewed = decide(target, 'Under Review')
      assert.equal(reviewed.history.length, 1)
      assert.equal(reviewed.resolvedAt, undefined)
      assert.throws(() => decide(reviewed, 'Under Review'), /transition/)
    })
    await t.test('negative stock and sync cases cannot close while their underlying issue remains', () => {
      const negative = cases.find((c) => c.type === 'Negative Stock')
      const sync = cases.find((c) => c.type === 'Sync Failure')
      for (const decision of ['Resolved', 'Dismissed']) {
        assert.throws(() => decide(negative, decision), /stock correction/)
        assert.throws(() => decide(sync, decision), /acknowledged/)
      }
      const reviewed = decide(negative, 'Under Review', 'Recount requested')
      const closed = decide(reviewed, 'Resolved', 'Count correction posted', undefined, { ...state, balances: [{ ...balance, onHand: 0 }] })
      assert.equal(closed.history.length, 2)
      assert.equal(closed.history[0].note, 'Recount requested')
      assert.equal(closed.resolvedBy, 'Reviewer')
      assert.throws(() => decide(closed, 'Dismissed'), /transition/)
      assert.equal(decide(sync, 'Resolved', 'Upload confirmed', undefined, { ...state, outbox: [{ ...event, status: 'accepted' }] }).status, 'Resolved')
    })
    await t.test('adjustments require a different reviewer and reasons; approved corrections really change stock', () => {
      const adjustment = cases.find((c) => c.type === 'Manual Adjustment')
      assert.throws(() => decide(adjustment, 'Resolved'), /linked adjustment/)
      assert.throws(() => reviewApproval(state, request.id, 'approve', '', actor, at), /reason/)
      assert.throws(() => reviewApproval(state, request.id, 'approve', 'Checked', { ...actor, id: 'staff' }, at), /different manager/)
      const posted = reviewApproval(state, request.id, 'approve', 'Physical count verified', actor, at)
      assert.equal(posted.balances[0].onHand, 0)
      assert.equal(decide(adjustment, 'Resolved', 'Correction posted', undefined, posted).status, 'Resolved')
      const rejected = reviewApproval(state, request.id, 'reject', 'Recount first', actor, at)
      assert.equal(decide(adjustment, 'Dismissed', 'Adjustment rejected', undefined, rejected).status, 'Dismissed')
    })
    await t.test('disputes require a linked sale and an explicit refund outcome', () => {
      const dispute = { ...cases[0], id: 'dispute', type: 'Disputed Sale', referenceId: 'sale' }
      assert.throws(() => decide(dispute, 'Resolved'), /refund decision/)
      assert.throws(() => decide(dispute, 'Resolved', 'Refund', 'refund-posted'), /Post the refund/)
      assert.equal(decide(dispute, 'Dismissed', 'Verified one charge', 'no-refund').history[0].outcome, 'no-refund')
      assert.equal(decide(dispute, 'Resolved', 'Refund posted', 'refund-posted', { ...state, sales: [{ ...state.sales[0], refundedAmount: 10 }] }).status, 'Resolved')
    })
    await t.test('approval and sync decisions appear in central audit and cannot leak across manager branches', () => {
      const events = demoAuditEntries({ ...state, approvals: [{ ...request, status: 'Used', reviewedBy: 'Reviewer', reviewedAt: at, reviewNote: 'Verified' }], syncReviews: [{ eventId: 'event', saleId: 'sale', actor: 'Reviewer', at, decision: 'investigate', reason: 'Check receipt' }] })
      assert.ok(events.some((e) => e.action === 'Approval Granted' && e.details === 'Verified'))
      assert.ok(events.some((e) => e.action === 'Sync Investigation Recorded' && e.details === 'Check receipt'))
      assert.ok(events.every((e) => canReadAudit(e, business)))
      assert.ok(events.every((e) => !canReadAudit(e, { ...business, branches: [{ id: 'other' }] })))
      assert.equal(canReadAudit({ branchName: 'Platform Console', category: 'Platform' }, { ...business, role: 'business_owner' }), false)
    })
    await t.test('the stock-entry provider submits approval without changing stock, and sale disputes require real evidence', async () => {
      const [{ AuthContext }, { DemoContext }, { createDemoState }, { WorkspaceDataProvider }, { useWorkspaceData }] = await Promise.all([
        load('auth/context/authContextDef.ts'), load('demo/context/demoContextDef.ts'), load('demo/data/createDemoState.ts'),
        server.ssrLoadModule('/src/app/context/WorkspaceDataProvider.tsx'), server.ssrLoadModule('/src/app/context/useWorkspaceData.ts'),
      ])
      const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }]
      let current = createDemoState('b', branches)
      current = { ...current, sales: [{ id: 'receipt', branchId: 'a', branchName: 'Shop A', cashierId: 'staff', refundedAmount: 0 }] }
      const membership = { ...business, role: 'business_owner', branches }
      const requester = { ...actor, role: 'business_owner' }
      const capture = () => {
        let api
        function Consumer() { api = useWorkspaceData(); return null }
        renderToStaticMarkup(h(AuthContext.Provider, { value: { user: { id: actor.id, fullName: actor.name }, session: { activeBusiness: membership } } },
          h(DemoContext.Provider, { value: { state: current, mutate: (update) => { current = update(current, requester) } } },
            h(WorkspaceDataProvider, {}, h(Consumer)))))
        return api
      }
      let api = capture()
      const stock = current.balances[0]
      const before = stock.onHand
      const submitted = api.postStockMovement({ balanceId: stock.id, mode: 'adjust', qty: -1, reason: 'Damaged unit verified', actor: actor.name })
      assert.equal(submitted.pendingApproval, true)
      assert.equal(current.balances[0].onHand, before)
      assert.equal(current.approvals[0].status, 'Pending')
      api = capture()
      assert.ok(api.auditLogs.some((e) => e.action === 'Approval Requested'))
      assert.ok(api.exceptions.some((e) => e.relatedId === submitted.ref))
      const dispute = api.addException({ type: 'Disputed Sale', severity: 'Medium', branchName: 'Shop A', referenceId: 'receipt', summary: 'Customer dispute', details: 'Customer reports duplicate charge', reportedBy: 'Staff' })
      assert.equal(dispute.branchId, 'a')
      assert.equal(dispute.actionPath, '/sales?receipt=receipt')
      assert.throws(() => api.addException({ ...dispute, referenceId: 'missing' }), /outside/)
      assert.throws(() => api.addException({ ...dispute, details: ' ' }), /reason/)
    })
  } finally { await server.close() }
})
