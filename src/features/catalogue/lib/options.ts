import type { CatalogueOption, CatalogueOptionKind } from '../../../app/context/workspaceDataDef'
import type { DemoState } from '../../demo/types'
import type { InventoryActor } from '../../inventory/types'
import { requireCapability } from '../../auth/lib/permissions'

export const DEFAULT_CATEGORIES = ['General', 'Laptops', 'Desktops', 'Monitors', 'Accessories']
export const DEFAULT_UNITS = ['Each', 'Pack', 'Box', 'Bottle', 'Case']
type OptionState = Pick<DemoState, 'products' | 'categories' | 'units'>

export function catalogueOptions(state: OptionState) {
  const build = (kind: CatalogueOptionKind, names: string[]) => {
    const options = [...(state[kind] || [])]
    for (const name of names) if (!options.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      options.push({ id: `${kind}-legacy-${encodeURIComponent(name.toLowerCase())}`, name, status: 'Active' })
    }
    return options
  }
  return {
    categories: build('categories', [...(state.categories ? [] : DEFAULT_CATEGORIES), ...state.products.map((p) => p.category)]),
    units: build('units', [...(state.units ? [] : DEFAULT_UNITS), ...state.products.map((p) => p.unit || 'Each')]),
  }
}

export function saveOption(
  state: DemoState,
  kind: CatalogueOptionKind,
  input: { id: string; name: string; description?: string; color?: string },
  actor: InventoryActor,
): DemoState {
  requireCapability(actor.role, 'catalogue.write')
  const name = input.name.trim()
  if (!name || name.length > 60 || name.toLowerCase() === 'all') throw new Error('Enter a name of 1–60 characters. All is reserved for filtering.')
  const lists = catalogueOptions(state)
  const previous = lists[kind].find((o) => o.id === input.id)
  if (lists[kind].some((o) => o.id !== input.id && o.name.toLowerCase() === name.toLowerCase())) throw new Error('That name already exists. Restore the existing entry if it is archived.')
  const trimmedDesc = input.description !== undefined ? input.description.trim().slice(0, 200) : previous?.description
  const color = input.color !== undefined ? input.color : previous?.color
  const option: CatalogueOption = {
    id: input.id,
    name,
    status: previous?.status || 'Active',
    ...(trimmedDesc ? { description: trimmedDesc } : {}),
    ...(color ? { color } : {}),
  }
  return { ...state, ...lists, [kind]: previous ? lists[kind].map((o) => o.id === input.id ? option : o) : [...lists[kind], option],
    products: previous ? state.products.map((p) => kind === 'categories' && p.category === previous.name ? { ...p, category: name } : kind === 'units' && (p.unit || 'Each') === previous.name ? { ...p, unit: name } : p) : state.products }
}

export function deleteOption(
  state: DemoState,
  kind: CatalogueOptionKind,
  id: string,
  actor: InventoryActor,
): DemoState {
  requireCapability(actor.role, 'catalogue.write')
  const lists = catalogueOptions(state)
  const option = lists[kind].find((o) => o.id === id)
  if (!option) throw new Error('Entry not found.')
  const usedCount = state.products.filter(
    (p) => (kind === 'categories' ? p.category : p.unit || 'Each') === option.name,
  ).length
  if (usedCount > 0) {
    throw new Error(
      `Cannot delete "${option.name}" because ${usedCount} product${usedCount === 1 ? '' : 's'} still use it. Reassign those products first, or archive it instead.`,
    )
  }
  return { ...state, ...lists, [kind]: lists[kind].filter((o) => o.id !== id) }
}

export function toggleOption(state: DemoState, kind: CatalogueOptionKind, id: string, actor: InventoryActor): DemoState {
  requireCapability(actor.role, 'catalogue.write')
  const lists = catalogueOptions(state)
  const option = lists[kind].find((o) => o.id === id)
  if (!option) throw new Error('Entry not found.')
  if (option.status === 'Active' && state.products.some((p) => p.status === 'Active' && (kind === 'categories' ? p.category : p.unit || 'Each') === option.name)) throw new Error('Active products still use this entry. Reassign or retire those products before archiving it.')
  return { ...state, ...lists, [kind]: lists[kind].map((o) => o.id === id ? { ...o, status: o.status === 'Active' ? 'Archived' : 'Active' } : o) }
}

export function validateProductOptions(state: OptionState, category: string, unit: string) {
  const lists = catalogueOptions(state)
  if (!lists.categories.some((o) => o.name === category && o.status === 'Active')) throw new Error('Choose an active category. Create it in Categories & Units first.')
  if (!lists.units.some((o) => o.name === unit && o.status === 'Active')) throw new Error('Choose an active selling unit. Create it in Categories & Units first.')
}
