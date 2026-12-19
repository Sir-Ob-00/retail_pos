/** Formats a major-unit amount with two decimals (no currency code). */
export function formatMoney(amount: number): string {
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/** Converts an API `*Minor` integer to major units (2-decimal currencies). */
export function fromMinor(amountMinor: number | null | undefined, exponent = 2): number {
  if (amountMinor === null || amountMinor === undefined || !Number.isFinite(amountMinor)) return 0
  return amountMinor / 10 ** exponent
}

/** Converts a major-unit amount (e.g. a form value) to an API `*Minor` integer. */
export function toMinor(amount: number | string, exponent = 2): number {
  const value = typeof amount === 'string' ? Number(amount.replace(/,/g, '')) : amount
  if (!Number.isFinite(value)) return 0
  return Math.round(value * 10 ** exponent)
}

/** "GHS 1,234.50" from a minor amount. */
export function formatMinor(amountMinor: number | null | undefined, currency = 'GHS'): string {
  return `${currency} ${formatMoney(fromMinor(amountMinor))}`
}

export function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw.length === 10 ? `${raw}T12:00:00` : raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}
