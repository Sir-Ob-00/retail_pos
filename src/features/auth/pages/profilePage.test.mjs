import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('user profile helpers, password validation, API profile/password updates, and ProfilePage UI', async (t) => {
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

    await t.test('password validation and strength scoring enforce strong rules without hardcoded passwords', () => {
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: '',
          newPassword: 'NewPassword1',
          confirmPassword: 'NewPassword1',
        }),
        /current password/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1',
          newPassword: 'short1',
          confirmPassword: 'short1',
        }),
        /at least 8/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1',
          newPassword: 'NoNumbersHere',
          confirmPassword: 'NoNumbersHere',
        }),
        /letter and one number/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'SamePassword1',
          newPassword: 'SamePassword1',
          confirmPassword: 'SamePassword1',
        }),
        /different/i,
      )
      assert.match(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1',
          newPassword: 'NewPassword1',
          confirmPassword: 'OtherPassword1',
        }),
        /do not match/i,
      )
      assert.equal(
        helpers.validatePasswordChange({
          currentPassword: 'OldPassword1',
          newPassword: 'NewPassword1!',
          confirmPassword: 'NewPassword1!',
        }),
        null,
      )
      assert.equal(helpers.getPasswordStrength('NewPassword1!').label, 'Strong')
      assert.equal(helpers.getPasswordStrength('abc').label, 'Weak')
    })

    await t.test('AuthProvider updateProfile and changePassword delegate to authApi and persist updated session', async () => {
      globalThis.localStorage = memory()
      globalThis.sessionStorage = memory()
      globalThis.window = {
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
      }

      const baseSession = {
        user: {
          id: 'usr_owner_01',
          email: 'owner@company.example',
          fullName: 'Kwame Mensah',
          phone: '+233 24 123 4567',
          mfaEnabled: false,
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
      globalThis.localStorage.setItem('retail_pos_auth_session', JSON.stringify(baseSession))

      const mockApi = {
        updateProfile: async (_token, patch) => ({
          user: { ...baseSession.user, ...patch },
          message: 'Your profile has been updated.',
        }),
        changePassword: async (_token, payload) => {
          if (payload.currentPassword !== 'CurrentPass1!') {
            throw new Error('Current password is incorrect.')
          }
          return {
            passwordUpdatedAt: '2026-12-11T10:00:00Z',
            message: 'Password updated successfully.',
          }
        },
      }

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      const mount = () => renderToStaticMarkup(h(AuthProvider, { api: mockApi }, h(Probe)))

      mount()
      assert.ok(auth)

      const profRes = await auth.updateProfile({
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        bio: 'Oversees Accra retail branches.',
        mfaEnabled: false,
      })
      assert.equal(profRes.ok, true)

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

      mount()
      assert.equal(auth.user.fullName, 'Kwame Asante')
      assert.equal(auth.user.phone, '+233 55 000 9999')
      assert.equal(auth.user.jobTitle, 'Managing Director')
      assert.equal(auth.user.passwordUpdatedAt, '2026-12-11T10:00:00Z')
    })

    await t.test('ProfilePage renders Personal Info, Change Password, MFA toggle, and Overview without demo labels', () => {
      const user = {
        id: 'usr_owner_01',
        email: 'owner@company.example',
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        mfaEnabled: true,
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
                updateProfile: async () => ({ ok: true, message: 'Saved' }),
                changePassword: async () => ({ ok: true, message: 'Changed' }),
                logout: async () => {},
              },
            },
            h(ProfilePage),
          ),
        ),
      )

      assert.ok(html.includes('Profile &amp; Account'))
      assert.ok(html.includes('Personal Information'))
      assert.ok(html.includes('Change Password'))
      assert.ok(html.includes('Two-Factor Security (MFA)'))
      assert.ok(html.includes('Account Overview'))
      assert.ok(html.includes('Kwame Asante'))
      assert.ok(html.includes('Managing Director'))
      assert.ok(html.includes('Osu Flagship Shop'))
      assert.ok(html.includes('Save Profile'))
      assert.ok(html.includes('Update Password'))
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
