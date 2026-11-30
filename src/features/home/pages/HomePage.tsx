import { Link } from 'react-router'
import { Button } from '../../../shared/ui/Button'
import {
  BuildingIcon,
  CheckCircleIcon,
  LockIcon,
  MailIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

export default function HomePage() {
  const { session, logout } = useAuth()

  const authScreens = [
    {
      title: 'Sign In Screen (Index)',
      path: '/',
      description: 'Primary login with email, password, remember-me, and 1-click demo personas.',
      icon: <LockIcon className="h-5 w-5 text-primary" />,
      tag: 'Core Gate',
    },
    {
      title: 'Owner Onboarding',
      path: '/auth/register',
      description: '2-step wizard: owner credentials, business identity, GHS currency & Africa/Accra timezone.',
      icon: <StoreIcon className="h-5 w-5 text-primary" />,
      tag: 'Onboarding',
    },
    {
      title: 'Two-Factor MFA',
      path: '/auth/mfa',
      description: '6-digit segmented TOTP code input for business owners and platform operators.',
      icon: <ShieldCheckIcon className="h-5 w-5 text-primary" />,
      tag: 'Security',
    },
    {
      title: 'Staff Invite Claim',
      path: '/auth/invite',
      description: 'Invitation acceptance screen for branch managers, cashiers, and stockkeepers.',
      icon: <UserIcon className="h-5 w-5 text-primary" />,
      tag: 'Access',
    },
    {
      title: 'Forgot Password (OTP)',
      path: '/auth/forgot-password',
      description: '3-step in-app recovery: email verification, 6-digit OTP passcode with resend timer, and password reset.',
      icon: <MailIcon className="h-5 w-5 text-primary" />,
      tag: 'Recovery',
    },
    {
      title: 'Reset Password',
      path: '/auth/reset-password',
      description: 'Direct entry to the OTP-verified password recovery sequence.',
      icon: <CheckCircleIcon className="h-5 w-5 text-primary" />,
      tag: 'Security',
    },
    {
      title: 'Multi-Tenant Selector',
      path: '/auth/select-tenant',
      description: 'Organization and branch switcher for users with multiple retail memberships.',
      icon: <BuildingIcon className="h-5 w-5 text-primary" />,
      tag: 'Multi-Shop',
    },
  ]

  return (
    <main className="min-h-screen bg-app px-4 py-10 sm:px-6 lg:px-8 text-ink">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Top Header Card */}
        <header className="rounded-3xl border border-divider bg-surface p-7 shadow-xs sm:p-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
                  <StoreIcon className="h-4 w-4" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-widest text-primary">
                  Retail POS &amp; Inventory
                </span>
              </div>
              <h1 className="font-heading text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                Commercial Retail Platform
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Manage sales, stock movements, and multi-shop operations in one place.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {session ? (
                <>
                  <Link to="/auth/select-tenant">
                    <Button variant="secondary" size="md">
                      Switch Business
                    </Button>
                  </Link>
                  <Button variant="outline" size="md" onClick={logout}>
                    Sign Out
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/">
                    <Button variant="primary" size="md">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/auth/register">
                    <Button variant="secondary" size="md">
                      Register Business
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Active Session Status Bar */}
          {session ? (
            <div className="mt-6 rounded-2xl border border-primary/20 bg-selected/30 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white font-bold text-sm">
                    {session.user.fullName.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-ink">
                        {session.user.fullName}
                      </span>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary capitalize">
                        {session.activeBusiness.role.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">{session.user.email}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-ink-muted">Business: </span>
                    <strong className="text-ink">{session.activeBusiness.businessName}</strong>
                  </div>
                  <span>&middot;</span>
                  <div>
                    <span className="text-ink-muted">Shop: </span>
                    <strong className="text-ink">
                      {session.activeBranch?.name || 'All Branches'}
                    </strong>
                  </div>
                  <span>&middot;</span>
                  <div>
                    <span className="text-ink-muted">Currency: </span>
                    <strong className="text-ink">{session.activeBusiness.currency}</strong>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-divider bg-app/60 px-4 py-3 text-xs text-ink-muted">
              <span>You are currently browsing as a guest.</span>
              <Link to="/" className="font-semibold text-primary hover:underline">
                Sign in to activate workspace &rarr;
              </Link>
            </div>
          )}
        </header>

        {/* Screen Showcase Gallery */}
        <section aria-labelledby="auth-screens-title" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2
                id="auth-screens-title"
                className="font-heading text-xl font-bold tracking-tight text-ink"
              >
                Authentication &amp; Onboarding Views
              </h2>
              <p className="text-xs text-ink-muted">
                Engineered with the design tokens from <code>src/styles/index.css</code> and the specifications in <code>Retail_POS_and_Inventory_Specification.md</code>.
              </p>
            </div>
            <span className="text-xs font-semibold text-primary">7 screens ready</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {authScreens.map((screen) => (
              <Link
                key={screen.path}
                to={screen.path}
                className="group flex flex-col justify-between rounded-2xl border border-divider bg-surface p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-selected/50 text-primary transition group-hover:bg-primary group-hover:text-white">
                      {screen.icon}
                    </div>
                    <span className="rounded-full bg-app px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase text-ink-muted">
                      {screen.tag}
                    </span>
                  </div>

                  <h3 className="font-heading text-base font-bold text-ink group-hover:text-primary transition-colors">
                    {screen.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    {screen.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-primary group-hover:translate-x-1 transition-transform">
                  <span>Open Screen</span>
                  <span>&rarr;</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Technical Architecture Summary */}
        <section className="rounded-2xl border border-divider bg-surface p-6 text-xs text-ink-muted">
          <div className="flex items-center gap-2 mb-2 font-semibold text-ink">
            <RefreshCwIcon className="h-4 w-4 text-primary" />
            <span>Architecture &amp; Security Highlights</span>
          </div>
          <p className="leading-relaxed">
            Every screen is encased within a responsive split-screen layout (<code className="text-ink">AuthLayout</code>) featuring a midnight plum brand showcase (<code className="text-ink">#2B1734</code>), accessible form controls with custom styling, high-contrast typography, and a unified <code className="text-ink">AuthContext</code> supporting demo personas, MFA challenges, and multi-tenant organization switching.
          </p>
        </section>
      </div>
    </main>
  )
}
