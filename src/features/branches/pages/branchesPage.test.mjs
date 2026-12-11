import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

test('branches directory, detail view, form, helpers, and permissions render cleanly', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, wsCtx, perms, helpers, listMod, detailMod, formMod] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/auth/lib/permissions.ts'),
      load('features/branches/lib/branchHelpers.ts'),
      load('features/branches/pages/BranchesPage.tsx'),
      load('features/branches/pages/BranchDetailPage.tsx'),
      load('features/branches/pages/BranchFormPage.tsx'),
    ])

    // 1. Auto branch code avoids collisions
    assert.equal(helpers.generateBranchCode('Kumasi Adum', ['OSU-01']), 'KUA-02')
    assert.equal(helpers.generateBranchCode('Kumasi Adum', ['KUA-02']), 'KUA-03')

    // 2. Permissions gate /branches/:id and /branches/:id/edit to business_owner
    assert.equal(perms.canVisit('branch_manager', '/branches/br_osu_01'), false)
    assert.equal(perms.canVisit('business_owner', '/branches/br_osu_01'), true)
    assert.equal(perms.canVisit('business_owner', '/branches/br_osu_01/edit'), true)

    const branches = [
      {
        id: 'br_osu_01',
        name: 'Osu Flagship Store',
        code: 'OSU-01',
        city: 'Accra',
        address: '14 Oxford Street, Osu',
        manager: 'Ama Osei',
        tillsCount: 2,
        staffCount: 4,
        openShifts: 0,
        isHeadquarters: true,
        status: 'Active',
      },
      {
        id: 'br_eastlegon_03',
        name: 'East Legon Pop-Up',
        code: 'ELG-03',
        city: 'Accra',
        address: 'Boundary Road, East Legon',
        manager: 'Unassigned',
        tillsCount: 0,
        staffCount: 0,
        openShifts: 0,
        isHeadquarters: false,
        status: 'Archived',
      },
    ]

    const staff = [
      {
        id: 'stf_1',
        name: 'Ama Osei',
        email: 'ama@shop.test',
        role: 'Branch Manager',
        branches: ['Osu Flagship Store'],
        mfaEnabled: true,
        status: 'Active',
      },
      {
        id: 'stf_2',
        name: 'Kofi Mensah',
        email: 'kofi@shop.test',
        role: 'Cashier',
        branches: ['Osu Flagship Store'],
        mfaEnabled: false,
        status: 'Active',
      },
    ]

    const expenses = [
      {
        id: 'EXP-10',
        title: 'Osu Showroom Rent',
        category: 'Rent',
        branchId: 'br_osu',
        branchName: 'Osu Flagship Store',
        vendor: 'Oxford Properties',
        amount: 6500,
        date: '2026-12-01',
        paymentMethod: 'Bank Transfer',
        status: 'Recurring',
        createdBy: 'Owner',
      },
    ]

    const session = {
      user: { id: 'u1', email: 'owner@shop.test', fullName: 'Owner', memberships: [] },
      activeBusiness: {
        businessId: 'biz_br_test',
        businessName: 'Apex Retail',
        role: 'business_owner',
        currency: 'GHS',
        timezone: 'UTC',
        branches: [],
      },
    }

    const wsValue = {
      branches,
      staff,
      expenses,
      planMaxShops: 5,
      currentPlan: { name: 'Growth' },
      subscription: { status: 'Active' },
      isCreationBlocked: false,
      getBranchArchiveBlockers: () => [],
      toggleArchiveBranch: () => ({ ok: true, message: 'Updated' }),
      addBranch: () => branches[0],
      updateBranch: () => {},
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
              wsCtx.WorkspaceDataContext.Provider,
              { value: { ...wsValue, ...overrideWs } },
              h(Routes, {}, h(Route, { path: routePath, element })),
            ),
          ),
        ),
      )

    // 3. Directory renders header, 4 compact KPIs, cards switcher, and live staff count (2)
    const listHtml = renderAt('/branches', '/branches', h(listMod.BranchesPage))
    for (const token of [
      'Shops &amp; Branches',
      'Active Shops',
      'Archived Shops',
      'Assigned Staff',
      'Plan Tier',
      'Growth',
      'Osu Flagship Store',
      '2 staff',
      'Cards',
      'List',
    ]) {
      assert.ok(listHtml.includes(token), `Missing "${token}" on BranchesPage`)
    }
    assert.ok(!listHtml.includes('Active Tills'), 'Legacy Active Tills KPI should be removed')

    // 4. Empty state renders cleanly
    const emptyHtml = renderAt('/branches', '/branches', h(listMod.BranchesPage), { branches: [] })
    assert.ok(emptyHtml.includes('No shops configured yet'))

    // 5. Detail page renders shop info, assigned staff, archive readiness, and shop expenses
    const detailHtml = renderAt(
      '/branches/br_osu_01',
      '/branches/:id',
      h(detailMod.BranchDetailPage),
    )
    for (const token of [
      'Osu Flagship Store',
      'Shop Information',
      'Archive Readiness',
      'Assigned Staff (2)',
      'Kofi Mensah',
      'Osu Showroom Rent',
      '6,500.00',
    ]) {
      assert.ok(detailHtml.includes(token), `Missing "${token}" on BranchDetailPage`)
    }

    // 6. Invalid IDs show Shop not found
    const badDetail = renderAt('/branches/missing', '/branches/:id', h(detailMod.BranchDetailPage))
    assert.ok(badDetail.includes('Shop not found'))
    const badEdit = renderAt('/branches/missing/edit', '/branches/:id/edit', h(formMod.BranchFormPage))
    assert.ok(badEdit.includes('Shop not found'))

    // 7. New form renders 12-col layout, HQ switch, Auto code, manager suggestions & preview
    const newFormHtml = renderAt('/branches/new', '/branches/new', h(formMod.BranchFormPage))
    for (const token of [
      'Shop Identity',
      'Location &amp; Management',
      'Shop Preview',
      'Headquarters Location (HQ)',
      'Auto',
      'Ama Osei',
    ]) {
      assert.ok(newFormHtml.includes(token), `Missing "${token}" on BranchFormPage`)
    }
  } finally {
    await server.close()
  }
})
