import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

test('expenses directory, detail view, form, live shops, and permissions render cleanly', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, context, perms, listMod, detailMod, formMod] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/auth/lib/permissions.ts'),
      load('features/expenses/pages/ExpensesPage.tsx'),
      load('features/expenses/pages/ExpenseDetailPage.tsx'),
      load('features/expenses/pages/ExpenseFormPage.tsx'),
    ])

    // Route permissions
    assert.equal(perms.canVisit('cashier', '/expenses'), false)
    assert.equal(perms.canVisit('cashier', '/expenses/EXP-2026-007'), false)
    assert.equal(perms.canVisit('branch_manager', '/expenses/EXP-2026-007'), true)
    assert.equal(perms.canVisit('business_owner', '/expenses/EXP-2026-007/edit'), true)

    const branches = [
      { id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01', status: 'Active' },
      { id: 'br_tema', name: 'Tema Harbour Shop', code: 'TEM-02', status: 'Active' },
    ]
    const session = {
      user: { id: 'u1', email: 'owner@shop.test', fullName: 'Ama Mensah', memberships: [] },
      activeBusiness: {
        businessId: 'biz_exp_test',
        businessName: 'Apex Retail',
        role: 'business_owner',
        currency: 'GHS',
        timezone: 'UTC',
        branches: [{ id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01' }],
      },
      activeBranch: { id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01' },
    }

    const expenses = [
      {
        id: 'EXP-2026-007',
        title: 'Showroom Security & Cleaning',
        category: 'Shop Maintenance',
        branchId: 'br_osu',
        branchName: 'Osu Flagship',
        vendor: 'ShieldPro Facility Care',
        amount: 1200,
        date: '2026-11-29',
        paymentMethod: 'Bank Transfer',
        status: 'Unpaid',
        reference: 'INV-SP-442',
        notes: 'Includes weekend deep clean.',
        createdBy: 'Ama Osei',
      },
    ]

    const wsValue = {
      expenses,
      branches,
      suppliers: [{ id: 'sup_1', name: 'Accra Distributors Ltd' }],
      addExpense: () => expenses[0],
      updateExpense: () => {},
      markExpensePaid: () => {},
      deleteExpense: () => ({ ok: true, message: 'Deleted' }),
    }

    const renderAt = (initialEntry, routePath, element, overrideWs = {}) =>
      renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: [initialEntry] },
          h(
            auth.AuthContext.Provider,
            { value: { session, user: session.user } },
            h(
              context.WorkspaceDataContext.Provider,
              { value: { ...wsValue, ...overrideWs } },
              h(Routes, {}, h(Route, { path: routePath, element })),
            ),
          ),
        ),
      )

    // 1. Directory renders 4 KPIs, Card/List switcher, live workspace shop, and card actions
    const listHtml = renderAt('/expenses', '/expenses', h(listMod.ExpensesPage))
    for (const token of [
      'Total Expenses',
      'Paid',
      'Unpaid Bills',
      'Recurring',
      'Tema Harbour Shop',
      'Showroom Security &amp; Cleaning',
      '/expenses/EXP-2026-007',
      'Cards',
      'List',
    ]) {
      assert.ok(listHtml.includes(token), `Missing "${token}" on ExpensesPage`)
    }

    // 2. Empty state renders cleanly
    const emptyHtml = renderAt('/expenses', '/expenses', h(listMod.ExpensesPage), { expenses: [] })
    assert.ok(emptyHtml.includes('No expenses recorded yet'))

    // 3. Detail view renders full metadata, notes, recordedBy, vendor summary, and Print Voucher
    const detailHtml = renderAt(
      '/expenses/EXP-2026-007',
      '/expenses/:id',
      h(detailMod.ExpenseDetailPage),
    )
    for (const token of [
      'Showroom Security &amp; Cleaning',
      'INV-SP-442',
      'Ama Osei',
      'Includes weekend deep clean.',
      'Vendor Spend Summary',
      'Print Voucher',
      'Mark Paid',
    ]) {
      assert.ok(detailHtml.includes(token), `Missing "${token}" on ExpenseDetailPage`)
    }

    // 4. Invalid detail & edit IDs show Expense not found
    const badDetailHtml = renderAt(
      '/expenses/missing',
      '/expenses/:id',
      h(detailMod.ExpenseDetailPage),
    )
    assert.ok(badDetailHtml.includes('Expense not found'))

    const badEditHtml = renderAt(
      '/expenses/missing/edit',
      '/expenses/:id/edit',
      h(formMod.ExpenseFormPage),
    )
    assert.ok(badEditHtml.includes('Expense not found'))

    // 5. New form renders 12-col sections, live workspace shops, vendor autocomplete & preview
    const newFormHtml = renderAt('/expenses/new', '/expenses/new', h(formMod.ExpenseFormPage))
    for (const token of [
      'Expense Details',
      'Payment &amp; Status',
      'Reference &amp; Notes',
      'Expense Preview',
      'Save &amp; Record Another',
      'Tema Harbour Shop',
      'Accra Distributors Ltd',
    ]) {
      assert.ok(newFormHtml.includes(token), `Missing "${token}" on ExpenseFormPage`)
    }
  } finally {
    await server.close()
  }
})
