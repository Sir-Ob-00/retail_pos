import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('audit helpers, upgraded AuditHistoryPage, and inline ExceptionReviewCards render cleanly', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, demo, wsCtx, helpers, cardsMod, pageMod] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('features/demo/context/demoContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/audit/lib/auditHelpers.ts'),
      load('features/audit/components/ExceptionReviewCards.tsx'),
      load('features/audit/pages/AuditHistoryPage.tsx'),
    ])

    // 1. Safe date formatting and date window checks
    assert.equal(helpers.formatAuditTimestamp('not-a-date'), 'Time unavailable')
    assert.equal(helpers.formatAuditTimestamp(undefined), 'Time unavailable')
    const nowMs = Date.parse('2026-12-06T12:00:00Z')
    assert.equal(helpers.isWithinDateWindow('2026-12-05T12:00:00Z', '7days', nowMs), true)
    assert.equal(helpers.isWithinDateWindow('2026-11-01T12:00:00Z', '7days', nowMs), false)
    assert.equal(helpers.isWithinDateWindow('2026-11-01T12:00:00Z', 'all', nowMs), true)

    const branches = [{ id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01', status: 'Active' }]
    const makeSession = (role) => ({
      user: { id: 'u_mgr', email: 'mgr@shop.test', fullName: 'Ama Mensah', memberships: [] },
      activeBusiness: {
        businessId: 'biz_aud',
        businessName: 'Apex Retail',
        role,
        currency: 'GHS',
        timezone: 'UTC',
        branches,
      },
      activeBranch: branches[0],
    })

    const auditLogs = [
      {
        id: 'AUD-1',
        timestamp: '2026-12-06T08:00:00Z',
        category: 'Stock',
        action: 'Delivery Received',
        summary: 'Posted GRN-100 (+10 units)',
        actor: 'Ama Mensah',
        role: 'Business Owner',
        branchName: 'Osu Flagship',
        entityRef: 'GRN-100',
        details: 'Ref: DN-100',
      },
    ]

    const pendingApproval = {
      id: 'APR-901',
      businessId: 'biz_aud',
      branchId: 'br_osu',
      requestedById: 'u_staff',
      requestedBy: 'Kofi Stock',
      requestedAt: '2026-12-06T07:30:00Z',
      summary: 'Adjust damaged keyboard (-1)',
      reason: 'Damaged in transit',
      status: 'Pending',
      payload: {
        kind: 'stock_adjustment',
        balanceId: 'bal_1',
        delta: -1,
        revision: 1,
        movementType: 'Adjusted',
      },
    }

    const exceptions = [
      {
        id: 'ADJ-APR-901',
        type: 'Manual Adjustment',
        severity: 'High',
        status: 'Open',
        branchId: 'br_osu',
        branchName: 'Osu Flagship',
        referenceId: 'APR-901',
        relatedId: 'APR-901',
        summary: 'Adjust damaged keyboard (-1)',
        details: 'Damaged in transit · Approval status: Pending',
        createdAt: '2026-12-06T07:30:00Z',
        reportedBy: 'Kofi Stock',
        actionPath: '/audit',
      },
    ]

    const renderPage = (role) =>
      renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/audit'] },
          h(
            auth.AuthContext.Provider,
            { value: { session: makeSession(role), user: makeSession(role).user } },
            h(
              demo.DemoContext.Provider,
              { value: { state: { approvals: [pendingApproval] }, mutate: () => {} } },
              h(
                wsCtx.WorkspaceDataContext.Provider,
                {
                  value: {
                    auditLogs,
                    exceptions,
                    branches,
                    resolveException: () => {},
                  },
                },
                h(pageMod.AuditHistoryPage),
              ),
            ),
          ),
        ),
      )

    // 2. Merchant view hides Platform category and renders upgraded UI
    const ownerHtml = renderPage('business_owner')
    for (const token of [
      'Audit &amp; Exceptions',
      'Audit Events',
      'Open Exceptions',
      'High Severity',
      'Resolved',
      'All Shops',
      'Last 7 Days',
      'Export Audit CSV',
      'Print',
      'Cards',
      'List',
      'Delivery Received',
    ]) {
      assert.ok(ownerHtml.includes(token), `Missing "${token}" on AuditHistoryPage`)
    }
    assert.ok(!ownerHtml.includes('<option value="Platform">'), 'Platform category should be hidden for merchants')

    // Super Admin sees Platform category
    const superHtml = renderPage('platform_operator')
    assert.ok(superHtml.includes('<option value="Platform">'))

    // 3. Inline Approve & Post / Reject buttons render for another manager, blocked for self
    const reviewerHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(cardsMod.ExceptionReviewCards, {
          exceptions,
          approvals: [pendingApproval],
          canReviewApprovals: true,
          currentUserId: 'u_mgr',
          hasFilters: false,
          onResetFilters: () => {},
          onResolveException: () => true,
          onReviewAdjustment: () => true,
        }),
      ),
    )
    assert.ok(reviewerHtml.includes('Approve &amp; Post'))
    assert.ok(reviewerHtml.includes('Reject'))

    const selfHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        {},
        h(cardsMod.ExceptionReviewCards, {
          exceptions,
          approvals: [pendingApproval],
          canReviewApprovals: true,
          currentUserId: 'u_staff',
          hasFilters: false,
          onResetFilters: () => {},
          onResolveException: () => true,
          onReviewAdjustment: () => true,
        }),
      ),
    )
    assert.ok(selfHtml.includes('A different manager must approve or reject your own adjustment'))
    assert.ok(!selfHtml.includes('Approve &amp; Post'))
  } finally {
    await server.close()
  }
})
