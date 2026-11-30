import { Link } from 'react-router'
import { ArrowLeftIcon, StoreIcon } from './icons'

export interface ModulePlaceholderProps {
  title: string
  description: string
  specSection: string
  badge?: string
}

export function ModulePlaceholder({
  title,
  description,
  specSection,
  badge = 'Coming in Phase 2',
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-3xl border border-divider bg-surface p-7 shadow-xs sm:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <StoreIcon className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                {badge}
              </span>
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-ink">
              {title}
            </h1>
            <p className="mt-2 text-sm text-ink-muted max-w-2xl leading-relaxed">
              {description}
            </p>
          </div>

          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app transition shadow-xs"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>Return to Overview</span>
          </Link>
        </div>

        <div className="mt-6 border-t border-divider/60 pt-4 flex items-center justify-between text-xs text-ink-muted">
          <span>Product Specification Reference: <strong>Section {specSection}</strong></span>
          <span>Tenant Scoped &middot; Role Protected</span>
        </div>
      </div>

      {/* Architecture Context */}
      <div className="rounded-2xl border border-divider bg-surface p-6 text-xs text-ink-muted space-y-3">
        <h3 className="font-heading text-sm font-bold text-ink">
          Module Readiness &amp; Architecture
        </h3>
        <p className="leading-relaxed">
          The layout and navigation shell are fully wired with active business and branch context. The domain components for this section will plug directly into this view using the shared UI primitives and tenant-isolated API helpers.
        </p>
      </div>
    </div>
  )
}

export default ModulePlaceholder
