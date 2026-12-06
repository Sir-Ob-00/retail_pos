import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('reports helpers, upgraded page, payment mix, and fixed category pagination work cleanly', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      auth,
      demo,
      salesCtx,
      settingsCtx,
      workspaceCtx,
      seed,
      operations,
      shiftsLib,
      reporting,
      helpers,
      tablesMod,
      reportsMod,
      dashChartsMod,
    ] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'),
      load('features/sales/context/SalesProvider.tsx'),
      load('features/settings/context/SettingsProvider.tsx'),
      load('app/context/workspaceDataDef.ts'),
      load('features/demo/data/createDemoState.ts'),
      load('features/demo/lib/operations.ts'),
      load('features/sales/context/shiftLedger.ts'),
      load('features/demo/lib/reporting.ts'),
      load('features/reports/lib/reportHelpers.ts'),
      load('features/reports/components/ReportTablesSection.tsx'),
      load('features/reports/pages/ReportsPage.tsx'),
      load('features/dashboard/components/DashboardCharts.tsx'),
    ])

    // 1. Smart Y-axis ticks (no 0k bug for amounts under 1,000)
    assert.equal(helpers.formatChartTick(250), '250')
    assert.equal(helpers.formatChartTick(1500), '1.5k')
    assert.equal(helpers.formatChartTick(12000), '12k')
    assert.equal(helpers.formatChartTick(1500000), '1.5M')

    // 2. Period deltas
    assert.deepEqual(helpers.computePeriodDelta(120, 100), {
      label: '+20% vs prior period',
      direction: 'up',
    })
    assert.deepEqual(helpers.computePeriodDelta(80, 100), {
      label: '-20% vs prior period',
      direction: 'down',
    })

    // 3. Full ReportsPage render with shared state + expenses
    const branches = [{ id: 'a', name: 'Shop A', code: 'A-01' }]
    const actor = {
      id: 'owner',
      name: 'Owner',
      businessId: 'biz-rep',
      branchIds: ['a'],
      role: 'business_owner',
    }
    const business = {
      businessId: actor.businessId,
      businessName: 'Apex Retail',
      branches,
      currency: 'GHS',
      timezone: 'Africa/Accra',
      role: actor.role,
    }
    const at = new Date().toISOString()
    const today = reporting.businessDate(new Date(at), 'Africa/Accra')
    let state = seed.createDemoState(actor.businessId, branches)
    state = {
      ...state,
      shifts: shiftsLib.openShift(state.shifts, {
        id: 'SHF-RENDER',
        businessId: actor.businessId,
        branchId: 'a',
        branchName: 'Shop A',
        tillCode: 'A-TILL-01',
        cashierId: actor.id,
        cashierName: 'Ama Mensah',
        currency: 'GHS',
        openedAt: at,
        openingFloat: 50,
        cashSales: 100,
        cashRefunds: 0,
        nonCashSales: 0,
        saleCount: 1,
      }),
    }
    const prod = {
      id: 'rep-prod-1',
      name: 'Report Test Product',
      sku: 'REP-01',
      barcode: 'REP-BC-01',
      price: 110,
      category: 'Accessories',
      reorderThreshold: 5,
      trackStock: false,
      status: 'Active',
      image: '',
    }
    state = operations.saveProduct(state, prod, actor)
    state = operations.postSale(
      state,
      {
        id: 'REC-REP-1',
        saleUuid: 'rep-sale-1',
        businessId: actor.businessId,
        branchId: 'a',
        branchName: 'Shop A',
        branchCode: 'A-01',
        tillCode: 'A-TILL-01',
        tillName: 'Counter',
        shiftId: 'SHF-RENDER',
        cashierName: 'Ama Mensah',
        cashierAvatar: '',
        date: today,
        dateLabel: 'Today',
        dateGroup: 'today',
        postedAt: at,
        time: '12:00 PM',
        tender: 'Mobile Money',
        amountTendered: 100,
        changeGiven: 0,
        subtotal: 110,
        discountAmount: 10,
        taxAmount: 0,
        totalAmount: 100,
        refundedAmount: 0,
        status: 'Confirmed',
        syncState: 'synced',
        reprintCount: 0,
        lines: [
          {
            id: 'l1',
            productId: prod.id,
            name: prod.name,
            sku: prod.sku,
            image: '',
            category: prod.category,
            quantity: 1,
            unitPrice: 110,
            taxRatePercent: 0,
            refundedQty: 0,
          },
        ],
        refunds: [],
      },
      actor,
    )

    const wsValue = {
      expenses: [
        {
          id: 'EXP-1',
          title: 'Shop Power',
          category: 'Utilities & Internet',
          branchId: 'a',
          branchName: 'Shop A',
          vendor: 'ECG',
          amount: 40,
          date: today,
          paymentMethod: 'Mobile Money',
          status: 'Paid',
          createdBy: 'Ama Mensah',
        },
      ],
    }

    const html = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(
          auth.AuthContext.Provider,
          {
            value: {
              session: {
                user: { id: actor.id, fullName: actor.name },
                activeBusiness: business,
                activeBranch: branches[0],
              },
              user: { id: actor.id, fullName: actor.name },
            },
          },
          h(
            demo.DemoContext.Provider,
            { value: { state, mutate: () => {} } },
            h(
              settingsCtx.SettingsProvider,
              {},
              h(
                workspaceCtx.WorkspaceDataContext.Provider,
                { value: wsValue },
                h(salesCtx.SalesProvider, {}, h(reportsMod.ReportsPage)),
              ),
            ),
          ),
        ),
      ),
    )

    for (const token of [
      'Reports &amp; Analytics',
      'Gross Sales',
      'Net Sales',
      'Refunds',
      'Tax (Net)',
      'Payment Methods',
      'Mobile Money',
      'Operating Profit',
      'Branches Performance',
      'Expenses vs. Sales',
      '100.00',
      '60.00',
      'SHF-RENDER',
      'Custom Range',
      'All Shops',
    ]) {
      assert.ok(html.includes(token), `Missing "${token}" on ReportsPage`)
    }

    // 3b. DashboardCharts also renders Branches Performance and Expenses vs. Sales
    const dashHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(
          auth.AuthContext.Provider,
          {
            value: {
              session: {
                user: { id: actor.id, fullName: actor.name },
                activeBusiness: business,
                activeBranch: branches[0],
              },
              user: { id: actor.id, fullName: actor.name },
            },
          },
          h(
            demo.DemoContext.Provider,
            { value: { state, mutate: () => {} } },
            h(
              workspaceCtx.WorkspaceDataContext.Provider,
              { value: wsValue },
              h(dashChartsMod.DashboardCharts, {
                currency: 'GHS',
                selectedBranchId: 'all',
                datePreset: '7days',
              }),
            ),
          ),
        ),
      ),
    )
    assert.ok(dashHtml.includes('Branches Performance'))
    assert.ok(dashHtml.includes('Expenses vs. Sales'))

    // 3c. Branch & Expense-vs-Sales helper math
    const branchRows = helpers.summarizeByBranch(
      state.sales,
      [],
      wsValue.expenses,
      [
        { id: 'a', name: 'Shop A' },
        { id: 'b', name: 'Shop B' },
      ],
      { start: today, end: today },
      'all',
    )
    assert.equal(branchRows.length, 2)
    assert.equal(branchRows[0].branchId, 'a')
    assert.equal(branchRows[0].netSales, 100)
    assert.equal(branchRows[0].expenses, 40)
    assert.equal(branchRows[0].profit, 60)

    const series = helpers.buildExpenseVsSalesSeries(
      [{ date: today, branchId: 'a', branch: 'Shop A', net: 100 }],
      wsValue.expenses,
      { start: today, end: today },
      'all',
    )
    assert.equal(series.length, 1)
    assert.equal(series[0].sales, 100)
    assert.equal(series[0].expenses, 40)
    assert.equal(series[0].profit, 60)
    assert.ok(
      !html.includes('Cashier shifts from this demo'),
      'Legacy demo shift block should be removed',
    )

    // 4. Category Mix pagination slices to pageSize (fixes unpaginated rendering bug)
    const manyCategories = Array.from({ length: 10 }, (_, idx) => ({
      category: `Category-${idx + 1}`,
      units: idx + 1,
      revenue: (idx + 1) * 100,
      share: 10,
    }))
    const catHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(tablesMod.ReportTablesSection, {
          activeTab: 'categories',
          onTabChange: () => {},
          currency: 'GHS',
          shifts: [],
          dailyRows: [],
          categoryRows: manyCategories,
          currentPage: 2,
          pageSize: 8,
          onPageChange: () => {},
          onPageSizeChange: () => {},
        }),
      ),
    )
    assert.ok(catHtml.includes('Category-9'))
    assert.ok(catHtml.includes('Category-10'))
    assert.ok(!catHtml.includes('Category-1<'))

    // 5. Sales Summary includes Discount column
    const salesHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(tablesMod.ReportTablesSection, {
          activeTab: 'sales',
          onTabChange: () => {},
          currency: 'GHS',
          shifts: [],
          dailyRows: [
            {
              date: today,
              branchId: 'a',
              branch: 'Shop A',
              gross: 110,
              discount: 10,
              tax: 0,
              refunds: 0,
              net: 100,
            },
          ],
          categoryRows: [],
          currentPage: 1,
          pageSize: 8,
          onPageChange: () => {},
          onPageSizeChange: () => {},
        }),
      ),
    )
    assert.ok(salesHtml.includes('Discount'))
    assert.ok(salesHtml.includes('-10.00'))
  } finally {
    await server.close()
  }
})
