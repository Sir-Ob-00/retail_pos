import { useState } from 'react'
import {
  BoxesIcon,
  BuildingIcon,
  CheckCircleIcon,
  DownloadIcon,
  PaletteIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SlidersIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useSettings } from '../context/useSettings'
import { useTheme } from '../context/useTheme'

type SettingsTab = 'theme' | 'business' | 'receipt' | 'pos' | 'inventory' | 'security'

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('theme')
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const {
    theme,
    presets,
    setPrimaryColor,
    setSidebarColor,
    setAppBgColor,
    applyPreset,
    resetToDefaultTheme,
  } = useTheme()

  const {
    settings,
    settingsError,
    updateBusinessSettings,
    updateReceiptSettings,
    updatePosCheckoutSettings,
    updateInventorySettings,
    updateSecuritySettings,
    resetAllSettingsToDefault,
  } = useSettings()

  const handleSave = () => {
    setIsSaving(true)
    setTimeout(() => {
      setIsSaving(false)
      setSaveFeedback('Settings saved in this browser. Connected demo behaviors use the updated values.')
      setTimeout(() => setSaveFeedback(null), 4000)
    }, 400)
  }

  const handleResetAll = () => {
    if (window.confirm('Reset all system configuration and theme colors to initial factory defaults?')) {
      resetToDefaultTheme()
      resetAllSettingsToDefault()
      setSaveFeedback('All settings and theme styling have been reset to factory defaults.')
      setTimeout(() => setSaveFeedback(null), 4000)
    }
  }

  // Pre-calculated tax preview
  const sampleSubtotal = 120.0
  const sampleTax = settings.receipt.taxIncludedInPrice
    ? (sampleSubtotal * (settings.receipt.taxRatePercent / (100 + settings.receipt.taxRatePercent))).toFixed(2)
    : ((sampleSubtotal * settings.receipt.taxRatePercent) / 100).toFixed(2)

  return (
    <div className="space-y-4 pb-12">
      {settingsError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{settingsError}</p>}
      {/* Top Header & Master Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1 border-b border-divider/60 pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-lg sm:text-xl font-bold tracking-tight text-ink">
              System Settings &amp; Configuration
            </h1>
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-primary">
              Owner Control
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Configure live brand colors, company profile, fiscal receipts, checkout rules, and ledger security.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-2 text-xs sm:text-sm font-semibold text-ink-muted hover:border-danger-ink/40 hover:bg-danger-surface hover:text-danger-ink transition shadow-2xs cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-primary-hover transition shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      {/* Save Toast Feedback */}
      {saveFeedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 animate-in fade-in-50 duration-200 shadow-2xs">
          <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* Segmented Settings Tab Navigation Track */}
      <div className="rounded-xl border border-divider/70 bg-app p-1 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          <button
            type="button"
            onClick={() => setActiveTab('theme')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'theme'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <PaletteIcon className={`h-4 w-4 ${activeTab === 'theme' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Themes &amp; Brand Colors</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('business')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'business'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <BuildingIcon className={`h-4 w-4 ${activeTab === 'business' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Business Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('receipt')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'receipt'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <PrinterIcon className={`h-4 w-4 ${activeTab === 'receipt' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Receipt &amp; Taxes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'pos'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <ReceiptIcon className={`h-4 w-4 ${activeTab === 'pos' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Checkout Policies</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <BoxesIcon className={`h-4 w-4 ${activeTab === 'inventory' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Inventory &amp; Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'security'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <ShieldCheckIcon className={`h-4 w-4 ${activeTab === 'security' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Security &amp; Partition</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: THEMES & CUSTOM COLOR PICKER (USER SPECIAL REQUIREMENT)           */}
      {/* ========================================================================= */}
      {activeTab === 'theme' && (
        <div className="space-y-4">
          {/* Main Color Customization Card */}
          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <PaletteIcon className="h-5 w-5 text-primary" />
                <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                  Live Custom Brand Color Engine
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">
                Customize your company&apos;s primary brand accent, sidebar navigation color, and app canvas tone.
                Colors apply dynamically across buttons, tabs, borders, and charts in real time.
              </p>
            </div>

            {/* Custom Pickers Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Picker 1: Primary Brand Color */}
              <div className="rounded-xl border border-divider/90 bg-app/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider text-ink">
                    1. Primary Accent
                  </span>
                  <span
                    className="h-5 w-5 rounded-md border border-black/15 shadow-2xs"
                    style={{ backgroundColor: theme.primaryColor }}
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    aria-label="Pick custom primary brand color"
                    type="color"
                    value={theme.primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-12 rounded-lg border border-divider bg-surface p-1 cursor-pointer"
                  />
                  <input
                    aria-label="Hex code for primary brand color"
                    type="text"
                    value={theme.primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs sm:text-sm font-bold uppercase text-ink focus:border-primary focus:outline-none"
                    placeholder="#6B336F"
                  />
                </div>

                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Controls buttons, active icons, selection pills, chart lines, and focus outlines.
                </p>
              </div>

              {/* Picker 2: Sidebar Navigation Color */}
              <div className="rounded-xl border border-divider/90 bg-app/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider text-ink">
                    2. Sidebar Background
                  </span>
                  <span
                    className="h-5 w-5 rounded-md border border-black/15 shadow-2xs"
                    style={{ backgroundColor: theme.sidebarColor }}
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    aria-label="Pick custom sidebar navigation color"
                    type="color"
                    value={theme.sidebarColor}
                    onChange={(e) => setSidebarColor(e.target.value)}
                    className="h-10 w-12 rounded-lg border border-divider bg-surface p-1 cursor-pointer"
                  />
                  <input
                    aria-label="Hex code for sidebar color"
                    type="text"
                    value={theme.sidebarColor}
                    onChange={(e) => setSidebarColor(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs sm:text-sm font-bold uppercase text-ink focus:border-primary focus:outline-none"
                    placeholder="#2B1734"
                  />
                </div>

                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Controls the persistent desktop navigation sidebar and mobile slide-out drawer.
                </p>
              </div>

              {/* Picker 3: Workspace App Canvas */}
              <div className="rounded-xl border border-divider/90 bg-app/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider text-ink">
                    3. App Canvas Gray
                  </span>
                  <span
                    className="h-5 w-5 rounded-md border border-black/15 shadow-2xs"
                    style={{ backgroundColor: theme.appBgColor }}
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    aria-label="Pick workspace background canvas color"
                    type="color"
                    value={theme.appBgColor}
                    onChange={(e) => setAppBgColor(e.target.value)}
                    className="h-10 w-12 rounded-lg border border-divider bg-surface p-1 cursor-pointer"
                  />
                  <input
                    aria-label="Hex code for workspace canvas color"
                    type="text"
                    value={theme.appBgColor}
                    onChange={(e) => setAppBgColor(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs sm:text-sm font-bold uppercase text-ink focus:border-primary focus:outline-none"
                    placeholder="#F1F2F5"
                  />
                </div>

                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Controls the background surrounding dashboard cards, table headers, and pill tracks.
                </p>
              </div>
            </div>

            {/* Curated Pre-Engineered Color Themes */}
            <div className="space-y-3 pt-2 border-t border-divider/60">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
                    Curated Designer Themes
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Click any preset for a professionally coordinated retail color system.
                  </p>
                </div>
                {theme.activePreset !== 'custom' && (
                  <span className="text-xs font-bold text-primary bg-selected px-2.5 py-1 rounded-md">
                    Preset Active
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {presets.map((preset) => {
                  const isCurrent = theme.activePreset === preset.id

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between ${
                        isCurrent
                          ? 'border-primary ring-2 ring-primary/20 bg-surface shadow-xs'
                          : 'border-divider hover:border-divider/80 bg-surface hover:bg-app/40'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold text-xs sm:text-sm text-ink">
                            {preset.name}
                          </span>
                          {isCurrent && (
                            <CheckCircleIcon className="h-4 w-4 text-primary shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-ink-muted line-clamp-2 mb-3">
                          {preset.description}
                        </p>
                      </div>

                      {/* Swatches strip */}
                      <div className="flex items-center gap-1.5 pt-2 border-t border-divider/40">
                        <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider mr-1">
                          Palette:
                        </span>
                        <div
                          className="h-4 w-4 rounded-full border border-black/10"
                          style={{ backgroundColor: preset.primaryColor }}
                          title={`Primary: ${preset.primaryColor}`}
                        />
                        <div
                          className="h-4 w-4 rounded-full border border-black/10"
                          style={{ backgroundColor: preset.sidebarColor }}
                          title={`Sidebar: ${preset.sidebarColor}`}
                        />
                        <div
                          className="h-4 w-4 rounded-full border border-black/10"
                          style={{ backgroundColor: preset.appBgColor }}
                          title={`Canvas: ${preset.appBgColor}`}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Interactive Real-Time Live UI Preview Sandbox */}
            <div className="pt-2 border-t border-divider/60 space-y-3">
              <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
                Live Interface Simulation
              </h3>
              <p className="text-xs text-ink-muted">
                Here is a live simulation of how your custom colors render on interactive elements throughout the POS app:
              </p>

              <div
                className="rounded-xl border border-divider p-4 sm:p-5 transition-colors"
                style={{ backgroundColor: theme.appBgColor }}
              >
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  {/* Preview Component 1: Action Button */}
                  <div className="rounded-xl border border-divider bg-surface p-4 shadow-2xs space-y-2.5">
                    <span className="font-bold uppercase tracking-wider text-[10px] text-ink-muted">
                      Buttons &amp; Actions
                    </span>
                    <div className="space-y-2">
                      <button
                        type="button"
                        className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-white shadow-2xs transition"
                      >
                        Primary Button
                      </button>
                      <button
                        type="button"
                        className="w-full rounded-lg border border-divider bg-surface py-2 text-xs font-semibold text-ink hover:bg-app transition"
                      >
                        Secondary Outline
                      </button>
                    </div>
                  </div>

                  {/* Preview Component 2: Sidebar simulation */}
                  <div
                    className="rounded-xl p-3.5 text-white flex flex-col justify-between shadow-xs"
                    style={{ backgroundColor: theme.sidebarColor }}
                  >
                    <div>
                      <span className="font-bold uppercase tracking-wider text-[9px] text-white/50 block mb-2">
                        Sidebar Navigation
                      </span>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-white shadow-xs">
                          <StoreIcon className="h-3.5 w-3.5" />
                          <span>Active Screen</span>
                        </div>
                        <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/70 hover:text-white">
                          <ReceiptIcon className="h-3.5 w-3.5" />
                          <span>Inactive Item</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] text-white/40 pt-2 border-t border-white/10 mt-2">
                      Sidebar Theme Preview
                    </div>
                  </div>

                  {/* Preview Component 3: KPI Card Simulation */}
                  <div className="rounded-xl border border-divider border-l-4 border-l-primary bg-surface p-4 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold uppercase tracking-wide text-xs text-ink-muted">
                          KPI Card
                        </span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-selected text-primary border border-primary/20">
                          <CheckCircleIcon className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="font-heading text-lg font-bold text-ink">
                        GHS 14,850.00
                      </div>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-primary">
                      Dynamic Primary Theme
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: BUSINESS PROFILE & LOCALIZATION                                    */}
      {/* ========================================================================= */}
      {activeTab === 'business' && (
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <BuildingIcon className="h-5 w-5 text-primary" />
              <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                Company &amp; Legal Entity Information
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              General business identity, operational currency, and official commercial registrations.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="trading-name-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Trading / Storefront Name
              </label>
              <input
                id="trading-name-input"
                type="text"
                value={settings.business.tradingName}
                onChange={(e) => updateBusinessSettings({ tradingName: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted mt-1 block">Displayed on customer receipts and reports.</span>
            </div>

            <div>
              <label htmlFor="legal-name-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Registered Legal Entity
              </label>
              <input
                id="legal-name-input"
                type="text"
                value={settings.business.legalName}
                onChange={(e) => updateBusinessSettings({ legalName: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted mt-1 block">Used for tax invoices and statutory reporting.</span>
            </div>

            <div>
              <label htmlFor="tax-id-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Tax Identification Number (TIN)
              </label>
              <input
                id="tax-id-input"
                type="text"
                value={settings.business.taxId}
                onChange={(e) => updateBusinessSettings({ taxId: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted mt-1 block">Ghana Revenue Authority (GRA) TIN format.</span>
            </div>

            <div>
              <label htmlFor="reg-num-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Registrar General Registration No.
              </label>
              <input
                id="reg-num-input"
                type="text"
                value={settings.business.registrationNumber}
                onChange={(e) => updateBusinessSettings({ registrationNumber: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-mono text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted mt-1 block">Commercial business registration code.</span>
            </div>

            <div>
              <label htmlFor="currency-select" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Base Operating Currency
              </label>
              <select
                id="currency-select"
                value={settings.business.currency}
                onChange={(e) => updateBusinessSettings({ currency: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
              >
                <option value="GHS">GHS — Ghanaian Cedi (GH&#8373;)</option>
                <option value="USD">USD — United States Dollar ($)</option>
                <option value="EUR">EUR — Euro (&euro;)</option>
                <option value="GBP">GBP — British Pound (&pound;)</option>
                <option value="NGN">NGN — Nigerian Naira (&#8358;)</option>
                <option value="KES">KES — Kenyan Shilling (KSh)</option>
              </select>
              <span className="text-[11px] text-ink-muted mt-1 block">Applies to future prices and shifts without exchange conversion. Close existing shifts before using the new currency; historical receipts keep their original currency.</span>
            </div>

            <div>
              <label htmlFor="timezone-select" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Operational Business Timezone
              </label>
              <select
                id="timezone-select"
                value={settings.business.timezone}
                onChange={(e) => updateBusinessSettings({ timezone: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
              >
                <option value="Africa/Accra">Africa/Accra (GMT+0) — Official Launch Zone</option>
                <option value="UTC">UTC Universal Time (GMT+0)</option>
                <option value="Africa/Lagos">Africa/Lagos (GMT+1) — West Africa Time</option>
                <option value="Africa/Nairobi">Africa/Nairobi (GMT+3) — East Africa Time</option>
                <option value="Europe/London">Europe/London (GMT+0 / BST)</option>
              </select>
              <span className="text-[11px] text-ink-muted mt-1 block">Sets daily sales closing cutoff time (midnight).</span>
            </div>

            <div>
              <label htmlFor="contact-email-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Operations Email
              </label>
              <input
                id="contact-email-input"
                type="email"
                value={settings.business.contactEmail}
                onChange={(e) => updateBusinessSettings({ contactEmail: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-phone-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Customer Hotline &amp; Phone
              </label>
              <input
                id="contact-phone-input"
                type="text"
                value={settings.business.contactPhone}
                onChange={(e) => updateBusinessSettings({ contactPhone: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="hq-address-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Headquarters Commercial Address
              </label>
              <input
                id="hq-address-input"
                type="text"
                value={settings.business.headquartersAddress}
                onChange={(e) => updateBusinessSettings({ headquartersAddress: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: RECEIPT & TAX TEMPLATE (WITH LIVE POS SLIP PREVIEW)                */}
      {/* ========================================================================= */}
      {activeTab === 'receipt' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Controls Form (7 cols) */}
          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-5 lg:col-span-7">
            <div>
              <div className="flex items-center gap-2">
                <PrinterIcon className="h-5 w-5 text-primary" />
                <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                  Thermal Receipt &amp; Tax Configuration
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">
                Configure printed 80mm thermal receipt headers, footer notices, and sales tax rules.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="receipt-header-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Receipt Header Title
                </label>
                <input
                  id="receipt-header-input"
                  type="text"
                  value={settings.receipt.headerTradingName}
                  onChange={(e) => updateReceiptSettings({ headerTradingName: e.target.value })}
                  className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="receipt-tagline-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Store Tagline
                </label>
                <input
                  id="receipt-tagline-input"
                  type="text"
                  value={settings.receipt.headerTagline}
                  onChange={(e) => updateReceiptSettings({ headerTagline: e.target.value })}
                  className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="receipt-footer-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Receipt Footer Policy Message
                </label>
                <textarea
                  id="receipt-footer-input"
                  rows={2}
                  value={settings.receipt.footerMessage}
                  onChange={(e) => updateReceiptSettings({ footerMessage: e.target.value })}
                  className="w-full rounded-lg border border-divider bg-surface p-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-divider/60">
                <div>
                  <label htmlFor="tax-label-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                    Tax Levy Name
                  </label>
                  <input
                    id="tax-label-input"
                    type="text"
                    value={settings.receipt.taxRateLabel}
                    onChange={(e) => updateReceiptSettings({ taxRateLabel: e.target.value })}
                    className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="tax-rate-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                    Statutory Tax Rate (%)
                  </label>
                  <input
                    id="tax-rate-input"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={settings.receipt.taxRatePercent}
                    onChange={(e) => updateReceiptSettings({ taxRatePercent: parseFloat(e.target.value) || 0 })}
                    className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2.5 pt-2 border-t border-divider/60">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.receipt.taxIncludedInPrice}
                    onChange={(e) => updateReceiptSettings({ taxIncludedInPrice: e.target.checked })}
                    className="h-4 w-4 rounded border-divider text-primary focus:ring-primary"
                  />
                  <span className="text-xs sm:text-sm font-medium text-ink">
                    Prices displayed in catalog include all statutory sales taxes (VAT inclusive)
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.receipt.showBarcode}
                    onChange={(e) => updateReceiptSettings({ showBarcode: e.target.checked })}
                    className="h-4 w-4 rounded border-divider text-primary focus:ring-primary"
                  />
                  <span className="text-xs sm:text-sm font-medium text-ink">
                    Print Code128 receipt barcode for fast scanner-based returns and refunds
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.receipt.showCashierName}
                    onChange={(e) => updateReceiptSettings({ showCashierName: e.target.checked })}
                    className="h-4 w-4 rounded border-divider text-primary focus:ring-primary"
                  />
                  <span className="text-xs sm:text-sm font-medium text-ink">
                    Print Serving Cashier Name and Till Identifier
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.receipt.autoPrintOnComplete}
                    onChange={(e) => updateReceiptSettings({ autoPrintOnComplete: e.target.checked })}
                    className="h-4 w-4 rounded border-divider text-primary focus:ring-primary"
                  />
                  <span className="text-xs sm:text-sm font-medium text-ink">
                    Open the browser receipt print dialog after any successful sale, including offline cash sales
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Live POS Thermal Slip Mockup (5 cols) */}
          <div className="rounded-xl border border-divider bg-app/50 p-4 sm:p-5 shadow-2xs flex flex-col items-center justify-center lg:col-span-5">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
              Live Thermal Paper Preview (80mm)
            </span>

            {/* Receipt Paper */}
            <div className="w-full max-w-[280px] bg-white border border-neutral-300 p-4 shadow-md font-mono text-[11px] text-neutral-800 space-y-2 select-none">
              <div className="text-center pb-2 border-b border-dashed border-neutral-300">
                <div className="font-bold text-xs uppercase tracking-wide">
                  {settings.receipt.headerTradingName || 'RETAIL POS'}
                </div>
                <div className="text-[10px] text-neutral-500">
                  {settings.receipt.headerTagline}
                </div>
                {settings.receipt.showBranchAddress && (
                  <div className="text-[9px] text-neutral-500 mt-0.5">
                    Osu Flagship &middot; 42 Oxford St, Accra
                  </div>
                )}
                <div className="text-[9px] text-neutral-500 font-bold mt-1">
                  TIN: {settings.business.taxId}
                </div>
              </div>

              {/* Meta */}
              <div className="text-[9px] text-neutral-600 space-y-0.5">
                <div className="flex justify-between">
                  <span>Receipt #:</span>
                  <span className="font-bold">REC-OSU-1049</span>
                </div>
                <div className="flex justify-between">
                  <span>Date/Time:</span>
                  <span>30 Nov 2026, 10:42 AM</span>
                </div>
                {settings.receipt.showCashierName && (
                  <div className="flex justify-between">
                    <span>Cashier:</span>
                    <span>Kofi Mensah (Till 01)</span>
                  </div>
                )}
              </div>

              {/* Sample Items */}
              <div className="border-t border-b border-dashed border-neutral-300 py-1.5 space-y-1">
                <div className="flex justify-between">
                  <span className="truncate pr-1">Cooking Oil 1L x2</span>
                  <span>75.00</span>
                </div>
                <div className="flex justify-between">
                  <span className="truncate pr-1">Jasmine Rice 5kg x1</span>
                  <span>45.00</span>
                </div>
              </div>

              {/* Total & Tax */}
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{settings.business.currency} {sampleSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-neutral-500 text-[9px]">
                  <span>{settings.receipt.taxRateLabel} ({settings.receipt.taxRatePercent}%):</span>
                  <span>{settings.business.currency} {sampleTax}</span>
                </div>
                <div className="flex justify-between font-bold text-xs border-t border-neutral-300 pt-1 text-black">
                  <span>TOTAL:</span>
                  <span>{settings.business.currency} {sampleSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-neutral-600 text-[9px] pt-0.5">
                  <span>CASH TENDER:</span>
                  <span>{settings.business.currency} 150.00</span>
                </div>
                <div className="flex justify-between text-neutral-600 text-[9px]">
                  <span>CHANGE DUE:</span>
                  <span>{settings.business.currency} 30.00</span>
                </div>
              </div>

              {/* Barcode Simulation */}
              {settings.receipt.showBarcode && (
                <div className="text-center pt-2 border-t border-dashed border-neutral-300">
                  <div className="tracking-widest font-extrabold text-[12px] bg-neutral-100 py-1 font-mono">
                    |||| | ||| ||||| || |||
                  </div>
                  <span className="text-[8px] text-neutral-400">REC-OSU-1049</span>
                </div>
              )}

              {/* Footer text */}
              <div className="text-center text-[9px] text-neutral-500 pt-1 leading-tight">
                {settings.receipt.footerMessage}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: POS & TILL CHECKOUT POLICIES                                       */}
      {/* ========================================================================= */}
      {activeTab === 'pos' && (
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <SlidersIcon className="h-5 w-5 text-primary" />
              <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                Till Checkout Rules &amp; Shift Permissions
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              Operational guardrails for cashier checkout, manager overrides, shift floats, and offline caching.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Allow Cashier Custom Discounts</div>
                <div className="text-xs text-ink-muted">When enabled, cashiers can enter line-item promo discounts at the till without manager PIN.</div>
              </div>
              <input
                aria-label="Allow cashier custom discounts"
                type="checkbox"
                checked={settings.posCheckout.allowCashierDiscounts}
                onChange={(e) => updatePosCheckoutSettings({ allowCashierDiscounts: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            {settings.posCheckout.allowCashierDiscounts && (
              <div className="pl-4 border-l-2 border-primary/40 space-y-1">
                <label htmlFor="max-discount-input" className="block text-xs font-bold text-ink uppercase tracking-wider">
                  Maximum Cashier Discretionary Discount (%)
                </label>
                <input
                  id="max-discount-input"
                  type="number"
                  min="1"
                  max="50"
                  value={settings.posCheckout.maxCashierDiscountPercent}
                  onChange={(e) => updatePosCheckoutSettings({ maxCashierDiscountPercent: parseInt(e.target.value) || 0 })}
                  className="h-9 w-32 rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Require Manager PIN for Receipt Voids &amp; Returns</div>
                <div className="text-xs text-ink-muted">Cashiers must summon a Branch Manager or Business Owner to authenticate returns.</div>
              </div>
              <input
                aria-label="Require manager PIN for voids"
                type="checkbox"
                checked={settings.posCheckout.requireManagerVoidApproval}
                onChange={(e) => updatePosCheckoutSettings({ requireManagerVoidApproval: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Mandatory Shift Opening Cash Float Entry</div>
                <div className="text-xs text-ink-muted">Forces cashiers to declare and count drawer opening float before opening the register.</div>
              </div>
              <input
                aria-label="Mandatory shift opening cash float"
                type="checkbox"
                checked={settings.posCheckout.requireOpeningFloat}
                onChange={(e) => updatePosCheckoutSettings({ requireOpeningFloat: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-divider/60">
              <div>
                <label htmlFor="idle-lock-select" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                  Till Idle Lockout Timer
                </label>
                <select
                  id="idle-lock-select"
                  value={settings.posCheckout.idleLockMinutes}
                  onChange={(e) => updatePosCheckoutSettings({ idleLockMinutes: parseInt(e.target.value) })}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
                >
                  <option value={1}>1 minute (Demo)</option>
                  <option value={5}>5 minutes of inactivity</option>
                  <option value={15}>15 minutes of inactivity (Standard)</option>
                  <option value={30}>30 minutes of inactivity</option>
                  <option value={0}>Never auto-lock (Busy flagship counter)</option>
                </select>
                <span className="text-[11px] text-ink-muted mt-1 block">Locks POS after inactivity. Unlock with demo credentials; the basket and queued sales stay intact. Zero disables the POS idle timer.</span>
              </div>

              <div>
                <label htmlFor="retention-select" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                  Offline Till Data Retention
                </label>
                <select
                  id="retention-select"
                  disabled
                  value={settings.posCheckout.offlineDataRetentionDays}
                  onChange={(e) => updatePosCheckoutSettings({ offlineDataRetentionDays: parseInt(e.target.value) })}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
                >
                  <option value={3}>3 days offline buffer</option>
                  <option value={7}>7 days offline buffer (Recommended)</option>
                  <option value={14}>14 days offline buffer</option>
                  <option value={30}>30 days offline buffer</option>
                </select>
                <span className="text-[11px] text-ink-muted mt-1 block">Preview only: retention cleanup is not implemented. Browser demo data and unsynced sales are retained.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: INVENTORY & LEDGER RULES                                           */}
      {/* ========================================================================= */}
      {activeTab === 'inventory' && (
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <BoxesIcon className="h-5 w-5 text-primary" />
              <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                Inventory Control &amp; Ledger Audit Rules
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              Double-entry movement controls, negative stock guardrails, and barcode scan logic.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="low-stock-threshold-input" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Default Low-Stock Alert Threshold
              </label>
              <input
                id="low-stock-threshold-input"
                type="number"
                min="1"
                max="500"
                value={settings.inventory.defaultLowStockThreshold}
                onChange={(e) => updateInventorySettings({ defaultLowStockThreshold: parseInt(e.target.value) || 0 })}
                className="h-10 w-48 rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted mt-1 block">Default reorder threshold for newly created products. Existing products keep their own threshold, used for alerts.</span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Allow Negative Inventory Checkout</div>
                <div className="text-xs text-ink-muted">Unavailable in this demo: checkout enforces available stock. Offline discrepancies are reviewed during sync.</div>
              </div>
              <input
                aria-label="Allow negative inventory checkout"
                type="checkbox"
                checked={false}
                disabled
                onChange={(e) => updateInventorySettings({ allowNegativeStock: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Barcode Auto-Increment (+1) Mode</div>
                <div className="text-xs text-ink-muted">Scanning an already scanned barcode automatically increments its line item quantity by 1.</div>
              </div>
              <input
                aria-label="Barcode auto-increment mode"
                type="checkbox"
                checked={settings.inventory.barcodeAutoAddQuantity}
                onChange={(e) => updateInventorySettings({ barcodeAutoAddQuantity: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Require Manager Approval for Stock Count Variances</div>
                <div className="text-xs text-ink-muted">Always enforced in this demo: stock counts require manager approval before posting.</div>
              </div>
              <input
                aria-label="Require manager approval for stock counts"
                type="checkbox"
                checked={true}
                disabled
                onChange={(e) => updateInventorySettings({ requireCountApproval: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            {/* Immutability Audit Badge */}
            <div className="rounded-xl border border-divider bg-app/40 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 shrink-0">
                  <ShieldCheckIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-xs sm:text-sm text-ink">
                    Immutable Double-Entry Ledger Protection
                  </div>
                  <div className="text-xs text-ink-muted">
                    Balances are mathematically recomputed from verified movement records. Stock balances cannot be edited arbitrarily.
                  </div>
                </div>
              </div>
              <span className="hidden sm:inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 shrink-0">
                Active &amp; Enforced
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: SECURITY & DATA RETENTION                                          */}
      {/* ========================================================================= */}
      {activeTab === 'security' && (
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-6 shadow-2xs space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="h-5 w-5 text-primary" />
              <h2 className="font-heading text-base sm:text-lg font-bold text-ink">
                Security, Multi-Factor Authentication &amp; Backups
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              Granular tenant partitioning, manager MFA requirements, and automated ledger exports.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-lg border border-divider bg-app/20">
              <div>
                <div className="font-bold text-sm text-ink">Enforce 6-Digit TOTP MFA for Managers &amp; Owners</div>
                <div className="text-xs text-ink-muted">When enabled, manager and owner logins and session unlocks require a six-digit demo code. Enrolled users still require MFA when this policy is off.</div>
              </div>
              <input
                aria-label="Enforce 6-digit TOTP MFA"
                type="checkbox"
                checked={settings.security.enforceMfaForManagers}
                onChange={(e) => updateSecuritySettings({ enforceMfaForManagers: e.target.checked })}
                className="h-5 w-5 rounded border-divider text-primary focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="session-timeout-select" className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Back-Office Inactivity Lock
              </label>
              <select
                id="session-timeout-select"
                value={settings.security.sessionTimeoutMinutes}
                onChange={(e) => updateSecuritySettings({ sessionTimeoutMinutes: parseInt(e.target.value) })}
                className="h-10 w-full sm:w-80 rounded-lg border border-divider bg-surface px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
              >
                <option value={1}>1 minute (Demo)</option>
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour (Recommended)</option>
                <option value={240}>4 hours</option>
                <option value={480}>8 hours (Full shift)</option>
              </select>
            </div>

            {/* Tenant Isolation Info */}
            <div className="rounded-xl border border-divider bg-app/30 p-4 space-y-2">
              <div className="font-bold text-xs sm:text-sm text-ink flex items-center gap-2">
                <StoreIcon className="h-4 w-4 text-primary" />
                <span>Tenant Partition Verification</span>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                Your business records are strictly partitioned under tenant key <code className="font-mono text-ink font-bold">tenant_apex_retail_gh</code>. Cross-business leaks and unauthenticated till pairing attempts are rejected at the edge.
              </p>
            </div>

            {/* Data Export / Backup Action */}
            <div className="rounded-xl border border-divider p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface">
              <div>
                <div className="font-bold text-sm text-ink">Settings Snapshot</div>
                <div className="text-xs text-ink-muted">Download the settings configuration as JSON. This file contains settings only.</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `retail_pos_settings_${new Date().toISOString().slice(0, 10)}.json`
                  a.click()
                  URL.revokeObjectURL(url)
                  setSaveFeedback('Settings snapshot exported successfully.')
                  setTimeout(() => setSaveFeedback(null), 3000)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3.5 py-2 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition shadow-2xs shrink-0 cursor-pointer"
              >
                <DownloadIcon className="h-4 w-4 text-primary" />
                <span>Download Snapshot</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SettingsPage
