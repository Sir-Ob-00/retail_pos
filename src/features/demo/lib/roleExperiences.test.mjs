import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('role access and manager approval journeys', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  try {
    const load = (path) => server.ssrLoadModule(`/src/features/${path}`)
    const [permissions, approvals, operations, { scopeDemoState }, { createDemoState }, stock, shifts, { AuthContext }, { RequireAccess }, { default: Sidebar }, { DemoContext }, { ApprovalsPage }, { RoleWorkspace }] = await Promise.all([
      load('auth/lib/permissions.ts'), load('demo/lib/approvals.ts'), load('demo/lib/operations.ts'),
      load('demo/lib/access.ts'), load('demo/data/createDemoState.ts'), load('inventory/context/stockLedger.ts'),
      load('sales/context/shiftLedger.ts'), load('auth/context/authContextDef.ts'), load('auth/components/RequireAccess.tsx'),
      server.ssrLoadModule('/src/layouts/components/DashboardSidebar.tsx'), load('demo/context/demoContextDef.ts'),
      load('demo/pages/ApprovalsPage.tsx'), load('demo/pages/RoleWorkspace.tsx'),
    ])
    const { WorkspaceDataProvider } = await server.ssrLoadModule('/src/app/context/WorkspaceDataProvider.tsx')
    const { can, canVisit } = permissions
    const at = '2026-12-02T12:00:00Z'
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }, { id: 'b', name: 'Shop B', code: 'B-01' }]
    const owner = { id: 'owner', name: 'Owner', role: 'business_owner', businessId: 'role-business', branchIds: ['a', 'b'] }
    const manager = { ...owner, id: 'manager', name: 'Manager', role: 'branch_manager', branchIds: ['a'] }
    const cashier = { ...owner, id: 'cashier', name: 'Cashier', role: 'cashier', branchIds: ['a'], checkoutPolicy: { allowCashierDiscounts: false, maxCashierDiscountPercent: 5, requireManagerVoidApproval: true } }
    const keeper = { ...owner, id: 'keeper', name: 'Stockkeeper', role: 'stockkeeper' }
    const product = { id: 'p-role', name: 'Role demo product', sku: 'ROLE-1', barcode: 'ROLE-BC', price: 100, category: 'Accessories', image: '/images/products/macbook-pro.jpg', status: 'Active', reorderThreshold: 5, trackStock: true }
    const ready = () => {
      let state = operations.saveProduct(createDemoState(owner.businessId, branches, new Date(at)), product, owner)
      const balance = state.balances.find((b) => b.productId === product.id && b.branchId === 'a')
      state = { ...state, ...stock.postManualStockMovement(state, { id: 'RCV-1', balanceId: balance.id, delta: 10, type: 'Received', reason: 'Delivery' }, keeper, at) }
      return { ...state, shifts: shifts.openShift(state.shifts, { id: 'S-1', businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', tillCode: 'A-TILL-01', cashierId: cashier.id, cashierName: cashier.name, currency: 'GHS', openedAt: at, openingFloat: 100, cashSales: 0, cashRefunds: 0, nonCashSales: 0, saleCount: 0 }) }
    }
    const sale = (discount = 0, id = 'REC-ROLE') => ({ id, saleUuid: `uuid-${id}`, businessId: owner.businessId, branchId: 'a', branchName: 'Shop A', branchCode: 'A-01', tillName: 'Counter', tillCode: 'A-TILL-01', shiftId: 'S-1', cashierName: cashier.name, cashierAvatar: '', date: '2026-12-02', dateLabel: 'Today', dateGroup: 'today', postedAt: at, time: '12:00 PM', tender: 'Cash', amountTendered: 100, changeGiven: discount, subtotal: 100, discountAmount: discount, taxAmount: 0, totalAmount: 100 - discount, taxIncludedInPrice: true, refundedAmount: 0, status: 'Confirmed', syncState: 'synced', reprintCount: 0, lines: [{ id: 'L-1', productId: product.id, name: product.name, sku: product.sku, image: product.image, category: product.category, quantity: 1, refundedQty: 0, unitPrice: 100, taxRatePercent: 0 }], refunds: [] })
    const discountPayload = { kind: 'discount', lines: [{ productId: product.id, name: product.name, quantity: 1, unitPrice: 100 }], discountAmount: 10 }
    const request = (state, payload, actor = cashier, id = 'APR-1', branchId = 'a') => approvals.requestApproval(state, { id, branchId, summary: 'Requested operation', reason: 'Please review this exception', payload }, actor, at)
    const approve = (state, actor = manager, id = 'APR-1') => approvals.reviewApproval(state, id, 'approve', 'Checked', actor, at)
    const render = (component, actor, path = '/dashboard', state = ready(), activeBranchId = actor.branchIds[0]) => {
      const business = { businessId: actor.businessId, businessName: 'Role business', currency: 'GHS', timezone: 'Africa/Accra', role: actor.role, branches: branches.filter((b) => actor.branchIds.includes(b.id)) }
      const session = { user: { id: actor.id, fullName: actor.name }, activeBusiness: business, activeBranch: branches.find((b) => b.id === activeBranchId) }
      return renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(AuthContext.Provider, { value: { session, user: session.user } }, h(DemoContext.Provider, { value: { state: scopeDemoState(state, actor), mutate: () => {} } }, h(WorkspaceDataProvider, {}, component)))))
    }

    await t.test('route matrix covers all four roles and fails closed for unknown roles and routes', () => {
      const cases = {
        cashier: ['/dashboard', '/pos', '/sales', '/approvals', '/demo/roles'],
        stockkeeper: ['/dashboard', '/catalogue', '/inventory', '/inventory/counts', '/inventory/opening-stock', '/inventory/transfers', '/approvals', '/demo/roles'],
        branch_manager: ['/dashboard', '/pos', '/sales', '/catalogue', '/inventory', '/inventory/counts', '/inventory/opening-stock', '/inventory/transfers', '/reports', '/tills', '/approvals', '/demo/roles'],
        business_owner: ['/dashboard', '/pos', '/sales', '/catalogue', '/inventory', '/inventory/counts', '/inventory/opening-stock', '/inventory/transfers', '/reports', '/tills', '/branches', '/staff', '/settings', '/subscriptions', '/approvals', '/demo/roles'],
      }
      const paths = cases.business_owner
      for (const [role, allowed] of Object.entries(cases)) for (const path of paths) assert.equal(canVisit(role, path), allowed.includes(path), `${role} ${path}`)
      assert.equal(canVisit(undefined, '/pos'), false)
      assert.equal(canVisit('unknown', '/dashboard'), false)
      assert.equal(canVisit('business_owner', '/unknown'), false)
      assert.equal(can('branch_manager', 'business.admin'), false)
      assert.equal(can('stockkeeper', 'catalogue.write'), false)
    })

    await t.test('direct forbidden URLs, unassigned-shop query parameters and invalid active shops show access denied without mounting private content', () => {
      const guarded = h(RequireAccess, {}, h('p', {}, 'PRIVATE PAGE CONTENT'))
      const forbidden = render(guarded, cashier, '/settings')
      assert.ok(forbidden.includes('Access denied'))
      assert.ok(!forbidden.includes('PRIVATE PAGE CONTENT'))
      assert.ok(render(guarded, cashier, '/pos').includes('PRIVATE PAGE CONTENT'))
      assert.ok(render(guarded, manager, '/reports?branchId=b').includes('not assigned'))
      assert.ok(!render(guarded, manager, '/reports?branchId=b').includes('PRIVATE PAGE CONTENT'))
      assert.ok(render(guarded, manager, '/reports', ready(), 'b').includes('not assigned'))
      assert.ok(render(guarded, { ...keeper, branchIds: [] }, '/inventory').includes('no assigned shops'))
    })

    await t.test('navigation and home experiences hide unavailable workflows and financial dashboards', () => {
      const sidebar = h(Sidebar, { isMobileOpen: false, onCloseMobile: () => {} })
      const cash = render(sidebar, cashier)
      assert.ok(cash.includes('href="/pos"'))
      assert.ok(!cash.includes('href="/inventory"'))
      assert.ok(!cash.includes('href="/settings"'))
      const stockView = render(sidebar, keeper)
      assert.ok(stockView.includes('href="/inventory/counts"'))
      assert.ok(!stockView.includes('href="/pos"'))
      assert.ok(!stockView.includes('href="/reports"'))
      assert.ok(render(sidebar, owner).includes('href="/subscriptions"'))
      assert.ok(render(h(RoleWorkspace), cashier).includes('My receipts'))
      assert.ok(!render(h(RoleWorkspace), cashier).includes('Gross sales'))
      assert.ok(render(h(RoleWorkspace), keeper).includes('Stock counts'))
    })

    await t.test('read scopes limit cashiers to own receipts and shifts and managers to assigned shops', () => {
      let state = operations.postSale(ready(), sale(), cashier)
      state = { ...state, sales: [...state.sales, { ...state.sales[0], id: 'OTHER-STAFF', cashierId: 'other-cashier' }, { ...state.sales[0], id: 'OTHER-SHOP', branchId: 'b' }] }
      const own = scopeDemoState(state, cashier)
      assert.deepEqual(own.sales.map((s) => s.id), ['REC-ROLE'])
      assert.ok(own.shifts.every((s) => s.cashierId === cashier.id))
      assert.equal(own.movements.length, 0)
      assert.equal(scopeDemoState(state, keeper).sales.length, 0)
      assert.equal(scopeDemoState(state, keeper).shifts.length, 0)
      assert.equal(scopeDemoState(state, manager).sales.some((s) => s.branchId === 'b'), false)
      assert.equal(scopeDemoState(state, owner).sales.length, 3)
    })

    await t.test('write guards reject stockkeeper checkout, manager catalogue edits and unapproved stock adjustments', () => {
      const state = ready()
      assert.throws(() => operations.postSale(state, sale(), keeper), /Access denied/)
      assert.throws(() => operations.saveProduct(state, product, manager), /Access denied/)
      const balance = state.balances.find((b) => b.productId === product.id && b.branchId === 'a')
      assert.throws(() => stock.postManualStockMovement(state, { id: 'M-1', balanceId: balance.id, delta: -1, type: 'Adjusted', reason: 'Count' }, keeper, at), /Manager approval/)
    })

    await t.test('cashier discount needs scoped manager approval, cannot self-approve, and is consumed exactly once', () => {
      let state = ready()
      assert.throws(() => operations.postSale(state, sale(10), cashier), /Manager approval/)
      state = request(state, discountPayload)
      assert.throws(() => approve(state, { ...manager, id: cashier.id }), /different manager/)
      assert.throws(() => approve(state, { ...manager, branchIds: ['b'] }), /assigned shop/)
      state = approve(state)
      assert.throws(() => operations.postSale(state, sale(11), cashier), /Manager approval/)
      state = operations.postSale(state, sale(10), cashier)
      assert.equal(state.approvals[0].status, 'Used')
      assert.equal(state.sales[0].cashierId, cashier.id)
      assert.throws(() => operations.postSale(state, sale(10, 'REC-2'), cashier), /Manager approval/)
      assert.ok(render(h(ApprovalsPage), manager, '/approvals', request(ready(), discountPayload)).includes('Approve request'))
      assert.ok(!render(h(ApprovalsPage), cashier, '/approvals', request(ready(), discountPayload)).includes('Approve request'))
    })

    await t.test('cashier refund requests can be approved by a manager and processed only by the requesting cashier', () => {
      let state = operations.postSale(ready(), sale(), cashier)
      const refund = { items: [{ lineId: 'L-1', name: product.name, sku: product.sku, quantity: 1, amount: 100 }], reason: 'Customer return', disposition: 'sellable', totalRefunded: 100 }
      assert.throws(() => operations.postRefund(state, 'REC-ROLE', refund, cashier, 'REF-1', at), /Manager approval/)
      state = approve(request(state, { kind: 'refund', saleId: 'REC-ROLE', refund }))
      assert.ok(render(h(ApprovalsPage), cashier, '/approvals', state).includes('Process approved refund'))
      assert.throws(() => operations.postRefund(state, 'REC-ROLE', refund, { ...cashier, id: 'other' }, 'REF-1', at), /own receipts/)
      state = operations.postRefund(state, 'REC-ROLE', refund, cashier, 'REF-1', at)
      assert.equal(state.approvals[0].status, 'Used')
      assert.equal(state.shifts[0].cashRefunds, 100)
      assert.equal(state.balances.find((b) => b.productId === product.id && b.branchId === 'a').onHand, 10)
    })

    await t.test('stockkeeper adjustments post only after manager approval and stale requests cannot overwrite newer stock', () => {
      let state = ready()
      const balance = state.balances.find((b) => b.productId === product.id && b.branchId === 'a')
      const payload = { kind: 'stock_adjustment', balanceId: balance.id, delta: -2, revision: balance.revision, movementType: 'Adjusted' }
      state = request(state, payload, keeper)
      assert.throws(() => approve(state, keeper), /Access denied/)
      const approved = approve(state)
      assert.equal(approved.balances.find((b) => b.id === balance.id).onHand, 8)
      assert.equal(approved.approvals[0].status, 'Used')
      const changed = operations.postSale(state, sale(), cashier)
      assert.throws(() => approve(changed), /Stock changed/)
      assert.throws(() => approvals.reviewApproval(changed, 'APR-1', 'reject', '', manager, at), /reason/)
      assert.equal(approvals.reviewApproval(changed, 'APR-1', 'reject', 'Please recount', manager, at).approvals[0].status, 'Rejected')
    })

    await t.test('unpaid basket clearing preserves the basket until exact approval and does not remove sales', () => {
      let state = ready()
      const key = `${cashier.id}:a`
      state = { ...state, baskets: { [key]: { cashierId: cashier.id, branchId: 'a', items: [{ product: { ...product, stock: 10 }, quantity: 1 }], discountInput: '' } } }
      const payload = { ...discountPayload, kind: 'basket_void', discountAmount: 0 }
      assert.throws(() => approvals.voidCheckoutBasket(state, cashier, 'a', at), /Manager approval/)
      assert.equal(state.baskets[key].items.length, 1)
      state = approve(request(state, payload))
      const changed = { ...state, baskets: { [key]: { ...state.baskets[key], items: [{ product: { ...product, stock: 10 }, quantity: 2 }] } } }
      assert.throws(() => approvals.voidCheckoutBasket(changed, cashier, 'a', at), /Manager approval/)
      state = approvals.voidCheckoutBasket(state, cashier, 'a', at)
      assert.equal(state.baskets[key].items.length, 0)
      assert.equal(state.approvals[0].status, 'Used')
      assert.equal(state.sales.length, 0)
    })

    await t.test('removing the last basket item through the checkout hook uses the same approval guard', async () => {
      const { useCheckoutBasket } = await load('demo/context/useCheckoutBasket.ts')
      let state = ready()
      const key = `${cashier.id}:a`
      state = { ...state, baskets: { [key]: { cashierId: cashier.id, branchId: 'a', items: [{ product: { ...product, stock: 10 }, quantity: 1 }], discountInput: '' } } }
      let checkout
      function Probe() { checkout = useCheckoutBasket(); return h('p', {}, String(checkout.cart.length)) }
      const business = { businessId: cashier.businessId, role: cashier.role, branches: [branches[0]], currency: 'GHS', timezone: 'Africa/Accra' }
      renderToStaticMarkup(h(AuthContext.Provider, { value: { session: { activeBusiness: business, activeBranch: branches[0] }, user: { id: cashier.id, fullName: cashier.name } } }, h(DemoContext.Provider, { value: { state: scopeDemoState(state, cashier), mutate: (fn) => { state = fn(state, cashier) } } }, h(Probe))))
      assert.throws(() => checkout.setCart([]), /Manager approval/)
      assert.equal(state.baskets[key].items.length, 1)
      state = approve(request(state, { ...discountPayload, kind: 'basket_void', discountAmount: 0 }))
      checkout.setCart([])
      assert.equal(state.baskets[key].items.length, 0)
      assert.equal(state.approvals[0].status, 'Used')
    })

    await t.test('AuthProvider persists rememberMe sessions properly and rejects unassigned branch switches', async () => {
      const { AuthProvider } = await load('auth/context/AuthContext.tsx')
      const previousLocal = globalThis.localStorage
      const previousSession = globalThis.sessionStorage
      const memoryStorage = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) } }
      globalThis.localStorage = memoryStorage()
      globalThis.sessionStorage = memoryStorage()
      const storageKey = 'retail_pos_auth_session'
      const cashierUser = {
        id: 'usr_cash',
        email: 'cashier@company.example',
        fullName: 'Cashier',
        memberships: [{ businessId: 'biz_1', businessName: 'Store', currency: 'GHS', timezone: 'Africa/Accra', role: 'cashier', branches: [{ id: 'br_osu', name: 'Osu', code: 'OSU-01' }] }],
      }
      const managerUser = {
        id: 'usr_mgr',
        email: 'manager@company.example',
        fullName: 'Manager',
        memberships: [{ businessId: 'biz_1', businessName: 'Store', currency: 'GHS', timezone: 'Africa/Accra', role: 'branch_manager', branches: [{ id: 'br_osu', name: 'Osu', code: 'OSU-01' }] }],
      }
      const mockApi = {
        login: async ({ email }) => {
          const user = email === managerUser.email ? managerUser : cashierUser
          return { user, activeBusiness: user.memberships[0], activeBranch: user.memberships[0].branches[0], token: `tok_${user.id}` }
        },
        setActiveContext: async (_token, { businessId, branchId }) => ({
          activeBusiness: cashierUser.memberships[0],
          activeBranch: cashierUser.memberships[0].branches.find((b) => b.id === branchId) || { id: branchId, name: businessId, code: 'X' },
        }),
      }
      let auth
      function Probe() { auth = useContext(AuthContext); return h('span', {}, auth.session?.user.email || 'signed out') }
      const renderAuth = () => renderToStaticMarkup(h(AuthProvider, { api: mockApi }, h(Probe)))
      try {
        renderAuth()
        await auth.login(cashierUser.email, 'Secret123!', true)
        renderAuth()
        assert.equal(auth.session.activeBusiness.role, 'cashier')
        assert.equal(auth.session.activeBusiness.branches.length, 1)
        await assert.rejects(() => auth.setActiveTenant('biz_1', 'br_east_legon'), /not assigned/)
        const result = await auth.login(managerUser.email, 'Secret123!', false)
        assert.equal(result.success, true)
        assert.equal(globalThis.localStorage.getItem(storageKey), null)
        renderAuth()
        assert.equal(auth.session.activeBusiness.role, 'branch_manager')
      } finally {
        if (previousLocal === undefined) delete globalThis.localStorage
        else globalThis.localStorage = previousLocal
        if (previousSession === undefined) delete globalThis.sessionStorage
        else globalThis.sessionStorage = previousSession
      }
    })
  } finally { await server.close() }
})
