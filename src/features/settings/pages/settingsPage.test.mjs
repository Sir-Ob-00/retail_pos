import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('settings helpers and SettingsPage tabs render cleanly', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      helpers,
      { DEFAULT_SYSTEM_SETTINGS },
      { DEFAULT_THEME, THEME_PRESETS },
      { AuthContext },
      { SettingsContext },
      { ThemeContext },
      { SettingsPage },
    ] = await Promise.all([
      load('features/settings/lib/settingsHelpers.ts'),
      load('features/settings/context/settingsUtils.ts'),
      load('features/settings/context/themeUtils.ts'),
      load('features/auth/context/authContextDef.ts'),
      load('features/settings/context/settingsContextDef.ts'),
      load('features/settings/context/themeContextDef.ts'),
      load('features/settings/pages/SettingsPage.tsx'),
    ])

    await t.test('receipt tax math handles inclusive and exclusive pricing accurately', () => {
      const incl = helpers.calculateSampleReceiptTotals(420, 15, true)
      assert.equal(incl.total, 420)
      assert.equal(incl.tax, 54.78)
      assert.equal(incl.tender, 450)
      assert.equal(incl.changeDue, 30)

      const excl = helpers.calculateSampleReceiptTotals(420, 15, false)
      assert.equal(excl.tax, 63)
      assert.equal(excl.total, 483)
      assert.equal(excl.tender, 500)
      assert.equal(excl.changeDue, 17)
    })

    await t.test('hex validation, clamping, tab resolution, and snapshot theme merge', () => {
      assert.equal(helpers.isValidHexColor('#6B336F'), true)
      assert.equal(helpers.isValidHexColor('#12'), false)
      assert.equal(helpers.normalizeHexColor('abc', '#000000'), '#AABBCC')
      assert.equal(helpers.normalizeHexColor('xyz', '#6B336F'), '#6B336F')
      assert.equal(helpers.clampNumber(140, 0, 100, 15), 100)
      assert.equal(helpers.clampNumber(-5, 1, 50, 5), 1)
      assert.equal(helpers.resolveSettingsTab('receipt'), 'receipt')
      assert.equal(helpers.resolveSettingsTab('invalid'), 'theme')

      const customTheme = { ...DEFAULT_THEME, primaryColor: '#059669', activePreset: 'emerald' }
      const snap = helpers.buildSettingsSnapshot(DEFAULT_SYSTEM_SETTINGS, customTheme)
      assert.equal(snap.theme.primaryColor, '#059669')
      assert.equal(snap.theme.activePreset, 'emerald')

      const receiptHtml = helpers.buildTestReceiptHtml({
        ...DEFAULT_SYSTEM_SETTINGS,
        receipt: { ...DEFAULT_SYSTEM_SETTINGS.receipt, headerTradingName: 'Apex <script>' },
      })
      assert.ok(receiptHtml.includes('Apex &lt;script&gt;'))
      assert.ok(!receiptHtml.includes('<script>'))
      assert.ok(!receiptHtml.includes('Till 01'))
    })

    const renderTab = (tabQuery = '', overrideSettings = DEFAULT_SYSTEM_SETTINGS) =>
      renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: [`/settings${tabQuery}`] },
          h(
            AuthContext.Provider,
            {
              value: {
                session: {
                  activeBusiness: {
                    businessId: 'biz_custom_99',
                    businessName: 'Custom IT Retail',
                    role: 'business_owner',
                    currency: 'GHS',
                    timezone: 'Africa/Accra',
                    branches: [],
                  },
                },
              },
            },
            h(
              ThemeContext.Provider,
              {
                value: {
                  theme: DEFAULT_THEME,
                  presets: THEME_PRESETS,
                  setPrimaryColor: () => {},
                  setSidebarColor: () => {},
                  setAppBgColor: () => {},
                  setSurfaceColor: () => {},
                  setCustomTheme: () => {},
                  applyPreset: () => {},
                  resetToDefaultTheme: () => {},
                },
              },
              h(
                SettingsContext.Provider,
                {
                  value: {
                    settings: overrideSettings,
                    updateBusinessSettings: () => {},
                    updateReceiptSettings: () => {},
                    updatePosCheckoutSettings: () => {},
                    updateInventorySettings: () => {},
                    updateSecuritySettings: () => {},
                    resetAllSettingsToDefault: () => {},
                  },
                },
                h(SettingsPage),
              ),
            ),
          ),
        ),
      )

    await t.test('renders header, ARIA tabs, and all six tab panels cleanly', () => {
      const themeHtml = renderTab()
      assert.ok(themeHtml.includes('System Settings'))
      assert.ok(themeHtml.includes('Auto-saved'))
      assert.ok(themeHtml.includes('Export JSON'))
      assert.ok(themeHtml.includes('Reset Defaults'))
      assert.ok(!themeHtml.includes('Save Configuration'))
      assert.ok(themeHtml.includes('role="tablist"'))
      assert.ok(themeHtml.includes('Custom Brand Color Engine'))
      assert.ok(themeHtml.includes('Curated Designer Themes'))
      assert.ok(themeHtml.includes('Live Interface Preview'))

      const bizHtml = renderTab('?tab=business')
      assert.ok(bizHtml.includes('id="business-city-input"'))
      assert.ok(bizHtml.includes('id="business-country-input"'))

      const receiptHtml = renderTab('?tab=receipt', {
        ...DEFAULT_SYSTEM_SETTINGS,
        receipt: { ...DEFAULT_SYSTEM_SETTINGS.receipt, taxIncludedInPrice: false, taxRatePercent: 15 },
      })
      assert.ok(receiptHtml.includes('Show Shop Address on Receipt'))
      assert.ok(receiptHtml.includes('Test Print'))
      assert.ok(receiptHtml.includes('483.00'), 'tax-exclusive preview should show 483.00 total')
      assert.ok(receiptHtml.includes('17.00'), 'tax-exclusive preview should show 17.00 change due')
      assert.ok(!receiptHtml.includes('Till 01'))
      assert.ok(!receiptHtml.includes('Till Identifier'))

      const posHtml = renderTab('?tab=pos')
      assert.ok(posHtml.includes('POS Idle Lockout Timer'))
      assert.ok(posHtml.includes('Offline Queue Protection'))
      assert.ok(!posHtml.includes('Till Checkout Rules'))
      assert.ok(!posHtml.includes('Offline Till Data Retention'))

      const invHtml = renderTab('?tab=inventory')
      assert.ok(invHtml.includes('Enforced Ledger Guardrails'))
      assert.ok(invHtml.includes('Default Low-Stock Alert Threshold'))

      const secHtml = renderTab('?tab=security')
      assert.ok(secHtml.includes('Workspace Audit Trail Logging'))
      assert.ok(secHtml.includes('biz_custom_99'))
      assert.ok(!secHtml.includes('tenant_apex_retail_gh'))
      assert.ok(secHtml.includes('Settings &amp; Theme Snapshot'))
    })
  } finally {
    await server.close()
  }
})
