import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('inventory screens render drafts, review, approval, posted results, and view-only access', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const [{ AuthContext }, { InventoryContext }, { StockDocumentsPage }, { StockDocumentDetail }, { default: InventoryPage }, { createInventoryState }, ledger] = await Promise.all([
      server.ssrLoadModule('/src/features/auth/context/authContextDef.ts'),
      server.ssrLoadModule('/src/features/inventory/context/inventoryContextDef.ts'),
      server.ssrLoadModule('/src/features/inventory/pages/StockDocumentsPage.tsx'),
      server.ssrLoadModule('/src/features/inventory/components/StockDocumentDetail.tsx'),
      server.ssrLoadModule('/src/features/inventory/pages/InventoryPage.tsx'),
      server.ssrLoadModule('/src/features/inventory/data/createInventoryState.ts'),
      server.ssrLoadModule('/src/features/inventory/context/stockLedger.ts'),
    ])
    const { WorkspaceDataContext } = await server.ssrLoadModule('/src/app/context/workspaceDataDef.ts')
    const branches = [{ id: 'br_osu', name: 'Osu', code: 'OSU-01' }]
    const business = { businessId: 'biz_apex_01', branches, currency: 'GHS', timezone: 'Africa/Accra', role: 'business_owner' }
    const auth = { session: { activeBusiness: business, activeBranch: branches[0] }, user: { id: 'owner', fullName: 'Owner' } }
    const actor = { id: 'owner', name: 'Owner', role: 'business_owner', businessId: business.businessId, branchIds: ['br_osu'] }
    const at = '2026-12-02T10:00:00Z'
    const initial = createInventoryState(business.businessId, branches)
    const render = (component, state = initial, permissions = {}) => renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(AuthContext.Provider, { value: auth }, createElement(InventoryContext.Provider, { value: { ...state, canEdit: true, canApprove: true, ...permissions } }, createElement(WorkspaceDataContext.Provider, { value: { ...state, deliveries: [] } }, component)))))
    assert.match(render(createElement(StockDocumentsPage, { kind: 'opening' })), /New opening-stock entry/)
    assert.match(render(createElement(StockDocumentsPage, { kind: 'count' })), /Start stock count/)
    assert.ok(render(createElement(InventoryPage), { ...initial, balances: initial.balances.filter((b) => !b.initialized) }).includes('0 units'))

    let state = ledger.createStockDocument(initial, { id: 'CNT-TEST', kind: 'count', branchId: 'br_osu', reference: 'Test count', balanceIds: ['bal_1'] }, actor, at)
    let markup = render(createElement(StockDocumentDetail, { document: state.documents[0] }), state)
    assert.match(markup, /Submit for review/)
    assert.match(markup, /placeholder="Not entered"/)
    assert.match(markup, /Counted quantity/)
    state = ledger.updateStockDraft(state, 'CNT-TEST', { quantities: { bal_1: 4 }, note: 'Two missing' }, actor)
    state = ledger.transitionStockDocument(state, 'CNT-TEST', 'submit', actor, at)
    markup = render(createElement(StockDocumentDetail, { document: state.documents[0] }), state)
    assert.match(markup, /Approve entry/)
    assert.match(markup, /-2/)
    assert.doesNotMatch(render(createElement(StockDocumentDetail, { document: state.documents[0] }), state, { canEdit: false, canApprove: false }), /Approve entry|Return to draft|Cancel entry/)
    state = ledger.transitionStockDocument(state, 'CNT-TEST', 'approve', actor, at)
    assert.match(render(createElement(StockDocumentDetail, { document: state.documents[0] }), state), /Post count adjustments/)
    const stale = ledger.postManualStockMovement(state, { id: 'MOV-STALE', balanceId: 'bal_1', delta: 1, type: 'Received', reason: 'Delivery during count' }, actor, at)
    assert.ok(render(createElement(StockDocumentDetail, { document: stale.documents[0] }), stale).includes('Stock changed while this entry was open'))
    state = ledger.transitionStockDocument(state, 'CNT-TEST', 'post', actor, at)
    markup = render(createElement(StockDocumentDetail, { document: state.documents[0] }), state)
    assert.match(markup, /Stock entry posted/)
    assert.doesNotMatch(markup, /Approve entry|Post count adjustments|Submit for review/)
    assert.ok(render(createElement(InventoryPage), { ...state, balances: state.balances.filter((b) => b.id === 'bal_1') }).includes('4 units'))
  } finally {
    await server.close()
  }
})
