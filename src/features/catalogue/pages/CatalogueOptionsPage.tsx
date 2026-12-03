import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { CatalogueOption, CatalogueOptionKind } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'

export default function CatalogueOptionsPage() {
  const { catalogueCategories, productUnits, saveCatalogueOption, toggleCatalogueOption } = useWorkspaceData()
  return <div className="max-w-4xl space-y-4 pb-8">
    <Link to="/catalogue" className="text-sm font-semibold text-primary underline">Back to catalogue</Link>
    <div><h1 className="font-heading text-xl font-bold text-ink">Categories &amp; Selling Units</h1><p className="mt-1 text-sm text-ink-muted">Organize any retail catalogue and choose how each product is sold.</p></div>
    <Alert variant="info">Units are labels for whole quantities: 2 Boxes means two boxes. Renaming a label never converts quantities or changes past receipts. Weighted sales and pack-size conversions are not included.</Alert>
    <div className="grid gap-4 md:grid-cols-2">
      <OptionEditor title="Categories" kind="categories" options={catalogueCategories} save={saveCatalogueOption} toggle={toggleCatalogueOption} />
      <OptionEditor title="Selling Units" kind="units" options={productUnits} save={saveCatalogueOption} toggle={toggleCatalogueOption} />
    </div>
  </div>
}

function OptionEditor({ title, kind, options, save, toggle }: { title: string; kind: CatalogueOptionKind; options: CatalogueOption[]; save: (kind: CatalogueOptionKind, name: string, id?: string) => void; toggle: (kind: CatalogueOptionKind, id: string) => void }) {
  const [name, setName] = useState('')
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'warning'; message: string } | null>(null)
  const run = (action: () => void, message: string) => {
    try { action(); setFeedback({ variant: 'success', message }); return true }
    catch (cause) { setFeedback({ variant: 'warning', message: cause instanceof Error ? cause.message : 'Unable to save.' }); return false }
  }
  return <section className="rounded-xl border border-divider bg-surface p-4 space-y-4">
    <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
    {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (run(() => save(kind, name), 'Entry added. It is available in product forms and imports.')) setName('') }}>
      <input required maxLength={60} aria-label={`New ${kind === 'categories' ? 'category' : 'unit'} name`} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'categories' ? 'e.g. Groceries' : 'e.g. Carton'} className="min-w-0 flex-1 rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink" />
      <button className="rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary" type="submit">Add</button>
    </form>
    <ul className="space-y-3">{options.map((option) => <li key={option.id} className="rounded-lg border border-divider p-3 space-y-2">
      <label className="block text-xs font-semibold text-ink">{option.name} <span className="text-ink-muted">({option.status})</span><input aria-label={`Rename ${option.name}`} maxLength={60} value={edits[option.id] ?? option.name} onChange={(e) => setEdits((previous) => ({ ...previous, [option.id]: e.target.value }))} className="mt-1 block w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm" /></label>
      <div className="flex gap-2"><button type="button" onClick={() => { if (run(() => save(kind, edits[option.id] ?? option.name, option.id), 'Label updated. Existing receipt snapshots are unchanged.')) setEdits((previous) => { const next = { ...previous }; delete next[option.id]; return next }) }} className="rounded-lg border border-divider px-3 py-1.5 text-xs font-semibold text-primary">Save name</button><button type="button" onClick={() => run(() => toggle(kind, option.id), option.status === 'Active' ? 'Entry archived.' : 'Entry restored.')} className="rounded-lg border border-divider px-3 py-1.5 text-xs font-semibold text-ink">{option.status === 'Active' ? 'Archive' : 'Restore'}</button></div>
    </li>)}</ul>
  </section>
}
