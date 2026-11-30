import { RefreshCwIcon, ShieldCheckIcon, StoreIcon } from '../../../shared/ui/icons'

export function AuthBrandPanel() {
  const features = [
    {
      title: 'Resilient Offline Checkout',
      description:
        'Continuous trading through network outages. Tills buffer local cash sales and sync idempotently on reconnect.',
      icon: <RefreshCwIcon className="h-5 w-5 text-white" />,
    },
    {
      title: 'Multi-Branch Inventory Ledger',
      description:
        'Immutable double-entry stock ledger, branch-specific reorder points, and audited inter-shop transfers.',
      icon: <StoreIcon className="h-5 w-5 text-white" />,
    },
    {
      title: 'Enterprise Tenant Security',
      description:
        'Strict multi-business data isolation, role-based branch permissions, and tamper-evident audit logs.',
      icon: <ShieldCheckIcon className="h-5 w-5 text-white" />,
    },
  ]

  return (
    <aside className="relative hidden lg:flex lg:w-[45%] xl:w-[42%] flex-col justify-between overflow-hidden bg-sidebar p-10 xl:p-14 text-white">
      {/* Ambient background glow */}
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-primary/20 blur-3xl"
        aria-hidden="true"
      />

      {/* Header / Brand Logo */}
      <div className="relative z-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-white shadow-md">
            <StoreIcon className="h-6 w-6" />
          </div>
          <div>
            <span className="font-heading text-lg font-bold tracking-tight text-white">
              Retail POS &amp; Inventory
            </span>
            <p className="text-xs uppercase tracking-widest text-selected/70">
              Commercial Platform
            </p>
          </div>
        </div>

        {/* Hero Copy */}
        <div className="mt-14 max-w-md">
          <h2 className="font-heading text-3xl font-extrabold leading-tight tracking-tight text-white xl:text-4xl">
            Unified retail commerce &amp; multi-shop control.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-divider/80">
            A resilient platform for independent retailers and multi-branch operations. Manage products, stock movements, tills, and cash reconciliation from one central command center.
          </p>
        </div>
      </div>

      {/* Value Pillars */}
      <div className="relative z-10 my-10 space-y-6">
        {features.map((feature) => (
          <div key={feature.title} className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 backdrop-blur-xs">
              {feature.icon}
            </div>
            <div>
              <h3 className="font-heading text-sm font-semibold text-white">
                {feature.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-divider/70">
                {feature.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Trust Quote / Operational Tag */}
      <div className="relative z-10 border-t border-white/10 pt-6">
        <div className="flex items-center justify-between text-xs text-divider/60">
          <span>Multi-tenant SaaS Architecture</span>
          <span>v1.0 Production Ready</span>
        </div>
      </div>
    </aside>
  )
}
