import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('./stockLedger.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { createStockDocument, updateStockDraft, transitionStockDocument, postManualStockMovement, staleStockLines } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const owner = { id: 'owner', name: 'Owner', role: 'business_owner', businessId: 'business-1', branchIds: ['shop-1'] }
const stockkeeper = { ...owner, id: 'keeper', name: 'Stockkeeper', role: 'stockkeeper' }
const at = '2026-12-02T10:00:00Z'
const balance = (id, onHand, initialized = true) => ({ id, productName: id, sku: `SKU-${id}`, image: '', branchId: 'shop-1', branchName: 'Main shop', onHand, revision: initialized ? 2 : 0, initialized, reorder: 5 })
const seed = () => ({ balances: [balance('existing', 10), balance('new', 0, false), balance('negative', -1)], movements: [], documents: [] })
const create = (state, kind = 'count', ids = ['existing'], id = 'doc-1', actor = owner) => createStockDocument(state, { id, kind, branchId: 'shop-1', reference: 'Stock check', balanceIds: ids }, actor, at)
const fill = (state, quantities = { existing: 8 }, note = 'Two damaged items found') => updateStockDraft(state, 'doc-1', { quantities, note }, owner)
const transition = (state, action, actor = owner, id = 'doc-1') => transitionStockDocument(state, id, action, actor, at)
const reviewed = (state) => transition(state, 'submit')
const approved = (state) => transition(reviewed(state), 'approve')
const move = (state) => postManualStockMovement(state, { id: 'MOV-1', balanceId: 'existing', delta: 2, type: 'Received', reason: 'Delivery' }, owner, at)

test('opening stock only changes quantities on post and produces a linked opening movement', () => {
  const original = seed()
  let state = create(original, 'opening', ['new'])
  state = fill(state, { new: 12 }, '')
  state = approved(state)
  assert.equal(state.balances.find((b) => b.id === 'new').onHand, 0)
  assert.equal(state.movements.length, 0)
  state = transition(state, 'post')
  const result = state.balances.find((b) => b.id === 'new')
  assert.equal(result.onHand, 12)
  assert.equal(result.initialized, true)
  assert.equal(result.revision, 1)
  assert.equal(state.movements[0].type, 'Opening Stock')
  assert.equal(state.movements[0].qtyChange, 12)
  assert.match(state.movements[0].sourceRef, /doc-1.*Stock check/)
  assert.equal(state.documents[0].approvedBy, 'Owner')
  assert.equal(state.documents[0].postedBy, 'Owner')
  assert.equal(state.documents[0].history.length, 4)
  assert.equal(original.balances.find((b) => b.id === 'new').onHand, 0)
})

test('opening stock cannot overwrite existing history, even a zero balance', () => {
  assert.throws(() => create(seed(), 'opening', ['existing']), /no prior stock/)
  const state = seed()
  state.balances[0].onHand = 0
  assert.throws(() => create(state, 'opening', ['existing']), /no prior stock/)
  assert.throws(() => create(seed(), 'count', ['new']), /opening stock/)
})

test('count posts signed differences including negative stock recovery in one operation', () => {
  let state = create(seed(), 'count', ['existing', 'negative'])
  state = fill(state, { existing: 8, negative: 0 })
  state = transition(approved(state), 'post')
  assert.equal(state.balances.find((b) => b.id === 'existing').onHand, 8)
  assert.equal(state.balances.find((b) => b.id === 'negative').onHand, 0)
  assert.deepEqual(state.movements.map((m) => m.qtyChange), [-2, 1])
  assert.ok(state.movements.every((m) => m.type === 'Count Adjustment'))
  assert.equal(state.balances.find((b) => b.id === 'existing').revision, 3)
})

test('blank quantities are distinct from zero; invalid whole units are rejected', () => {
  assert.throws(() => reviewed(create(seed())), /every selected product/)
  for (const value of [-1, 1.5, NaN, Infinity, 1000000000]) {
    assert.throws(() => reviewed(fill(create(seed()), { existing: value })), /whole quantity/)
  }
  const zero = transition(approved(fill(create(seed()), { existing: 0 })), 'post')
  assert.equal(zero.balances[0].onHand, 0)
})

test('variances require an explanation; balanced counts need no movement', () => {
  assert.throws(() => reviewed(fill(create(seed()), { existing: 8 }, '  ')), /note explaining/)
  const state = transition(approved(fill(create(seed()), { existing: 10 }, '')), 'post')
  assert.equal(state.documents[0].status, 'Posted')
  assert.equal(state.movements.length, 0)
  assert.equal(state.balances[0].revision, 2)
})

test('stockkeepers prepare and submit, but managers approve and post', () => {
  let state = create(seed(), 'count', ['existing'], 'doc-1', stockkeeper)
  state = updateStockDraft(state, 'doc-1', { quantities: { existing: 9 }, note: 'Missing item' }, stockkeeper)
  state = transition(state, 'submit', stockkeeper)
  assert.throws(() => transition(state, 'approve', stockkeeper), /owner or branch manager/)
  state = transition(state, 'approve', { ...owner, role: 'branch_manager' })
  assert.throws(() => transition(state, 'post', stockkeeper), /owner or branch manager/)
  assert.equal(transition(state, 'post').documents[0].status, 'Posted')
})

test('branch, business, and cashier access are checked for writes', () => {
  assert.throws(() => create(seed(), 'count', ['existing'], 'doc-1', { ...owner, branchIds: [] }), /branch access/)
  assert.throws(() => create(seed(), 'count', ['existing'], 'doc-1', { ...owner, role: 'cashier' }), /role cannot/)
  const state = create(seed())
  assert.throws(() => transition(state, 'cancel', { ...owner, businessId: 'other-business' }), /not found/)
  assert.throws(() => createStockDocument(seed(), { id: 'x', kind: 'count', branchId: 'shop-2', reference: 'x', balanceIds: ['existing'] }, { ...owner, branchIds: ['shop-2'] }, at), /does not belong/)
})

test('stale stock blocks review, approval, and post without changing any balances', () => {
  const draft = fill(create(seed()))
  const review = reviewed(draft)
  const approval = transition(review, 'approve')
  for (const [state, action] of [[draft, 'submit'], [review, 'approve'], [approval, 'post']]) {
    const changed = move(state)
    const snapshot = structuredClone(changed)
    assert.equal(staleStockLines(changed, changed.documents[0]).length, 1)
    assert.throws(() => transition(changed, action), /Stock changed/)
    assert.deepEqual(changed, snapshot)
  }
})

test('refreshing stale lines clears only affected quantities and requires a new approval', () => {
  let state = approved(fill(create(seed(), 'count', ['existing', 'negative']), { existing: 8, negative: 0 }))
  state = transition(move(state), 'recount')
  const document = state.documents[0]
  assert.equal(document.status, 'Draft')
  assert.equal(document.approvedBy, undefined)
  assert.equal(document.lines[0].expected, 12)
  assert.equal(document.lines[0].counted, null)
  assert.equal(document.lines[1].counted, 0)
  assert.throws(() => transition(state, 'post'), /every selected product/)
  state = fill(state, { existing: 11 })
  assert.equal(transition(approved(state), 'post').balances[0].onHand, 11)
})

test('unapproved entries cannot post; posted entries cannot edit, cancel, or post twice', () => {
  const draft = fill(create(seed()))
  assert.throws(() => transition(draft, 'post'), /Approve this entry/)
  assert.throws(() => transition(draft, 'approve'), /Submit this entry/)
  const posted = transition(approved(draft), 'post')
  for (const action of ['post', 'edit', 'cancel', 'recount']) assert.throws(() => transition(posted, action), /already posted/)
  assert.throws(() => fill(posted), /Return this entry to draft/)
  const returned = transition(approved(draft), 'edit')
  assert.equal(returned.documents[0].status, 'Draft')
  assert.equal(returned.documents[0].approvedBy, undefined)
})

test('competing opening entries cannot initialize the same balance twice; zero opening is recorded', () => {
  let state = fill(create(seed(), 'opening', ['new']), { new: 0 }, '')
  state = create(state, 'opening', ['new'], 'doc-2')
  state = transition(approved(state), 'post')
  assert.equal(state.movements[0].qtyChange, 0)
  assert.equal(state.balances.find((b) => b.id === 'new').initialized, true)
  assert.throws(() => transition(state, 'submit', owner, 'doc-2'), /Stock changed/)
  assert.throws(() => transition(state, 'recount', owner, 'doc-2'), /already established/)
  state = transition(state, 'cancel', owner, 'doc-2')
  assert.equal(state.documents.find((d) => d.id === 'doc-2').status, 'Cancelled')
  assert.throws(() => transition(state, 'edit', owner, 'doc-2'), /cancelled/)
})

test('receiving establishes stock history and invalid manual quantities cannot change balances', () => {
  const state = seed()
  for (const delta of [0, -1, 1.2, NaN]) assert.throws(() => postManualStockMovement(state, { id: 'm', balanceId: 'new', delta, type: 'Received', reason: 'Delivery' }, owner, at), /valid whole quantity/)
  const received = postManualStockMovement(state, { id: 'm', balanceId: 'new', delta: 5, type: 'Received', reason: 'Delivery' }, owner, at)
  assert.throws(() => create(received, 'opening', ['new']), /no prior stock/)
  assert.equal(state.balances.find((b) => b.id === 'new').onHand, 0)
})
