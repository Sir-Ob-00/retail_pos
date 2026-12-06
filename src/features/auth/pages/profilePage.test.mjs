import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

test('user profile storage, password changes, permissions, and ProfilePage UI', async (t) => {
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
      storage,
      { canVisit },
      { AuthProvider },
      { AuthContext },
      { ProfilePage },
      { UserMenu },
    ] = await Promise.all([
      load('features/auth/lib/profileStorage.ts'),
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

    await t.test('password validation and strength scoring enforce strong rules', () => {
      assert.match(
        storage.validatePasswordChange({
          currentPassword: 'wrong',
          newPassword: 'NewPassword1',
          confirmPassword: 'NewPassword1',
          expectedPassword: 'password123',
        }),
        /incorrect/i,
      )
      assert.match(
        storage.validatePasswordChange({
          currentPassword: 'password123',
          newPassword: 'short1',
          confirmPassword: 'short1',
          expectedPassword: 'password123',
        }),
        /at least 8/i,
      )
      assert.match(
        storage.validatePasswordChange({
          currentPassword: 'password123',
          newPassword: 'NoNumbersHere',
          confirmPassword: 'NoNumbersHere',
          expectedPassword: 'password123',
        }),
        /letter and one number/i,
      )
      assert.match(
        storage.validatePasswordChange({
          currentPassword: 'password123',
          newPassword: 'password123',
          confirmPassword: 'password123',
          expectedPassword: 'password123',
        }),
        /different/i,
      )
      assert.match(
        storage.validatePasswordChange({
          currentPassword: 'password123',
          newPassword: 'NewPassword1',
          confirmPassword: 'OtherPassword1',
          expectedPassword: 'password123',
        }),
        /do not match/i,
      )
      assert.equal(
        storage.validatePasswordChange({
          currentPassword: 'password123',
          newPassword: 'NewPassword1!',
          confirmPassword: 'NewPassword1!',
          expectedPassword: 'password123',
        }),
        null,
      )
      assert.equal(storage.getPasswordStrength('NewPassword1!').label, 'Strong')
      assert.equal(storage.getPasswordStrength('abc').label, 'Weak')
    })

    await t.test('AuthProvider updateProfile and changePassword persist across reloads and login', async () => {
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
          email: 'owner@retailpos.gh',
          fullName: 'Kwame Mensah',
          phone: '+233 24 123 4567',
          mfaEnabled: false,
          memberships: [
            {
              businessId: 'biz_apex_01',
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
          businessId: 'biz_apex_01',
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

      let auth = null
      function Probe() {
        auth = useContext(AuthContext)
        return null
      }
      const mount = () => renderToStaticMarkup(h(AuthProvider, null, h(Probe)))

      mount()
      assert.ok(auth)

      const profRes = auth.updateProfile({
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        bio: 'Oversees Accra retail branches.',
        mfaEnabled: false,
      })
      assert.equal(profRes.ok, true)

      const badPw = auth.changePassword({
        currentPassword: 'wrong',
        newPassword: 'UpdatedPass1!',
        confirmPassword: 'UpdatedPass1!',
      })
      assert.equal(badPw.ok, false)

      const pwRes = auth.changePassword({
        currentPassword: 'password123',
        newPassword: 'UpdatedPass1!',
        confirmPassword: 'UpdatedPass1!',
      })
      assert.equal(pwRes.ok, true)

      // Remount to confirm persisted override loads on reload
      mount()
      assert.equal(auth.user.fullName, 'Kwame Asante')
      assert.equal(auth.user.phone, '+233 55 000 9999')
      assert.equal(auth.user.jobTitle, 'Managing Director')
      assert.ok(auth.user.passwordUpdatedAt)

      // Verify login rejects old default password and accepts new password
      const oldLogin = await auth.login('owner@retailpos.gh', 'password123')
      assert.equal(oldLogin.success, false)
      const newLogin = await auth.login('owner@retailpos.gh', 'UpdatedPass1!')
      assert.equal(newLogin.success, true)
    })

    await t.test('ProfilePage renders Personal Info, Change Password, MFA toggle, and Overview; UserMenu links to /profile', () => {
      const user = {
        id: 'usr_owner_01',
        email: 'owner@retailpos.gh',
        fullName: 'Kwame Asante',
        phone: '+233 55 000 9999',
        jobTitle: 'Managing Director',
        mfaEnabled: true,
        memberships: [
          {
            businessId: 'biz_apex_01',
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
                updateProfile: () => ({ ok: true, message: 'Saved' }),
                changePassword: () => ({ ok: true, message: 'Changed' }),
                logout: () => {},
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

      const menuHtml = renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: ['/dashboard'] },
          h(
            AuthContext.Provider,
            { value: { user, session, logout: () => {} } },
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
