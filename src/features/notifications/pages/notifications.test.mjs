import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('notifications respect role permissions, In-App mute preferences, and upgraded UI', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, context, dataMod, pageMod, headerMod] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/notifications/data/initialNotifications.ts'),
      load('features/notifications/pages/NotificationsPage.tsx'),
      load('layouts/components/DashboardHeader.tsx'),
    ])

    const { INITIAL_NOTIFICATIONS, INITIAL_NOTIFICATION_SETTINGS, getVisibleUnreadCount } = dataMod

    // 1. Cashier cannot access Reports, Inventory, Transfers, or Subscriptions alerts
    const cashierUnread = getVisibleUnreadCount(
      INITIAL_NOTIFICATIONS,
      'merchant',
      'cashier',
      INITIAL_NOTIFICATION_SETTINGS.preferences,
    )
    const ownerUnread = getVisibleUnreadCount(
      INITIAL_NOTIFICATIONS,
      'merchant',
      'business_owner',
      INITIAL_NOTIFICATION_SETTINGS.preferences,
    )
    assert.equal(ownerUnread, 4)
    assert.equal(cashierUnread, 1) // Only System (/pos) — Audit/Reports/Inventory/Billing hidden

    // 2. Muting Inventory In-App lowers unread count for Business Owner
    const mutedInventoryPrefs = INITIAL_NOTIFICATION_SETTINGS.preferences.map((p) =>
      p.scope === 'merchant' && p.category === 'Inventory' ? { ...p, inApp: false } : p,
    )
    const ownerMutedUnread = getVisibleUnreadCount(
      INITIAL_NOTIFICATIONS,
      'merchant',
      'business_owner',
      mutedInventoryPrefs,
    )
    assert.equal(ownerMutedUnread, 3)

    const branches = [{ id: 'b1', name: 'Main Shop', code: 'MAIN' }]
    const makeSession = (role) => ({
      user: { id: 'u1', email: 'user@shop.test', fullName: 'Ama Mensah', memberships: [] },
      activeBusiness: {
        businessId: 'biz_ntf_test',
        businessName: 'Apex Retail',
        role,
        currency: 'GHS',
        timezone: 'UTC',
        branches,
      },
      activeBranch: branches[0],
    })

    const makeWs = (preferences = INITIAL_NOTIFICATION_SETTINGS.preferences) => ({
      notifications: INITIAL_NOTIFICATIONS,
      notificationSettings: { ...INITIAL_NOTIFICATION_SETTINGS, preferences },
      branches: [],
      planMaxShops: 3,
      exceptions: [],
      markNotificationRead: () => {},
      markAllNotificationsRead: () => {},
      toggleNotificationArchive: () => {},
      archiveReadNotifications: () => 0,
      toggleNotificationPin: () => {},
      deleteNotification: () => {},
      clearArchivedNotifications: () => {},
      updateNotificationPreference: () => {},
      updateNotificationSettings: () => {},
      resetNotificationPreferences: () => {},
    })

    const renderPage = (role, preferences) =>
      renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/notifications'] },
          h(
            auth.AuthContext.Provider,
            { value: { session: makeSession(role), user: makeSession(role).user } },
            h(
              context.WorkspaceDataContext.Provider,
              { value: makeWs(preferences) },
              h(pageMod.NotificationsPage),
            ),
          ),
        ),
      )

    // 3. Cashier feed hides restricted alerts (Low Stock / Cash Shift Reports / Audit / Subscription)
    const cashierHtml = renderPage('cashier')
    assert.ok(cashierHtml.includes('POS Terminal v2.4.1'))
    assert.ok(!cashierHtml.includes('Operational Exceptions Waiting for Review'))
    assert.ok(!cashierHtml.includes('Low Stock Alert'))
    assert.ok(!cashierHtml.includes('December Growth Plan Renewal Confirmed'))
    assert.ok(!cashierHtml.includes('Search alerts, references, companies...'))
    assert.ok(cashierHtml.includes('Search alerts, references, sources...'))

    // 4. Owner feed shows muted banner and hides Low Stock Alert when Inventory In-App is disabled
    const mutedOwnerHtml = renderPage('business_owner', mutedInventoryPrefs)
    assert.ok(mutedOwnerHtml.includes('In-App alerts are muted for'))
    assert.ok(mutedOwnerHtml.includes('Stock &amp; Transfers'))
    assert.ok(!mutedOwnerHtml.includes('Low Stock Alert at Osu Flagship Store'))
    assert.ok(mutedOwnerHtml.includes('Archive Read'))
    assert.ok(mutedOwnerHtml.includes('Cards'))
    assert.ok(mutedOwnerHtml.includes('List'))

    // 5. Header unread badge reflects muted count (3 instead of 4)
    const headerHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        { initialEntries: ['/dashboard'] },
        h(
          auth.AuthContext.Provider,
          {
            value: {
              session: makeSession('business_owner'),
              user: makeSession('business_owner').user,
              switchBusiness: () => {},
              switchBranch: () => {},
              logout: () => {},
            },
          },
          h(
            context.WorkspaceDataContext.Provider,
            { value: makeWs(mutedInventoryPrefs) },
            h(headerMod.DashboardHeader, { onToggleMobileSidebar: () => {} }),
          ),
        ),
      ),
    )
    assert.ok(headerHtml.includes('Notifications (3 unread)'))
  } finally {
    await server.close()
  }
})
