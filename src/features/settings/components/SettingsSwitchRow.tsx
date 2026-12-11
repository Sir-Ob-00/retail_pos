interface SettingsSwitchRowProps {
  title: string
  description: string
  checked: boolean
  ariaLabel?: string
  onToggle: (next: boolean) => void
}

export function SettingsSwitchRow({
  title,
  description,
  checked,
  ariaLabel,
  onToggle,
}: SettingsSwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-divider bg-app/30 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-semibold text-ink">{title}</p>
        <p className="text-[11px] text-ink-muted mt-0.5 leading-snug">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || title}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
          checked ? 'bg-primary' : 'bg-divider'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}
