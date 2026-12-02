import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { ROLE_DEMOS } from '../../auth/data/demoAccounts'
import { landingPath, ROLE_LABELS } from '../../auth/lib/permissions'

export function RoleDemosPage() {
  const { session, previewDemoAccount } = useAuth()
  const navigate = useNavigate()
  return <div className="space-y-4">
    <h1 className="font-heading text-xl font-bold text-ink">Explore the role demos</h1>
    <p className="max-w-2xl text-sm text-ink-muted">Preview a sample staff account in Apex Retailers Ghana. Requests, stock and shifts stay available while you switch accounts. These preview buttons simulate signing in as another demo user.</p>
    <div className="grid sm:grid-cols-2 gap-4">{ROLE_DEMOS.map((demo) => <section key={demo.email} className="rounded-xl border border-divider bg-surface p-5 space-y-3">
      <h2 className="font-heading text-base font-bold text-ink">{ROLE_LABELS[demo.role]}</h2>
      <p className="text-sm text-ink">{demo.name}</p><p className="text-xs text-ink-muted">{demo.description}</p>
      <button type="button" onClick={() => { previewDemoAccount(demo.email); navigate(landingPath(demo.role)) }} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary">{session?.user.email === demo.email ? 'Return to' : 'Preview'} {ROLE_LABELS[demo.role].toLowerCase()}</button>
    </section>)}</div>
    <p className="text-xs text-ink-muted">Try a cashier refund request, preview the manager to approve it, then preview the cashier to process it. Stockkeepers can submit counts and adjustment requests for the manager or owner to review.</p>
  </div>
}
