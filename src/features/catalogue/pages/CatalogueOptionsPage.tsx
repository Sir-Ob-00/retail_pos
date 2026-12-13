import { useContext, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveUnitsOptionsView } from '../components/LiveUnitsOptionsView'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueOption, CatalogueOptionKind } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, PlusIcon } from '../../../shared/ui/icons'

export default function CatalogueOptionsPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveUnitsOptionsView />
  }
  return <LegacyCatalogueOptionsPage />
}

function LegacyCatalogueOptionsPage() {
  const { catalogueCategories, productUnits, saveCatalogueOption, toggleCatalogueOption } =
    useWorkspaceData()

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center gap-3">
        <Link
          to="/catalogue"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to catalogue"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Categories &amp; Selling Units
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Organize your retail catalogue and choose how each product is sold at POS
          </p>
        </div>
      </div>

      <Alert variant="info" className="text-xs sm:text-sm">
        Units are labels for whole quantities: 2 Boxes means two boxes. Renaming a label never
        converts quantities or changes past receipts. Weighted sales and pack-size conversions are
        not included.
      </Alert>

      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <OptionEditor
          title="Categories"
          kind="categories"
          options={catalogueCategories}
          save={saveCatalogueOption}
          toggle={toggleCatalogueOption}
        />
        <OptionEditor
          title="Selling Units"
          kind="units"
          options={productUnits}
          save={saveCatalogueOption}
          toggle={toggleCatalogueOption}
        />
      </div>
    </div>
  )
}

function OptionEditor({
  title,
  kind,
  options,
  save,
  toggle,
}: {
  title: string
  kind: CatalogueOptionKind
  options: CatalogueOption[]
  save: (kind: CatalogueOptionKind, name: string, id?: string) => void
  toggle: (kind: CatalogueOptionKind, id: string) => void
}) {
  const [name, setName] = useState('')
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning'
    message: string
  } | null>(null)

  const run = (action: () => void, message: string) => {
    try {
      action()
      setFeedback({ variant: 'success', message })
      return true
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to save.',
      })
      return false
    }
  }

  return (
    <section className="rounded-xl border border-divider bg-surface p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-sm sm:text-base font-bold text-black">{title}</h2>
        <span className="text-xs text-ink-muted tabular-nums">
          {options.filter((o) => o.status === 'Active').length} active
        </span>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="text-xs sm:text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            run(
              () => save(kind, name),
              'Entry added. It is available in product forms and imports.',
            )
          ) {
            setName('')
          }
        }}
      >
        <input
          required
          maxLength={60}
          aria-label={`New ${kind === 'categories' ? 'category' : 'unit'} name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={kind === 'categories' ? 'e.g. Groceries' : 'e.g. Carton'}
          className="h-9.5 min-w-0 flex-1 rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
        />
        <button
          className="inline-flex h-9.5 items-center gap-1 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          type="submit"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>

      <ul className="space-y-2.5">
        {options.map((option) => (
          <li key={option.id} className="rounded-lg border border-divider/80 bg-app/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">{option.name}</span>
              <span
                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  option.status === 'Active'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-app text-ink-muted border border-divider'
                }`}
              >
                {option.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label={`Rename ${option.name}`}
                maxLength={60}
                value={edits[option.id] ?? option.name}
                onChange={(e) =>
                  setEdits((previous) => ({ ...previous, [option.id]: e.target.value }))
                }
                className="h-8.5 min-w-0 flex-1 rounded-lg border border-divider bg-surface px-2.5 text-xs sm:text-sm text-ink focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (
                    run(
                      () => save(kind, edits[option.id] ?? option.name, option.id),
                      'Label updated. Existing receipt snapshots are unchanged.',
                    )
                  ) {
                    setEdits((previous) => {
                      const next = { ...previous }
                      delete next[option.id]
                      return next
                    })
                  }
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:border-primary/40 transition cursor-pointer"
              >
                Save name
              </button>
              <button
                type="button"
                onClick={() =>
                  run(
                    () => toggle(kind, option.id),
                    option.status === 'Active' ? 'Entry archived.' : 'Entry restored.',
                  )
                }
                className="h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
              >
                {option.status === 'Active' ? 'Archive' : 'Restore'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
