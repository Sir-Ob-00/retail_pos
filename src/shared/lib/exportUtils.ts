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
 * Prints the prepared document in an offscreen frame if pop-ups are blocked.
 */
export function printHtmlDocument(title: string, bodyHtml: string) {
  const fullHtml = /^\s*(?:<!doctype\s+html|<html\b)/i.test(bodyHtml) ? bodyHtml : `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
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
    const frame = document.createElement('iframe')
    frame.title = title
    frame.style.cssText = 'position:fixed;width:820px;height:720px;border:0;left:-10000px;top:0;'
    document.body.appendChild(frame)
    const target = frame.contentWindow
    if (!target) { frame.remove(); throw new Error('Unable to prepare the print document.') }
    target.addEventListener('afterprint', () => frame.remove(), { once: true })
    target.document.open()
    target.document.write(fullHtml)
    target.document.close()
    window.setTimeout(() => { target.focus(); target.print() }, 200)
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

export function escapeHtml(value: string | number) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}

/** Parse quoted CSV fields and reject malformed quoting. */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const input = text.replace(/^\uFEFF/, '')
  const finishField = () => { row.push(field.trim()); field = ''; closed = false }
  const finishRow = () => { finishField(); if (row.some((cell) => cell.length)) rows.push(row); row = [] }
  for (let i = 0; i < input.length; i++) {
    const character = input[i]
    if (quoted) {
      if (character === '"') {
        if (input[i + 1] === '"') { field += '"'; i++ }
        else { quoted = false; closed = true }
      } else field += character
    } else if (character === ',') finishField()
    else if (character === '\r' || character === '\n') {
      finishRow()
      if (character === '\r' && input[i + 1] === '\n') i++
    } else if (character === '"') {
      if (closed || field.trim()) throw new Error('Malformed CSV: unexpected quote in an unquoted field.')
      quoted = true
    } else {
      if (closed && character.trim()) throw new Error('Malformed CSV: unexpected text after a closing quote.')
      field += character
    }
  }
  if (quoted) throw new Error('Malformed CSV: quoted field is not closed.')
  if (field.length || row.length || closed) finishRow()
  return rows
}
