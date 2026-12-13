import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('user profile helpers, /Account API integration (If-Match, avatar, email change, password), and ProfilePage UI', async (t) => {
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
      helpers,
      { canVisit },
      { AuthProvider },
      { AuthContext },
      { ProfilePage },
      { UserMenu },
    ] = await Promise.all([
      load('features/auth/lib/passwordHelpers.ts'),
      load('features/auth/lib/permissions.ts'),
      load('features/auth/context/AuthContext.tsx'),
      load('features/auth/context/authContextDef.ts'),
      load('features/auth/pages/ProfilePage.tsx'),
      load('layouts/components/UserMenu.tsx'),
    ])

    await t.test('all signed-in roles can visit /profile', () => {
      for (const role of [
        'business_owner',
        'branch_manager',
        'sales_person',
        'stockkeeper',
        'cashier',
        'platform_operator',
      ]) {
        assert.equal(canVisit(role, '/profile'), true, `${role} should visit /profile`)
      }
    })

    await t.test('password validation matches backend policy (8-72 chars, upper, lower, number, symbol)', () => {
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: '',
          newPassword: 'NewPassword1!',
          confirmPassword: 'NewPassword1!',
        }),
        /current password/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1!',
          newPassword: 'short1!',
          confirmPassword: 'short1!',
        }),
        /between 8 and 72/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1!',
          newPassword: 'NoNumbersHere!',
          confirmPassword: 'NoNumbersHere!',
        }),
        /number/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1!',
          newPassword: 'NoSymbol123',
          confirmPassword: 'NoSymbol123',
        }),
        /symbol/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'SamePassword1!',
          newPassword: 'SamePassword1!',
          confirmPassword: 'SamePassword1!',
        }),
        /different/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1!',
          newPassword: 'NewPassword1!',
          confirmPassword: 'OtherPassword1!',
        }),
        /do not match/i,
      )
      assert.equal(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1!',
          newPassword: 'NewPassword1!',
          confirmPassword: 'NewPassword1!',
        }),
        null,
      )
      assert.equal(helpers.getPasswordStrength('NewPassword1!').label, 'Strong')
      assert.equal(helpers.getPasswordStrength('abc').label, 'Weak')
    })

    await t.test('AuthProvider sends If-Match on PATCH /me, handles avatar upload/remove, email change, and password revokedSessions', async () => {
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

      const baseSession = {
        user: {
          id: 'usr_owner_01',
          email: 'owner@company.example',
          fullName: 'Kwame Mensah',
          phone: '+233 24 123 4567',
          mfaEnabled: true,
          passwordChangeRequired: true,
          memberships: [
            {
              businessId: 'biz_01',
              businessName: 'Apex Retailers Ghana',
              currency: 'GHS',
              timezone: 'Africa/Accra',
              role: 'business_owner',
              branches: [
                { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
              ],
            },
          ],
        },
        activeBusiness: {
          businessId: 'biz_01',
          businessName: 'Apex Retailers Ghana',
          currency: 'GHS',
          timezone: 'Africa/Accra',
          role: 'business_owner',
          branches: [
            { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
          ],
        },
        activeBranch: { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
        token: 'tok_1',
      }

      let receivedIfMatch = null
      let avatarDeleted = false
      const mockApi = {
        getProfile: async () => ({
          id: 'usr_owner_01',
          email: 'owner@company.example',
          fullName: 'Kwame Mensah',
          phone: '+233 24 123 4567',
          jobTitle: null,
          bio: null,
          avatarUrl: null,
          version: 3,
          emailVerified: true,
          mfaEnabled: true,
        }),
        updateProfile: async (_token, patch, ifMatch) => {
          receivedIfMatch = ifMatch
          return {
            id: 'usr_owner_01',
            email: 'owner@company.example',
            fullName: patch.fullName || 'Kwame Mensah',
            phone: patch.phone ?? null,
            jobTitle: patch.jobTitle ?? null,
            bio: patch.bio ?? null,
            avatarUrl: null,
            version: 4,
          }
        },
        uploadAvatar: async () => ({
          id: 'usr_owner_01',
          email: 'owner@company.example',
          fullName: 'Kwame Asante',
          avatarUrl: 'https://res.cloudinary.com/demo/avatars/usr_owner_01.jpg',
          version: 5,
        }),
        deleteAvatar: async () => {
          avatarDeleted = true
        },
        changePassword: async (_token, payload) => {
          if (payload.currentPassword !== 'CurrentPass1!') {
            throw new Error('The password is incorrect')
          }
          return { revokedSessions: 2 }
        },
        requestEmailChange: async (_token, payload) => ({
          pendingEmail: `n**@${payload.newEmail.split('@')[1]}`,
          expiresAt: '2099-01-02T00:00:00.000Z',
          resendAvailableAt: '2099-01-01T00:01:00.000Z',
        }),
        requestEmailVerification: async () => ({
          pendingEmail: 'n**@company.example',
          expiresAt: '2099-01-02T00:00:00.000Z',
          resendAvailableAt: '2099-01-01T00:02:00.000Z',
        }),
      }

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      renderToStaticMarkup(
        h(AuthProvider, { api: mockApi, initialSession: baseSession, skipBootstrap: true }, h(Probe)),
      )
      assert.ok(auth)

      // Should auto-fetch GET /me to acquire version 3, then pass If-Match: 3 to PATCH /me
      const profRes = await auth.updateProfile({
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        bio: 'Oversees Accra retail branches.',
      })
      assert.equal(profRes.ok, true)
      assert.equal(receivedIfMatch, 3)

      const avatarRes = await auth.uploadAvatar(new File(['img'], 'avatar.png', { type: 'image/png' }))
      assert.equal(avatarRes.ok, true)

      const removeRes = await auth.removeAvatar()
      assert.equal(removeRes.ok, true)
      assert.equal(avatarDeleted, true)

      const emailRes = await auth.requestEmailChange({
        newEmail: 'new.owner@company.example',
        currentPassword: 'CurrentPass1!',
      })
      assert.equal(emailRes.ok, true)
      assert.equal(emailRes.pendingEmail, 'n**@company.example')

      const resendRes = await auth.resendEmailChange()
      assert.equal(resendRes.ok, true)

      const badPw = await auth.changePassword({
        currentPassword: 'wrong',
        newPassword: 'UpdatedPass1!',
        confirmPassword: 'UpdatedPass1!',
      })
      assert.equal(badPw.ok, false)
      assert.match(badPw.message, /incorrect/i)

      const pwRes = await auth.changePassword({
        currentPassword: 'CurrentPass1!',
        newPassword: 'UpdatedPass1!',
        confirmPassword: 'UpdatedPass1!',
      })
      assert.equal(pwRes.ok, true)
      assert.match(pwRes.message, /2 other active sessions/)
    })

    await t.test('ProfilePage renders Personal Info, Change Sign-In Email, Change Password, read-only Always On MFA, and Overview', () => {
      const user = {
        id: 'usr_owner_01',
        email: 'owner@company.example',
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        emailVerified: true,
        mfaEnabled: true,
        passwordChangeRequired: true,
        version: 4,
        lastLoginAt: '2026-12-12T10:00:00Z',
        createdAt: '2026-01-01T10:00:00Z',
        memberships: [
          {
            businessId: 'biz_01',
            businessName: 'Apex Retailers Ghana',
            currency: 'GHS',
            timezone: 'Africa/Accra',
            role: 'business_owner',
            branches: [
              { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
            ],
          },
        ],
      }
      const session = {
        user,
        activeBusiness: user.memberships[0],
        activeBranch: user.memberships[0].branches[0],
        token: 'tok',
      }

      const html = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/profile'] },
          h(
            AuthContext.Provider,
            {
              value: {
                user,
                session,
                loadProfile: async () => {},
                updateProfile: async () => ({ ok: true, message: 'Saved' }),
                uploadAvatar: async () => ({ ok: true, message: 'Uploaded' }),
                removeAvatar: async () => ({ ok: true, message: 'Removed' }),
                changePassword: async () => ({ ok: true, message: 'Changed' }),
                requestEmailChange: async () => ({ ok: true, message: 'Sent' }),
                resendEmailChange: async () => ({ ok: true, message: 'Resent' }),
                logout: async () => {},
              },
            },
            h(ProfilePage),
          ),
        ),
      )

      assert.ok(html.includes('Profile &amp; Account'))
      assert.ok(html.includes('Personal Information'))
      assert.ok(html.includes('Change Sign-In Email'))
      assert.ok(html.includes('Send Confirmation Link'))
      assert.ok(html.includes('Change Password'))
      assert.ok(html.includes('Always On'))
      assert.ok(!html.includes('role="switch"'), 'MFA switch should be read-only Always On')
      assert.ok(html.includes('Account Overview'))
      assert.ok(html.includes('Kwame Asante'))
      assert.ok(html.includes('Verified'))
      assert.ok(html.includes('requires you to set a new password'))
      assert.ok(!html.includes('Default password'))

      const menuHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/dashboard'] },
          h(
            AuthContext.Provider,
            { value: { user, session, logout: async () => {} } },
            h(UserMenu),
          ),
        ),
      )
      assert.ok(menuHtml.includes('Kwame Asante'))
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
