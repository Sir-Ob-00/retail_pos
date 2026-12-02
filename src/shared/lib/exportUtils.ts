/**
 * Real browser export, CSV parsing, invoice download, and print utilities.
 */

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function downloadCsvFile(filename: string, rows: (string | number | null | undefined)[][]) {
  const csvContent = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadHtmlFile(filename: string, html: string) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Opens a clean print dialog for a formatted HTML receipt, GRN, or invoice.
 * Falls back gracefully to window.print() if pop-ups are blocked.
 */
export function printHtmlDocument(title: string, bodyHtml: string) {
  const fullHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
    .receipt { max-width: 360px; margin: 0 auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .doc { max-width: 780px; margin: 0 auto; }
    h1, h2, h3 { margin: 0 0 6px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 12px; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
    .right { text-align: right; }
    .muted { color: #64748b; }
    .bold { font-weight: 700; }
    .divider { border-top: 1px dashed #94a3b8; margin: 10px 0; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #ecfdf5; color: #065f46; font-size: 11px; font-weight: 700; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`

  const printWin = window.open('', '_blank', 'width=820,height=720')
  if (!printWin) {
    window.print()
    return
  }
  printWin.document.open()
  printWin.document.write(fullHtml)
  printWin.document.close()
  printWin.focus()
  window.setTimeout(() => {
    printWin.print()
  }, 200)
}

/**
 * RFC-4180 compliant lightweight CSV parser supporting quoted values & commas.
 */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  const normalized = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]
    const next = normalized[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentField.trim())
      currentField = ''
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim())
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow)
      currentRow = []
      currentField = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim())
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow)
      currentRow = []
      currentField = ''
    } else {
      currentField += ch
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow)
  }

  return rows
}
