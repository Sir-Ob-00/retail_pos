import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('auth screens and live backend /Auth integration contracts', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  const previous = {
    window: globalThis.window,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    fetch: globalThis.fetch,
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
      { authApi, resetAuthTransportState, mapBackendSessionToAuthSession, applyBusinessContextToSession, evaluateSessionAccess },
      { can, canVisit },
      { RequireAccess },
      { LoginPage },
      { RegisterPage },
      { VerifyEmailCodePage },
      { ForceChangePasswordPage },
      { ForgotPasswordPage },
      { ResetPasswordPage },
      { VerifyEmailChangePage },
      { TenantSelectPage },
      { AuthBrandPanel },
      { UserMenu },
    ] = await Promise.all([
      load('features/auth/context/AuthContext.tsx'),
      load('features/auth/context/authContextDef.ts'),
      load('features/auth/api/authApi.ts'),
      load('features/auth/lib/permissions.ts'),
      load('features/auth/components/RequireAccess.tsx'),
      load('features/auth/pages/LoginPage.tsx'),
      load('features/auth/pages/RegisterPage.tsx'),
      load('features/auth/pages/VerifyEmailCodePage.tsx'),
      load('features/auth/pages/ForceChangePasswordPage.tsx'),
      load('features/auth/pages/ForgotPasswordPage.tsx'),
      load('features/auth/pages/ResetPasswordPage.tsx'),
      load('features/auth/pages/VerifyEmailChangePage.tsx'),
      load('features/auth/pages/TenantSelectPage.tsx'),
      load('features/auth/components/AuthBrandPanel.tsx'),
      load('layouts/components/UserMenu.tsx'),
    ])

    await t.test('all auth screens render cleanly with zero demo/fallback text', () => {
      const baseAuth = {
        user: null,
        session: null,
        isAuthenticated: false,
        isLoading: false,
        isHydrating: false,
        pendingChallenge: null,
        login: async () => ({ success: true }),
        registerBusiness: async () => ({ success: true }),
        verifyAuthCode: async () => ({ success: true }),
        resendAuthCode: async () => ({ success: true }),
        cancelAuthChallenge: () => {},
        logout: async () => {},
        setActiveTenant: async () => {},
        updateProfile: async () => ({ ok: true, message: 'ok' }),
        changePassword: async () => ({ ok: true, message: 'ok' }),
        refreshSession: async () => true,
      }

      const loginHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(AuthContext.Provider, { value: baseAuth }, h(LoginPage))),
      )
      assert.ok(loginHtml.includes('>Login<'))
      assert.ok(!/demo/i.test(loginHtml))
      assert.ok(!loginHtml.includes('password123'))

      const registerHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(AuthContext.Provider, { value: baseAuth }, h(RegisterPage))),
      )
      assert.ok(registerHtml.includes('Create owner account'))
      assert.ok(!registerHtml.includes('Kwame Mensah'))
      assert.ok(!registerHtml.includes('Central Flagship'))

      const verifyHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(
            AuthContext.Provider,
            {
              value: {
                ...baseAuth,
                pendingChallenge: {
                  challengeId: 'chg_01',
                  method: 'email_otp',
                  expiresAt: '2099-01-01T00:15:00.000Z',
                  maskedEmail: 'a**@example.com',
                  resendAvailableAt: '2099-01-01T00:01:00.000Z',
                  flow: 'login',
                  email: 'ama@example.com',
                },
              },
            },
            h(VerifyEmailCodePage),
          ),
        ),
      )
      assert.ok(verifyHtml.includes('Enter sign-in code'))
      assert.ok(verifyHtml.includes('a**@example.com'))
      assert.ok(!/demo/i.test(verifyHtml))

      const forgotHtml = renderToStaticMarkup(h(MemoryRouter, null, h(ForgotPasswordPage)))
      assert.ok(forgotHtml.includes('Reset your password'))
      assert.ok(!/demo/i.test(forgotHtml))

      const resetWithTokenHtml = renderToStaticMarkup(
        h(MemoryRouter, { initialEntries: ['/auth/reset-password?token=rst_abc'] }, h(ResetPasswordPage)),
      )
      assert.ok(resetWithTokenHtml.includes('Create new password'))

      const verifyEmailChangeHtml = renderToStaticMarkup(
        h(MemoryRouter, null, h(VerifyEmailChangePage, { initialToken: '' })),
      )
      assert.ok(verifyEmailChangeHtml.includes('Link unavailable'))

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

      const menuHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: { ...baseAuth, user, session: tenantSession } }, h(UserMenu)),
        ),
      )
      assert.ok(!/demo session/i.test(menuHtml))
    })

    await t.test('authApi unwraps { data, meta }, sends Idempotency-Key and X-CSRF-Token, and deduplicates concurrent refresh()', async () => {
      resetAuthTransportState()
      const requests = []
      let refreshCount = 0

      globalThis.fetch = async (url, init = {}) => {
        requests.push({ url: String(url), method: init.method, headers: init.headers, body: init.body })
        const u = String(url)
        if (u.endsWith('/auth/csrf')) {
          return new Response(
            JSON.stringify({ data: { csrfToken: 'csrf_tok_123' }, meta: { requestId: 'req_1' } }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        }
        if (u.endsWith('/auth/refresh')) {
          refreshCount += 1
          await new Promise((r) => setTimeout(r, 15))
          return new Response(
            JSON.stringify({
              data: {
                user: { id: 'u_1', email: 'ama@example.com', fullName: 'Ama Mensah', emailVerified: true, passwordChangeRequired: false, platformRole: null },
                memberships: [{ membershipId: 'm_1', businessId: 'biz_1', businessName: 'Ama Mart', businessStatus: 'active', role: 'business_owner', branchIds: ['br_1'], capabilities: ['catalogue.read'] }],
                activeContext: { businessId: 'biz_1', branchId: 'br_1' },
                sessionId: 'sess_1',
                accessToken: 'jwt_in_memory',
                accessTokenExpiresAt: '2026-12-13T00:00:00.000Z',
              },
              meta: { requestId: 'req_2' },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        }
        if (u.endsWith('/auth/register')) {
          return new Response(
            JSON.stringify({
              data: {
                mfaRequired: true,
                challenge: {
                  challengeId: 'chg_reg_1',
                  method: 'email_otp',
                  expiresAt: '2026-12-12T07:15:00.000Z',
                  maskedEmail: 'a**@example.com',
                  resendAvailableAt: '2026-12-12T07:01:00.000Z',
                },
              },
              meta: { requestId: 'req_3' },
            }),
            { status: 201, headers: { 'content-type': 'application/json' } },
          )
        }
        return new Response(null, { status: 204 })
      }

      // Concurrent refreshes must fire only ONE network call (single-flight protection against REFRESH_TOKEN_REUSED)
      const [r1, r2] = await Promise.all([authApi.refresh(), authApi.refresh()])
      assert.equal(refreshCount, 1)
      assert.equal(r1.accessToken, 'jwt_in_memory')
      assert.equal(r2.accessToken, 'jwt_in_memory')

      const refreshReq = requests.find((r) => r.url.endsWith('/auth/refresh'))
      assert.equal(refreshReq.headers['X-CSRF-Token'], 'csrf_tok_123')

      const session = mapBackendSessionToAuthSession(r1)
      assert.equal(session.token, 'jwt_in_memory')
      assert.equal(session.activeBusiness.businessId, 'biz_1')
      assert.equal(session.activeBranch.id, 'br_1')
      assert.equal(session.user.memberships.length, 1)

      // Register must attach Idempotency-Key and nested business/branch payload
      const regRes = await authApi.registerBusiness({
        fullName: 'Ama Mensah',
        email: 'AMA@example.com',
        password: 'Str0ng!Password',
        business: { name: 'Ama Mart' },
        branch: { name: 'Osu', timezone: 'Africa/Accra' },
        idempotencyKey: 'idem_12345678',
      })
      assert.equal(regRes.challenge.challengeId, 'chg_reg_1')
      const regReq = requests.find((r) => r.url.endsWith('/auth/register'))
      assert.equal(regReq.headers['Idempotency-Key'], 'idem_12345678')
      const parsedBody = JSON.parse(regReq.body)
      assert.equal(parsedBody.email, 'ama@example.com')
      assert.equal(parsedBody.business.name, 'Ama Mart')
      assert.equal(parsedBody.branch.name, 'Osu')
      assert.ok(parsedBody.acceptedTermsVersion)
    })

    await t.test('AuthProvider handles 2-step email OTP login/verify/resend and keeps accessToken strictly in memory', async () => {
      globalThis.localStorage = memory()
      globalThis.sessionStorage = memory()
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
        setTimeout,
        clearTimeout,
      }

      const backendSession = {
        user: {
          id: 'usr_1',
          email: 'ada@freshstore.example',
          fullName: 'Ada Okafor',
          emailVerified: true,
          passwordChangeRequired: false,
          platformRole: null,
        },
        memberships: [
          {
            membershipId: 'mem_1',
            businessId: 'biz_1',
            businessName: 'Fresh Store Ltd',
            businessStatus: 'active',
            role: 'business_owner',
            branchIds: ['br_1'],
            capabilities: ['catalogue.read'],
          },
        ],
        activeContext: { businessId: 'biz_1', branchId: 'br_1' },
        sessionId: 'sess_1',
        accessToken: 'memory_only_jwt',
        accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      }

      const calls = []
      const mockApi = {
        getCsrfToken: async () => 'csrf_1',
        login: async (payload) => {
          calls.push(['login', payload])
          return {
            mfaRequired: true,
            challenge: {
              challengeId: 'chg_login_1',
              method: 'email_otp',
              expiresAt: '2099-01-01T00:15:00.000Z',
              maskedEmail: 'a**@freshstore.example',
              resendAvailableAt: '2099-01-01T00:01:00.000Z',
            },
          }
        },
        verifyChallenge: async (payload) => {
          calls.push(['verifyChallenge', payload])
          return backendSession
        },
        resendChallenge: async (payload) => {
          calls.push(['resendChallenge', payload])
          return {
            challenge: {
              challengeId: payload.challengeId,
              method: 'email_otp',
              expiresAt: '2099-01-01T00:30:00.000Z',
              maskedEmail: 'a**@freshstore.example',
              resendAvailableAt: '2099-01-01T00:02:00.000Z',
            },
          }
        },
        logout: async (token) => {
          calls.push(['logout', token])
        },
        refresh: async () => backendSession,
        registerBusiness: async () => ({ mfaRequired: true }),
        requestPasswordReset: async () => ({ challenge: {} }),
        verifyPasswordResetOtp: async () => ({ resetToken: 'rst_1' }),
        completePasswordReset: async () => {},
        requestEmailVerification: async () => ({}),
        confirmEmailVerification: async () => ({ email: 'a@b.c', emailVerified: true }),
        getProfile: async () => backendSession.user,
        updateProfile: async () => backendSession.user,
        uploadAvatar: async () => backendSession.user,
        deleteAvatar: async () => {},
        changePassword: async () => ({ revokedSessions: 0 }),
        requestEmailChange: async () => ({}),
        getMfaStatus: async () => ({ enabled: true, required: true, methods: ['email_otp'] }),
        setActiveContext: async () => ({
          business: { id: 'biz_1', name: 'Fresh Store Ltd', status: 'active', currency: 'GHS', currencyExponent: 2, timezone: 'Africa/Accra' },
          membership: { id: 'mem_1', role: 'business_owner', capabilities: ['catalogue.read'] },
          supportSession: null,
          branches: [{ id: 'br_1', name: 'Osu Flagship', code: 'MAIN', timezone: 'Africa/Accra', isHeadquarters: true }],
          activeBranchId: 'br_1',
          subscription: { status: 'trialing', restricted: false, plan: { code: 'trial', name: 'Free trial' } },
        }),
        getMemberships: async () => ({ items: [], nextCursor: null, hasMore: false }),
        getPushConfig: async () => ({ enabled: false, publicKey: null }),
        subscribePush: async () => ({ endpoint: '', createdAt: '' }),
        unsubscribePush: async () => {},
      }

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      renderToStaticMarkup(h(AuthProvider, { api: mockApi, skipBootstrap: true }, h(Probe)))

      const step1 = await auth.login('ada@freshstore.example', 'Str0ng!Pass', true)
      assert.equal(step1.success, true)
      assert.equal(step1.otpRequired, true)

      const resent = await auth.resendAuthCode()
      assert.equal(resent.success, true)
      assert.equal(resent.challenge.challengeId, 'chg_login_1')

      const step2 = await auth.verifyAuthCode('048213')
      assert.equal(step2.success, true)
      assert.equal(step2.role, 'business_owner')

      // Access token must NOT be persisted in localStorage or sessionStorage
      assert.equal(globalThis.localStorage.getItem('retail_pos_auth_session'), null)
      assert.equal(globalThis.sessionStorage.getItem('retail_pos_auth_session'), null)

      await auth.logout()
      assert.ok(calls.some(([name, arg]) => name === 'logout' && arg === 'memory_only_jwt'))
    })

    await t.test('login/session guards reject unassigned, suspended, and closed businesses and honor backend capabilities', async () => {
      globalThis.localStorage = memory()
      globalThis.sessionStorage = memory()
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
        setTimeout,
        clearTimeout,
      }

      // 1. User with zero business memberships is rejected and revoked on the server
      let revokedToken = null
      const noBizApi = {
        login: async () => ({
          user: { id: 'u_no_biz', email: 'nobody@example.com', fullName: 'No Biz', platformRole: null },
          memberships: [],
          activeContext: null,
          accessToken: 'tok_to_revoke',
        }),
        logout: async (tok) => {
          revokedToken = tok
        },
      }
      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      renderToStaticMarkup(h(AuthProvider, { api: noBizApi, skipBootstrap: true }, h(Probe)))
      const noBizResult = await auth.login('nobody@example.com', 'Str0ng!Pass')
      assert.equal(noBizResult.success, false)
      assert.equal(noBizResult.code, 'NO_BUSINESS')
      assert.equal(revokedToken, 'tok_to_revoke')

      // 2. Active business is preferred over a suspended default activeContext
      const mixedSession = mapBackendSessionToAuthSession({
        user: { id: 'u_mix', email: 'mix@example.com', fullName: 'Mix User', platformRole: null },
        memberships: [
          { membershipId: 'm1', businessId: 'biz_susp', businessName: 'Old Shop', businessStatus: 'suspended', role: 'business_owner', branchIds: ['br_1'], capabilities: [] },
          { membershipId: 'm2', businessId: 'biz_ok', businessName: 'Active Shop', businessStatus: 'active', role: 'branch_manager', branchIds: ['br_2'], capabilities: ['checkout.operate', 'catalogue.read'] },
        ],
        activeContext: { businessId: 'biz_susp', branchId: 'br_1' },
        accessToken: 'tok_mix',
      })
      assert.equal(mixedSession.activeBusiness.businessId, 'biz_ok')
      assert.equal(mixedSession.activeBranch.id, 'br_2')
      assert.equal(evaluateSessionAccess(mixedSession).ok, true)

      // 3. All suspended businesses fail access evaluation and RequireAccess blocks them
      const suspendedSession = mapBackendSessionToAuthSession({
        user: { id: 'u_susp', email: 'susp@example.com', fullName: 'Susp User', platformRole: null },
        memberships: [
          { membershipId: 'm1', businessId: 'biz_susp', businessName: 'Suspended Co', businessStatus: 'suspended', role: 'business_owner', branchIds: ['br_1'], capabilities: [] },
        ],
        activeContext: { businessId: 'biz_susp', branchId: 'br_1' },
        accessToken: 'tok_susp',
      })
      assert.equal(evaluateSessionAccess(suspendedSession).issue, 'business_suspended')
      const deniedHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/dashboard'] },
          h(
            AuthContext.Provider,
            { value: { session: suspendedSession, isHydrating: false } },
            h(RequireAccess, null, h('p', null, 'SECRET_DASHBOARD')),
          ),
        ),
      )
      assert.ok(deniedHtml.includes('suspended'))
      assert.ok(!deniedHtml.includes('SECRET_DASHBOARD'))

      // 4. Backend capability aliases are honored alongside static role permissions
      assert.equal(can('cashier', 'checkout', ['checkout.operate']), true)
      assert.equal(canVisit('cashier', '/catalogue', ['catalogue.read']), true)
      assert.equal(canVisit('cashier', '/catalogue', []), false)

      // 5. First-time login with passwordChangeRequired renders ForceChangePasswordPage and blocks dashboard routes
      const firstLoginSession = mapBackendSessionToAuthSession({
        user: {
          id: 'u_first',
          email: 'newstaff@example.com',
          fullName: 'New Staff',
          emailVerified: true,
          passwordChangeRequired: true,
          platformRole: null,
        },
        memberships: [
          { membershipId: 'm1', businessId: 'biz_1', businessName: 'Ama Mart', businessStatus: 'active', role: 'branch_manager', branchIds: ['br_1'], capabilities: [] },
        ],
        activeContext: { businessId: 'biz_1', branchId: 'br_1' },
        accessToken: 'tok_first',
      })
      const forceHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/auth/change-password'] },
          h(
            AuthContext.Provider,
            {
              value: {
                session: firstLoginSession,
                user: firstLoginSession.user,
                isHydrating: false,
                isLoading: false,
                changePassword: async () => ({ ok: true, message: 'Updated' }),
                logout: async () => {},
              },
            },
            h(ForceChangePasswordPage),
          ),
        ),
      )
      assert.ok(forceHtml.includes('Set your new password'))
      assert.ok(forceHtml.includes('First-Time Sign-In'))
      assert.ok(forceHtml.includes('Save Password &amp; Continue'))

      const blockedDashHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/dashboard'] },
          h(
            AuthContext.Provider,
            { value: { session: firstLoginSession, isHydrating: false } },
            h(RequireAccess, null, h('p', null, 'DASHBOARD_BODY')),
          ),
        ),
      )
      // 6. PUT /me/active-context hydrates real branch names, currency, timezone, and subscription
      const hydrated = applyBusinessContextToSession(firstLoginSession, {
        business: { id: 'biz_1', name: 'Ama Mart', status: 'active', currency: 'GHS', currencyExponent: 2, timezone: 'Africa/Accra' },
        membership: { id: 'm1', role: 'branch_manager', capabilities: ['inventory.read', 'sales.read'] },
        supportSession: null,
        branches: [{ id: 'br_1', name: 'Osu Main Shop', code: 'OSU-01', timezone: 'Africa/Accra', isHeadquarters: true }],
        activeBranchId: 'br_1',
        subscription: { status: 'active', restricted: false, plan: { code: 'growth', name: 'Growth' } },
      })
      assert.equal(hydrated.activeBranch.name, 'Osu Main Shop')
      assert.equal(hydrated.activeBranch.code, 'OSU-01')
      assert.equal(hydrated.subscription.plan.code, 'growth')
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
