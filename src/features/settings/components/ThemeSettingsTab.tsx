import { useState } from 'react'
import { CheckCircleIcon, ReceiptIcon, RefreshCwIcon, StoreIcon } from '../../../shared/ui/icons'
import { isValidHexColor, normalizeHexColor } from '../lib/settingsHelpers'
import type { ThemeConfig, ThemePreset } from '../types'

interface ColorFieldProps {
  label: string
  description: string
  colorValue: string
  placeholder: string
  onCommit: (hex: string) => void
}

function ColorPickerCard({
  label,
  description,
  colorValue,
  placeholder,
  onCommit,
}: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const displayValue = draft ?? colorValue
  const safeSwatchedColor = isValidHexColor(colorValue) ? colorValue : placeholder

  const handleTextChange = (raw: string) => {
    setDraft(raw)
    if (isValidHexColor(raw)) {
      onCommit(raw.trim().toUpperCase())
      setDraft(null)
    }
  }

  const handleBlur = () => {
    if (draft === null) return
    const normalized = normalizeHexColor(draft, safeSwatchedColor)
    onCommit(normalized)
    setDraft(null)
  }

  return (
    <div className="rounded-xl border border-divider bg-app/30 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-black">{label}</span>
        <span
          className="h-5 w-5 rounded-md border border-black/15 shadow-2xs shrink-0"
          style={{ backgroundColor: safeSwatchedColor }}
        />
      </div>

      <div className="flex items-center gap-2.5">
        <input
          aria-label={`Pick ${label.toLowerCase()}`}
          type="color"
          value={safeSwatchedColor}
          onChange={(e) => {
            setDraft(null)
            onCommit(e.target.value.toUpperCase())
          }}
          className="h-10 w-12 shrink-0 rounded-lg border border-divider bg-surface p-1 cursor-pointer"
        />
        <input
          aria-label={`Hex code for ${label.toLowerCase()}`}
          type="text"
          value={displayValue}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          maxLength={7}
          className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs sm:text-sm font-bold uppercase text-ink focus:border-primary focus:outline-none"
        />
      </div>

      <p className="text-[11px] text-ink-muted leading-relaxed">{description}</p>
    </div>
  )
}

interface ThemeSettingsTabProps {
  theme: ThemeConfig
  presets: ThemePreset[]
  currency: string
  onPrimaryChange: (hex: string) => void
  onSidebarChange: (hex: string) => void
  onAppBgChange: (hex: string) => void
  onApplyPreset: (presetId: string) => void
  onResetTheme: () => void
}

export function ThemeSettingsTab({
  theme,
  presets,
  currency,
  onPrimaryChange,
  onSidebarChange,
  onAppBgChange,
  onApplyPreset,
  onResetTheme,
}: ThemeSettingsTabProps) {
  return (
    <div className="space-y-5">
      {/* Custom Brand Color Pickers */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Custom Brand Color Engine
          </h2>
          <button
            type="button"
            onClick={onResetTheme}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>Reset Theme</span>
          </button>
        </div>

        <div className="p-5 space-y-5">
          <p className="text-xs text-ink-muted">
            Customize your primary brand accent, navigation sidebar, and workspace canvas. Changes
            apply immediately across buttons, badges, charts, and active controls.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <ColorPickerCard
              label="Primary Accent"
              description="Controls primary buttons, active tabs, chart highlights, and focus rings."
              colorValue={theme.primaryColor}
              placeholder="#6B336F"
              onCommit={onPrimaryChange}
            />
            <ColorPickerCard
              label="Sidebar Navigation"
              description="Controls the desktop navigation sidebar and mobile navigation drawer."
              colorValue={theme.sidebarColor}
              placeholder="#2B1734"
              onCommit={onSidebarChange}
            />
            <ColorPickerCard
              label="Workspace Canvas"
              description="Controls the subtle background behind cards, panels, and data tables."
              colorValue={theme.appBgColor}
              placeholder="#F1F2F5"
              onCommit={onAppBgChange}
            />
          </div>
        </div>
      </section>

      {/* Curated Presets */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">Curated Designer Themes</h2>
          <span className="text-xs font-semibold text-ink-muted">
            {theme.activePreset === 'custom'
              ? 'Custom Palette'
              : presets.find((p) => p.id === theme.activePreset)?.name || 'Preset Active'}
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {presets.map((preset) => {
            const isCurrent = theme.activePreset === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className={`text-left rounded-xl p-3.5 border transition cursor-pointer flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'border-primary ring-1 ring-primary/20 bg-selected/30'
                    : 'border-divider bg-surface hover:border-primary/40 hover:bg-app/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-ink">{preset.name}</span>
                    {isCurrent && <CheckCircleIcon className="h-4 w-4 text-primary shrink-0" />}
                  </div>
                  <p className="text-[11px] text-ink-muted mt-1 line-clamp-2">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-divider/60">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mr-1">
                    Palette
                  </span>
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: preset.primaryColor }}
                    title={`Primary: ${preset.primaryColor}`}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: preset.sidebarColor }}
                    title={`Sidebar: ${preset.sidebarColor}`}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: preset.appBgColor }}
                    title={`Canvas: ${preset.appBgColor}`}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Live Interface Preview */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">Live Interface Preview</h2>
        </div>

        <div className="p-5">
          <div
            className="rounded-xl border border-divider p-4 sm:p-5 transition-colors"
            style={{ backgroundColor: theme.appBgColor }}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {/* Buttons Preview */}
              <div className="rounded-xl border border-divider bg-surface p-4 space-y-2.5">
                <p className="text-xs font-bold text-black">Buttons &amp; Actions</p>
                <div className="space-y-2">
                  <button
                    type="button"
                    className="w-full h-9 rounded-lg bg-primary text-xs font-semibold text-on-primary transition"
                  >
                    Primary Action
                  </button>
                  <button
                    type="button"
                    className="w-full h-9 rounded-lg border border-divider bg-surface text-xs font-semibold text-ink"
                  >
                    Secondary Action
                  </button>
                </div>
              </div>

              {/* Sidebar Preview */}
              <div
                className="rounded-xl p-4 text-white flex flex-col justify-between"
                style={{ backgroundColor: theme.sidebarColor }}
              >
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/55 block">
                    Sidebar Navigation
                  </span>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary">
                      <StoreIcon className="h-3.5 w-3.5" />
                      <span>Active Screen</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/75">
                      <ReceiptIcon className="h-3.5 w-3.5" />
                      <span>Inactive Screen</span>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-white/45 pt-2 border-t border-white/10 mt-3">
                  Live Navigation Theme
                </p>
              </div>

              {/* Uniform White KPI Preview */}
              <div className="rounded-xl border border-divider bg-surface px-4 py-3.5 flex flex-col justify-between">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-black">Today&apos;s Revenue</p>
                  <p className="mt-1 font-heading text-lg font-extrabold text-primary tabular-nums">
                    {currency} 14,850.00
                  </p>
                </div>
                <p className="mt-2 text-[11px] text-ink-muted">
                  Uniform KPI card with live accent color
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
