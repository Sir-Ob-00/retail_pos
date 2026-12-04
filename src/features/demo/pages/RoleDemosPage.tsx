import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { ROLE_DEMOS } from '../../auth/data/demoAccounts'
import { landingPath, ROLE_LABELS } from '../../auth/lib/permissions'

export function RoleDemosPage() {
  const { session, previewDemoAccount } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Switch Platform Role
        </h1>
        <p className="mt-1 text-sm text-ink-muted max-w-2xl">
          Preview how each of the 4 platform roles experiences navigation, permissions, and workflows.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ROLE_DEMOS.map((demo) => {
          const isCurrent = session?.user.email === demo.email
          return (
            <section
              key={demo.email}
              className={`rounded-xl border p-5 space-y-3 transition ${
                isCurrent ? 'border-primary bg-selected/30' : 'border-divider bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-black">
                  {ROLE_LABELS[demo.role]}
                </h2>
                {isCurrent && (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-on-primary">
                    Active
                  </span>
                )}
              </div>
              <p className="text-sm font-medium text-ink">{demo.name}</p>
              <p className="text-xs text-ink-muted leading-relaxed">{demo.description}</p>
              <button
                type="button"
                onClick={() => {
                  previewDemoAccount(demo.email)
                  navigate(landingPath(demo.role))
                }}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                {isCurrent ? 'Open workspace' : `Switch to ${ROLE_LABELS[demo.role]}`}
              </button>
            </section>
          )
        })}
      </div>
    </div>
  )
}
