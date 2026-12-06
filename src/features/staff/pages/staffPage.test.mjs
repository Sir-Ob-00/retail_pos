import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

const BRANCHES = [
  {
    id: 'br_osu_01',
    name: 'Osu Flagship Store',
    code: 'OSU-01',
    city: 'Accra',
    region: 'Greater Accra',
    address: '14 Oxford Street, Osu',
    phone: '+233 30 276 4100',
    manager: 'Ama Boateng',
    status: 'Active',
    isHeadquarters: true,
    tillsCount: 2,
    staffCount: 4,
    todaySales: 6200,
    mtdSales: 120000,
  },
  {
    id: 'br_airport_02',
    name: 'Airport City Mall',
    code: 'AIR-02',
    city: 'Accra',
    region: 'Greater Accra',
    address: 'Airport City Retail Annex',
    phone: '+233 30 278 9200',
    manager: 'Yaw Osei',
    status: 'Active',
    isHeadquarters: false,
    tillsCount: 1,
    staffCount: 2,
    todaySales: 3800,
    mtdSales: 75000,
  },
]

const STAFF = [
  {
    id: 'stf_01',
    name: 'Kwame Mensah',
    email: 'owner@retailpos.gh',
    role: 'Owner',
    branches: ['All Branches'],
    mfaEnabled: true,
    status: 'Active',
    acceptedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'stf_02',
    name: 'Ama Boateng',
    email: 'manager@retailpos.gh',
    role: 'Branch Manager',
    branches: ['Osu Flagship Store'],
    mfaEnabled: true,
    status: 'Active',
    acceptedAt: '2026-01-14T09:00:00Z',
  },
  {
    id: 'stf_05',
    name: 'Esi Tetteh',
    email: 'sales@retailpos.gh',
    role: 'Sales Person',
    branches: ['Airport City Mall'],
    mfaEnabled: false,
    status: 'Active',
    acceptedAt: '2026-02-01T10:00:00Z',
  },
  {
    id: 'stf_06',
    name: 'Nii Armah',
    email: 'stock@retailpos.gh',
    role: 'Stockkeeper',
    branches: ['Osu Flagship Store', 'Airport City Mall'],
    mfaEnabled: false,
    status: 'Revoked',
    acceptedAt: '2026-02-05T10:00:00Z',
  },
]

test('staff module pages, direct addStaff workflow, and permissions', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      { WorkspaceDataContext },
      { WorkspaceDataProvider },
      { useWorkspaceData },
      { AuthContext },
      { DemoContext },
      { createDemoState },
      { StaffPage },
      { StaffDetailPage },
      { StaffFormPage },
      { canVisit },
      { STAFF_ROLES },
    ] = await Promise.all([
      load('app/context/workspaceDataDef.ts'),
      load('app/context/WorkspaceDataProvider.tsx'),
      load('app/context/useWorkspaceData.ts'),
      load('features/auth/context/authContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'),
      load('features/demo/data/createDemoState.ts'),
      load('features/staff/pages/StaffPage.tsx'),
      load('features/staff/pages/StaffDetailPage.tsx'),
      load('features/staff/pages/StaffFormPage.tsx'),
      load('features/auth/lib/permissions.ts'),
      load('features/staff/lib/staffHelpers.ts'),
    ])

    await t.test('route permissions allow business_owner on /staff/new, /staff/:id, and /staff/:id/edit', () => {
      for (const path of ['/staff', '/staff/new', '/staff/invite', '/staff/stf_02', '/staff/stf_02/edit']) {
        assert.equal(canVisit('business_owner', path), true, `business_owner should visit ${path}`)
        assert.equal(canVisit('cashier', path), false, `cashier should not visit ${path}`)
        assert.equal(canVisit('branch_manager', path), false, `branch_manager should not visit ${path}`)
      }
    })

    await t.test('StaffPage renders Add Staff CTA, 4 KPI cards, all 5 roles, and card view by default', () => {
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff'] },
          h(
            WorkspaceDataContext.Provider,
            { value: { staff: STAFF, branches: BRANCHES, planMaxStaff: 10 } },
            h(StaffPage),
          ),
        ),
      )

      assert.ok(html.includes('Staff &amp; Roles'))
      assert.ok(html.includes('Add Staff'))
      assert.ok(html.includes('href="/staff/new"'))
      assert.ok(!html.includes('Invite Staff'))
      for (const kpi of ['Total Staff', 'Active', 'MFA Enabled', 'Revoked']) {
        assert.ok(html.includes(kpi), `missing KPI ${kpi}`)
      }
      for (const role of STAFF_ROLES) {
        assert.ok(html.includes(role.value), `missing role ${role.value}`)
      }
      assert.ok(html.includes('Cards'))
      assert.ok(html.includes('List'))
      assert.ok(html.includes('href="/staff/stf_02"'))
      assert.ok(html.includes('href="/staff/stf_02/edit"'))
    })

    await t.test('StaffPage renders clean empty state when no staff exist', () => {
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff'] },
          h(
            WorkspaceDataContext.Provider,
            { value: { staff: [], branches: BRANCHES, planMaxStaff: 10 } },
            h(StaffPage),
          ),
        ),
      )

      assert.ok(html.includes('No staff members added yet'))
      assert.ok(html.includes('href="/staff/new"'))
    })

    await t.test('StaffDetailPage renders profile, role permissions, linked shops, and missing guard', () => {
      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff/stf_02'] },
          h(
            WorkspaceDataContext.Provider,
            { value: { staff: STAFF, branches: BRANCHES, toggleRevokeStaff: () => 'Revoked' } },
            h(Routes, null, h(Route, { path: '/staff/:id', element: h(StaffDetailPage) })),
          ),
        ),
      )

      assert.ok(html.includes('Ama Boateng'))
      assert.ok(html.includes('manager@retailpos.gh'))
      assert.ok(html.includes('Member Information'))
      assert.ok(html.includes('Role Permissions'))
      assert.ok(html.includes('Assigned Shops (1)'))
      assert.ok(html.includes('href="/branches/br_osu_01"'))
      assert.ok(html.includes('href="/staff/stf_02/edit"'))
      assert.ok(html.includes('Revoke Access'))
      assert.ok(!html.includes('Tills'))

      const missingHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff/unknown_id'] },
          h(
            WorkspaceDataContext.Provider,
            { value: { staff: STAFF, branches: BRANCHES } },
            h(Routes, null, h(Route, { path: '/staff/:id', element: h(StaffDetailPage) })),
          ),
        ),
      )
      assert.ok(missingHtml.includes('Staff member not found.'))
    })

    await t.test('StaffFormPage renders Add Staff and Edit Staff modes plus missing guard', () => {
      const addHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff/new'] },
          h(
            WorkspaceDataContext.Provider,
            {
              value: {
                staff: STAFF,
                branches: BRANCHES,
                planMaxStaff: 10,
                isCreationBlocked: false,
                subscription: { status: 'Active' },
                addStaff: () => STAFF[0],
                updateStaff: () => {},
              },
            },
            h(Routes, null, h(Route, { path: '/staff/new', element: h(StaffFormPage) })),
          ),
        ),
      )

      assert.ok(addHtml.includes('Add Staff Member'))
      assert.ok(addHtml.includes('Save &amp; Add Another'))
      assert.ok(addHtml.includes('Staff Preview'))
      assert.ok(addHtml.includes('Assign all active shops'))
      assert.ok(addHtml.includes('Two-Factor Authentication (MFA)'))
      for (const role of STAFF_ROLES) {
        assert.ok(addHtml.includes(role.value), `missing role option ${role.value}`)
      }

      const editHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff/stf_02/edit'] },
          h(
            WorkspaceDataContext.Provider,
            {
              value: {
                staff: STAFF,
                branches: BRANCHES,
                planMaxStaff: 10,
                isCreationBlocked: false,
                subscription: { status: 'Active' },
                addStaff: () => STAFF[0],
                updateStaff: () => {},
              },
            },
            h(Routes, null, h(Route, { path: '/staff/:id/edit', element: h(StaffFormPage) })),
          ),
        ),
      )

      assert.ok(editHtml.includes('Edit Staff · Ama Boateng'))
      assert.ok(editHtml.includes('Save Changes'))
      assert.ok(!editHtml.includes('Save &amp; Add Another'))

      const missingHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/staff/not_found/edit'] },
          h(
            WorkspaceDataContext.Provider,
            { value: { staff: STAFF, branches: BRANCHES, planMaxStaff: 10 } },
            h(Routes, null, h(Route, { path: '/staff/:id/edit', element: h(StaffFormPage) })),
          ),
        ),
      )
      assert.ok(missingHtml.includes('Staff member not found.'))
    })

    await t.test('WorkspaceDataProvider.addStaff creates Active member directly and rejects duplicate email', () => {
      let api = null
      const Capture = () => {
        api = useWorkspaceData()
        return null
      }
      const demoBranches = [{ id: 'br_osu', name: 'Osu Flagship Store', code: 'OSU-01', status: 'Active' }]
      const session = {
        activeBusiness: {
          businessId: 'biz_test',
          businessName: 'Test Retail',
          role: 'business_owner',
          currency: 'GHS',
          timezone: 'Africa/Accra',
          branches: demoBranches,
        },
        activeBranch: demoBranches[0],
      }

      renderToStaticMarkup(
        h(
          AuthContext.Provider,
          { value: { user: { fullName: 'Kwame Mensah', email: 'owner@retailpos.gh' }, session } },
          h(
            DemoContext.Provider,
            { value: { state: createDemoState('biz_test', demoBranches), mutate: () => {} } },
            h(WorkspaceDataProvider, null, h(Capture)),
          ),
        ),
      )

      assert.ok(api, 'WorkspaceDataContext should mount')
      assert.equal(typeof api.addStaff, 'function')

      const created = api.addStaff({
        name: '  Abena Koomson  ',
        email: 'ABENA@retailpos.gh',
        role: 'Sales Person',
        branches: ['Osu Flagship Store'],
        mfaEnabled: true,
      })

      assert.equal(created.name, 'Abena Koomson')
      assert.equal(created.email, 'abena@retailpos.gh')
      assert.equal(created.status, 'Active')
      assert.equal(created.mfaEnabled, true)
      assert.ok(created.acceptedAt)

      assert.throws(
        () =>
          api.addStaff({
            name: 'Duplicate Owner',
            email: 'OWNER@apexretail.example',
            role: 'Cashier',
            branches: ['Osu Flagship Store'],
          }),
        /already exists/,
      )
    })
  } finally {
    await server.close()
  }
})
