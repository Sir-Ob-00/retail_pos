export interface CategoryColorToken {
  id: string
  label: string
  swatch: string
  iconBg: string
  iconText: string
  pillBg: string
  pillText: string
  border: string
}

export const CATEGORY_COLOR_TOKENS: CategoryColorToken[] = [
  {
    id: 'plum',
    label: 'Plum',
    swatch: 'bg-primary',
    iconBg: 'bg-selected',
    iconText: 'text-primary',
    pillBg: 'bg-selected/70',
    pillText: 'text-primary',
    border: 'border-primary/25',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: 'bg-indigo-600',
    iconBg: 'bg-indigo-50',
    iconText: 'text-indigo-700',
    pillBg: 'bg-indigo-50',
    pillText: 'text-indigo-700',
    border: 'border-indigo-200',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatch: 'bg-sky-600',
    iconBg: 'bg-sky-50',
    iconText: 'text-sky-700',
    pillBg: 'bg-sky-50',
    pillText: 'text-sky-700',
    border: 'border-sky-200',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'bg-emerald-600',
    iconBg: 'bg-emerald-50',
    iconText: 'text-emerald-700',
    pillBg: 'bg-emerald-50',
    pillText: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-amber-600',
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-700',
    pillBg: 'bg-amber-50',
    pillText: 'text-amber-800',
    border: 'border-amber-200',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-rose-600',
    iconBg: 'bg-rose-50',
    iconText: 'text-rose-700',
    pillBg: 'bg-rose-50',
    pillText: 'text-rose-700',
    border: 'border-rose-200',
  },
  {
    id: 'violet',
    label: 'Violet',
    swatch: 'bg-violet-600',
    iconBg: 'bg-violet-50',
    iconText: 'text-violet-700',
    pillBg: 'bg-violet-50',
    pillText: 'text-violet-700',
    border: 'border-violet-200',
  },
  {
    id: 'slate',
    label: 'Slate',
    swatch: 'bg-slate-600',
    iconBg: 'bg-slate-100',
    iconText: 'text-slate-700',
    pillBg: 'bg-slate-100',
    pillText: 'text-slate-700',
    border: 'border-slate-200',
  },
]

const PRESET_DEFAULTS: Record<string, string> = {
  laptops: 'indigo',
  desktops: 'violet',
  monitors: 'sky',
  accessories: 'amber',
  general: 'slate',
  groceries: 'emerald',
  beverages: 'sky',
  household: 'plum',
  electronics: 'indigo',
  cosmetics: 'rose',
}

export function resolveCategoryColor(colorId?: string, name?: string): CategoryColorToken {
  if (colorId) {
    const found = CATEGORY_COLOR_TOKENS.find((c) => c.id === colorId)
    if (found) return found
  }
  const normalized = (name || '').trim().toLowerCase()
  const presetId = PRESET_DEFAULTS[normalized]
  if (presetId) {
    const found = CATEGORY_COLOR_TOKENS.find((c) => c.id === presetId)
    if (found) return found
  }
  // Deterministic hash fallback based on category name so uncolored categories still look varied
  let hash = 0
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0
  }
  return CATEGORY_COLOR_TOKENS[hash % CATEGORY_COLOR_TOKENS.length] || CATEGORY_COLOR_TOKENS[0]
}
