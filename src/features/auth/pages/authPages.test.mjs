import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('auth pages contain no dummy/demo UI and persist real registered accounts', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  const previous = {
    window: globalThis.window,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
  }
  const memory = () => {
    const map = new Map()
    return {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    }
  }

  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [
      { AuthProvider },
      { AuthContext },
      { WorkspaceDataContext },
      { LoginPage },
      { RegisterPage },
      { ForgotPasswordPage },
      { MfaChallengePage },
      { AcceptInvitePage },
      { TenantSelectPage },
      { AuthBrandPanel },
      { UserMenu },
    ] = await Promise.all([
      load('features/auth/context/AuthContext.tsx'),
      load('features/auth/context/authContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/auth/pages/LoginPage.tsx'),
      load('features/auth/pages/RegisterPage.tsx'),
      load('features/auth/pages/ForgotPasswordPage.tsx'),
      load('features/auth/pages/MfaChallengePage.tsx'),
      load('features/auth/pages/AcceptInvitePage.tsx'),
      load('features/auth/pages/TenantSelectPage.tsx'),
      load('features/auth/components/AuthBrandPanel.tsx'),
      load('layouts/components/UserMenu.tsx'),
    ])

    await t.test('LoginPage, RegisterPage, ForgotPasswordPage, MfaChallengePage, AcceptInvitePage, AuthBrandPanel, and UserMenu have zero demo UI', () => {
      const baseAuth = {
        user: null,
        session: null,
        pendingMfaUser: null,
        isLoading: false,
        login: async () => ({ success: true }),
        logout: () => {},
        verifyMfa: async () => ({ success: true }),
        setActiveTenant: () => {},
        registerBusiness: async () => {},
        activateStaffSession: () => {},
      }

      const loginHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(AuthContext.Provider, { value: baseAuth }, h(LoginPage))),
      )
      assert.ok(loginHtml.includes('>Login<'))
      assert.ok(!/demo/i.test(loginHtml), 'LoginPage should not contain demo text')
      assert.ok(!loginHtml.includes('1-Click Fill'))
      assert.ok(!loginHtml.includes('password123'))

      const registerHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(AuthContext.Provider, { value: baseAuth }, h(RegisterPage))),
      )
      assert.ok(registerHtml.includes('Create owner account'))
      assert.ok(!registerHtml.includes('Kwame Mensah'))
      assert.ok(!registerHtml.includes('apexretail'))
      assert.ok(!registerHtml.includes('Central Flagship'))
      assert.ok(!/pilot plan/i.test(registerHtml))

      const forgotHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(ForgotPasswordPage)),
      )
      assert.ok(forgotHtml.includes('Reset your password'))
      assert.ok(!/demo/i.test(forgotHtml))
      assert.ok(!forgotHtml.includes('123456'))
      assert.ok(!forgotHtml.includes('kwame@'))

      const mfaUser = {
        id: 'u1',
        email: 'owner@company.example',
        fullName: 'Owner',
        memberships: [{ businessId: 'b1', businessName: 'Store', role: 'business_owner', currency: 'GHS', timezone: 'UTC', branches: [] }],
      }
      const mfaHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: { ...baseAuth, pendingMfaUser: mfaUser } }, h(MfaChallengePage)),
        ),
      )
      assert.ok(mfaHtml.includes('Two-Factor Authentication'))
      assert.ok(!/demo/i.test(mfaHtml))
      assert.ok(!mfaHtml.includes('123456'))

      const inviteMember = {
        id: 'inv_1',
        name: 'Team Member',
        email: 'team@company.example',
        role: 'Stockkeeper',
        branches: ['Main Shop'],
        status: 'Invited',
        expiresAt: '2099-01-01T00:00:00Z',
        business: { businessId: 'b1', businessName: 'My Store', currency: 'GHS', timezone: 'UTC' },
      }
      const inviteHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/auth/invite?invite=inv_1'] },
          h(
            AuthContext.Provider,
            { value: baseAuth },
            h(
              WorkspaceDataContext.Provider,
              { value: { staff: [inviteMember], branches: [], acceptStaffInvite: () => inviteMember } },
              h(AcceptInvitePage),
            ),
          ),
        ),
      )
      assert.ok(inviteHtml.includes('Create Password'))
      assert.ok(!/demo/i.test(inviteHtml))
      assert.ok(!inviteHtml.includes('password123'))
      assert.ok(!inviteHtml.includes(' ? '))

      const tenantSession = {
        user: mfaUser,
        activeBusiness: mfaUser.memberships[0],
        token: 'tok',
      }
      const tenantHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: { ...baseAuth, user: mfaUser, session: tenantSession } }, h(TenantSelectPage)),
        ),
      )
      assert.ok(tenantHtml.includes('Business Owner'))

      const brandHtml = renderToStaticMarkup(h(AuthBrandPanel))
      assert.ok(!/\btills?\b/i.test(brandHtml))
      assert.ok(!brandHtml.includes('v1.0 Production Ready'))

      const menuHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: { ...baseAuth, user: mfaUser, session: tenantSession } }, h(UserMenu)),
        ),
      )
      assert.ok(!/demo session/i.test(menuHtml))
    })

    await t.test('registerBusiness persists account & password so subsequent sign-in works with chosen password', async () => {
      globalThis.localStorage = memory()
      globalThis.sessionStorage = memory()
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
      }

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      const mount = () => renderToStaticMarkup(h(AuthProvider, null, h(Probe)))

      mount()
      await auth.registerBusiness({
        ownerName: 'Ada Okafor',
        email: 'ada@freshstore.example',
        password: 'MyStrongPassword9!',
        businessName: 'Fresh Store Ltd',
        firstShopName: 'Downtown Flagship',
        currency: 'GHS',
        timezone: 'Africa/Accra',
      })

      mount()
      assert.equal(auth.user.fullName, 'Ada Okafor')
      assert.equal(auth.session.activeBusiness.businessName, 'Fresh Store Ltd')

      const badLogin = await auth.login('ada@freshstore.example', 'wrongpass')
      assert.equal(badLogin.success, false)
      assert.ok(!/demo/i.test(badLogin.error || ''), 'login error should not mention demo')
      assert.ok(!badLogin.error?.includes('password123'))

      const okLogin = await auth.login('ada@freshstore.example', 'MyStrongPassword9!')
      assert.equal(okLogin.success, true)
      assert.equal(okLogin.role, 'business_owner')
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
