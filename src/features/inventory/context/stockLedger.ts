import type { InventoryActor, InventoryState, StockDocument, StockDocumentAction, StockDocumentKind } from '../types'

export const canEditStock = (role: InventoryActor['role']) =>
  ['platform_operator', 'business_owner', 'branch_manager', 'stockkeeper'].includes(role)
export const canApproveStock = (role: InventoryActor['role']) =>
  ['platform_operator', 'business_owner', 'branch_manager'].includes(role)
export const validStockQuantity = (quantity: number) => Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= 999999999

function assertAccess(actor: InventoryActor, branchId: string, approval = false) {
  if (!actor.branchIds.includes(branchId)) throw new Error('This shop is outside your assigned branch access.')
  if (!(approval ? canApproveStock(actor.role) : canEditStock(actor.role))) {
    throw new Error(approval ? 'An owner or branch manager must approve and post this entry.' : 'Your role cannot change stock.')
  }
}

export function staleStockLines(state: InventoryState, document: StockDocument) {
  return document.lines.filter((line) => {
    const balance = state.balances.find((b) => b.id === line.balanceId && b.branchId === document.branchId)
    return !balance || balance.revision !== line.revision || balance.onHand !== line.expected ||
      (document.kind === 'opening' && balance.initialized)
  })
}

function assertCurrent(state: InventoryState, document: StockDocument) {
  if (staleStockLines(state, document).length) throw new Error('Stock changed after this entry was started. Refresh affected lines, recount them, and submit for review again.')
}

export function createStockDocument(
  state: InventoryState,
  input: { id: string; kind: StockDocumentKind; branchId: string; reference: string; balanceIds: string[] },
  actor: InventoryActor,
  at: string,
): InventoryState {
  assertAccess(actor, input.branchId)
  if (!input.reference.trim()) throw new Error('Enter an opening-stock reference or count reference.')
  if (!input.balanceIds.length) throw new Error('Select at least one product.')
  if (new Set(input.balanceIds).size !== input.balanceIds.length || state.documents.some((d) => d.id === input.id)) throw new Error('Duplicate entry or product selection.')
  const balances = input.balanceIds.map((id) => {
    const balance = state.balances.find((b) => b.id === id && b.branchId === input.branchId)
    if (!balance) throw new Error('Selected product does not belong to this shop.')
    if (input.kind === 'opening' && (balance.initialized || balance.onHand !== 0)) throw new Error('Opening stock is only available for products with no prior stock activity. Use a stock count for existing balances.')
    if (input.kind === 'count' && !balance.initialized) throw new Error('Post opening stock for this product before counting it.')
    return balance
  })
  const document: StockDocument = {
    id: input.id, kind: input.kind, businessId: actor.businessId,
    branchId: input.branchId, branchName: balances[0].branchName,
    reference: input.reference.trim(), note: '', status: 'Draft',
    createdAt: at, createdBy: actor.name,
    lines: balances.map((b) => ({ balanceId: b.id, productName: b.productName, sku: b.sku, image: b.image, unit: b.unit || 'Each', expected: b.onHand, revision: b.revision, counted: null })),
    history: [{ action: 'Draft created', actor: actor.name, at }],
  }
  return { ...state, documents: [document, ...state.documents] }
}

export function updateStockDraft(state: InventoryState, id: string, patch: { quantities?: Record<string, number | null>; note?: string }, actor: InventoryActor): InventoryState {
  const document = getDocument(state, id, actor)
  if (document.status !== 'Draft') throw new Error('Return this entry to draft before editing it.')
  const next = { ...document, note: patch.note ?? document.note, lines: document.lines.map((line) => ({ ...line, counted: patch.quantities && Object.hasOwn(patch.quantities, line.balanceId) ? patch.quantities[line.balanceId] : line.counted })) }
  return replaceDocument(state, next)
}

function getDocument(state: InventoryState, id: string, actor: InventoryActor) {
  const document = state.documents.find((d) => d.id === id && d.businessId === actor.businessId)
  if (!document) throw new Error('Stock entry was not found in this business.')
  assertAccess(actor, document.branchId)
  return document
}

function replaceDocument(state: InventoryState, document: StockDocument): InventoryState {
  return { ...state, documents: state.documents.map((d) => d.id === document.id ? document : d) }
}

export function transitionStockDocument(state: InventoryState, id: string, action: StockDocumentAction, actor: InventoryActor, at: string): InventoryState {
  const document = getDocument(state, id, actor)
  if (document.status === 'Posted') throw new Error('This entry is already posted. Posted stock entries cannot be changed or posted again.')
  if (document.status === 'Cancelled') throw new Error('This entry was cancelled. Create a new entry to continue.')
  const record = (next: StockDocument, label: string) => replaceDocument(state, { ...next, history: [...document.history, { action: label, actor: actor.name, at }] })
  if (action === 'cancel') return record({ ...document, status: 'Cancelled', approvedAt: undefined, approvedBy: undefined }, 'Cancelled without changing stock')

  if (action === 'recount' || action === 'edit') {
    const stale = new Set(staleStockLines(state, document).map((line) => line.balanceId))
    const lines = document.lines.map((line) => {
      if (action !== 'recount' || !stale.has(line.balanceId)) return line
      const balance = state.balances.find((b) => b.id === line.balanceId)
      if (!balance || (document.kind === 'opening' && balance.initialized)) throw new Error('Opening stock was already established for an affected product. Start a new entry with eligible products.')
      return { ...line, expected: balance.onHand, revision: balance.revision, counted: null }
    })
    return record({ ...document, lines, status: 'Draft', approvedAt: undefined, approvedBy: undefined }, action === 'recount' ? 'Affected lines refreshed; recount required' : 'Returned to draft')
  }

  assertCurrent(state, document)
  if (document.lines.some((line) => line.counted === null || !validStockQuantity(line.counted))) throw new Error('Enter a non-negative whole quantity for every selected product. Zero is allowed; blanks are not counted.')
  const hasVariance = document.lines.some((line) => line.counted !== line.expected)
  if (document.kind === 'count' && hasVariance && !document.note.trim()) throw new Error('Add a note explaining the stock-count variances before review.')

  if (action === 'submit') {
    if (document.status !== 'Draft') throw new Error('Only a draft can be submitted for review.')
    return record({ ...document, status: 'In Review' }, 'Submitted for variance review')
  }
  assertAccess(actor, document.branchId, true)
  if (action === 'approve') {
    if (document.status !== 'In Review') throw new Error('Submit this entry for review before approval.')
    return record({ ...document, status: 'Approved', approvedBy: actor.name, approvedAt: at }, 'Approved')
  }
  if (document.status !== 'Approved') throw new Error('Approve this entry before posting stock.')

  // All lines are checked before changing any balance or appending movements.
  const byBalance = new Map(document.lines.map((line) => [line.balanceId, line]))
  const balances = state.balances.map((balance) => {
    const line = byBalance.get(balance.id)
    if (!line) return balance
    return { ...balance, onHand: line.counted!, initialized: true, revision: balance.revision + (line.counted !== line.expected || document.kind === 'opening' ? 1 : 0) }
  })
  const movements = document.lines.flatMap((line, index) => {
    const delta = line.counted! - line.expected
    if (delta === 0 && document.kind === 'count') return []
    return [{ ref: `${document.id}-${index + 1}`, productName: line.productName, sku: line.sku, image: line.image, branchId: document.branchId, branchName: document.branchName,
      type: document.kind === 'opening' ? 'Opening Stock' as const : 'Count Adjustment' as const,
      qtyChange: delta, balanceAfter: line.counted!, actor: actor.name, time: at, sourceRef: `${document.id} · ${document.reference}`, reason: document.note }]
  })
  const posted = record({ ...document, status: 'Posted', postedAt: at, postedBy: actor.name }, 'Posted to stock ledger')
  return { ...posted, balances, movements: [...movements, ...state.movements] }
}

export function postManualStockMovement(state: InventoryState, input: { id: string; balanceId: string; delta: number; type: 'Received' | 'Adjusted' | 'Damaged'; reason: string }, actor: InventoryActor, at: string): InventoryState {
  if (input.type !== 'Received' && !canApproveStock(actor.role)) throw new Error('Manager approval is required to post a stock adjustment. Submit an approval request.')
  const target = state.balances.find((b) => b.id === input.balanceId)
  if (!target) throw new Error('Select an available product and shop.')
  assertAccess(actor, target.branchId)
  if (!Number.isSafeInteger(input.delta) || input.delta === 0 || Math.abs(input.delta) > 999999999 || (input.type === 'Received' && input.delta < 0)) throw new Error('Enter a valid whole quantity. Received quantities must be positive.')
  if (!input.reason.trim()) throw new Error('Enter a movement reason or reference.')
  const balanceAfter = target.onHand + input.delta
  if (!Number.isSafeInteger(balanceAfter) || Math.abs(balanceAfter) > 999999999) throw new Error('The resulting balance is outside the supported range.')
  return {
    ...state,
    balances: state.balances.map((b) => b.id === target.id ? { ...b, onHand: balanceAfter, revision: b.revision + 1, initialized: true } : b),
    movements: [{ ref: input.id, productName: target.productName, sku: target.sku, image: target.image, branchId: target.branchId, branchName: target.branchName, type: input.type, qtyChange: input.delta, balanceAfter, actor: actor.name, time: at, reason: input.reason.trim() }, ...state.movements],
  }
}
