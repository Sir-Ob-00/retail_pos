import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('auth screens contain no demo/fallback UI and AuthProvider delegates cleanly to authApi', async (t) => {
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
      { LoginPage },
      { RegisterPage },
      { ForgotPasswordPage },
      { ResetPasswordPage },
      { MfaChallengePage },
      { AcceptInvitePage },
      { TenantSelectPage },
      { AuthBrandPanel },
      { UserMenu },
    ] = await Promise.all([
      load('features/auth/context/AuthContext.tsx'),
      load('features/auth/context/authContextDef.ts'),
      load('features/auth/pages/LoginPage.tsx'),
      load('features/auth/pages/RegisterPage.tsx'),
      load('features/auth/pages/ForgotPasswordPage.tsx'),
      load('features/auth/pages/ResetPasswordPage.tsx'),
      load('features/auth/pages/MfaChallengePage.tsx'),
      load('features/auth/pages/AcceptInvitePage.tsx'),
      load('features/auth/pages/TenantSelectPage.tsx'),
      load('features/auth/components/AuthBrandPanel.tsx'),
      load('layouts/components/UserMenu.tsx'),
    ])

    await t.test('all auth screens render cleanly with zero demo/fallback text', () => {
      const baseAuth = {
        user: null,
        session: null,
        isAuthenticated: false,
        pendingMfa: null,
        isLoading: false,
        login: async () => ({ success: true }),
        logout: async () => {},
        verifyMfa: async () => ({ success: true }),
        setActiveTenant: async () => {},
        updateProfile: async () => ({ ok: true, message: 'ok' }),
        changePassword: async () => ({ ok: true, message: 'ok' }),
        registerBusiness: async () => ({ success: true }),
        acceptInvitation: async () => ({ success: true }),
        unlockSession: async () => ({ ok: true, message: 'ok' }),
        refreshSession: async () => {},
      }

      const loginHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(AuthContext.Provider, { value: baseAuth }, h(LoginPage))),
      )
      assert.ok(loginHtml.includes('>Login<'))
      assert.ok(!/demo/i.test(loginHtml))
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

      const resetWithTokenHtml = renderToStaticMarkup(
        h(MemoryRouter, { initialEntries: ['/auth/reset-password?token=rst_abc'] }, h(ResetPasswordPage)),
      )
      assert.ok(resetWithTokenHtml.includes('Create new password'))
      assert.ok(!/demo/i.test(resetWithTokenHtml))

      const mfaHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            AuthContext.Provider,
            {
              value: {
                ...baseAuth,
                pendingMfa: { challengeId: 'chg_1', email: 'owner@company.example', role: 'business_owner' },
              },
            },
            h(MfaChallengePage),
          ),
        ),
      )
      assert.ok(mfaHtml.includes('Two-Factor Authentication'))
      assert.ok(!/demo/i.test(mfaHtml))
      assert.ok(!mfaHtml.includes('123456'))

      const invitation = {
        token: 'inv_1',
        fullName: 'Team Member',
        email: 'team@company.example',
        role: 'stockkeeper',
        businessName: 'My Store',
        branches: ['Main Shop'],
        status: 'Invited',
        expiresAt: '2099-01-01T00:00:00Z',
      }
      const inviteHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/auth/invite?token=inv_1'] },
          h(
            AuthContext.Provider,
            { value: baseAuth },
            h(AcceptInvitePage, { initialInvitation: invitation }),
          ),
        ),
      )
      assert.ok(inviteHtml.includes('Create Password'))
      assert.ok(inviteHtml.includes('My Store'))
      assert.ok(inviteHtml.includes('Stockkeeper'))
      assert.ok(!/demo/i.test(inviteHtml))
      assert.ok(!inviteHtml.includes('password123'))

      const user = {
        id: 'u1',
        email: 'owner@company.example',
        fullName: 'Owner',
        memberships: [
          {
            businessId: 'b1',
            businessName: 'Store',
            role: 'business_owner',
            currency: 'GHS',
            timezone: 'UTC',
            branches: [],
          },
        ],
      }
      const tenantSession = {
        user,
        activeBusiness: user.memberships[0],
        token: 'tok',
      }
      const tenantHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: { ...baseAuth, user, session: tenantSession } }, h(TenantSelectPage)),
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
          h(AuthContext.Provider, { value: { ...baseAuth, user, session: tenantSession } }, h(UserMenu)),
        ),
      )
      assert.ok(!/demo session/i.test(menuHtml))
    })

    await t.test('AuthProvider uses API responses without fallback users and handles MFA, registration, and errors', async () => {
      globalThis.localStorage = memory()
      globalThis.sessionStorage = memory()
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
      }

      const calls = []
      const ownerUser = {
        id: 'usr_1',
        email: 'ada@freshstore.example',
        fullName: 'Ada Okafor',
        memberships: [
          {
            businessId: 'biz_1',
            businessName: 'Fresh Store Ltd',
            currency: 'GHS',
            timezone: 'Africa/Accra',
            role: 'business_owner',
            branches: [{ id: 'br_1', name: 'Downtown Flagship', code: 'DT-01', isHeadquarters: true }],
          },
        ],
      }
      const mockApi = {
        login: async (payload) => {
          calls.push(['login', payload])
          if (payload.password === 'wrongpass') {
            throw new Error('Invalid email or password.')
          }
          if (payload.email === 'mfa@freshstore.example') {
            return { mfaRequired: true, challengeId: 'chg_99', email: payload.email, role: 'business_owner' }
          }
          return {
            user: ownerUser,
            activeBusiness: ownerUser.memberships[0],
            activeBranch: ownerUser.memberships[0].branches[0],
            token: 'real_jwt_token',
          }
        },
        verifyMfa: async (payload) => {
          calls.push(['verifyMfa', payload])
          return {
            user: ownerUser,
            activeBusiness: ownerUser.memberships[0],
            activeBranch: ownerUser.memberships[0].branches[0],
            token: 'mfa_verified_jwt',
          }
        },
        logout: async (token) => {
          calls.push(['logout', token])
        },
        registerBusiness: async (payload) => {
          calls.push(['registerBusiness', payload])
          return {
            user: ownerUser,
            activeBusiness: ownerUser.memberships[0],
            activeBranch: ownerUser.memberships[0].branches[0],
            token: 'reg_jwt_token',
          }
        },
        acceptInvitation: async () => ({}),
        getCurrentUser: async () => ({ user: ownerUser }),
        updateProfile: async () => ({ user: ownerUser }),
        changePassword: async () => ({}),
        setActiveContext: async () => ({ activeBusiness: ownerUser.memberships[0] }),
        unlockSession: async () => {},
        requestPasswordReset: async () => {},
        verifyPasswordResetOtp: async () => ({}),
        confirmPasswordReset: async () => {},
        getInvitation: async () => ({}),
      }

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      const mount = () => renderToStaticMarkup(h(AuthProvider, { api: mockApi }, h(Probe)))

      mount()
      const reg = await auth.registerBusiness({
        ownerName: 'Ada Okafor',
        email: 'ada@freshstore.example',
        password: 'MyStrongPassword9!',
        businessName: 'Fresh Store Ltd',
        firstShopName: 'Downtown Flagship',
        currency: 'GHS',
        timezone: 'Africa/Accra',
      })
      assert.equal(reg.success, true)
      assert.equal(reg.role, 'business_owner')

      mount()
      assert.equal(auth.user.fullName, 'Ada Okafor')
      assert.equal(auth.session.token, 'reg_jwt_token')

      const badLogin = await auth.login('unknown@nowhere.example', 'wrongpass')
      assert.equal(badLogin.success, false)
      assert.equal(badLogin.error, 'Invalid email or password.')

      const mfaLogin = await auth.login('mfa@freshstore.example', 'MyStrongPassword9!', false)
      assert.equal(mfaLogin.success, true)
      assert.equal(mfaLogin.mfaRequired, true)

      const okLogin = await auth.login('ada@freshstore.example', 'MyStrongPassword9!', false)
      assert.equal(okLogin.success, true)
      assert.equal(globalThis.localStorage.getItem('retail_pos_auth_session'), null)
      assert.ok(globalThis.sessionStorage.getItem('retail_pos_auth_session'))

      await auth.logout()
      assert.equal(globalThis.sessionStorage.getItem('retail_pos_auth_session'), null)
      assert.ok(calls.some(([name]) => name === 'logout'))
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
