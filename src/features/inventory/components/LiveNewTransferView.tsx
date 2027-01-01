import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listInventoryBalances,
  type LiveStockBalance,
} from '../api/inventoryApi'
import { createTransfer } from '../api/transfersApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, PlusIcon, TrashIcon } from '../../../shared/ui/icons'

interface DraftLine {
  uid: string
  productId: string
  quantity: string
}

export function LiveNewTransferView() {
  const navigate = useNavigate()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)

  const defaultFrom = session?.activeBranch?.id || branches[0]?.id || ''
  const defaultTo = branches.find((b) => b.id !== defaultFrom)?.id || ''

  const [fromBranchId, setFromBranchId] = useState(defaultFrom)
  const [toBranchId, setToBranchId] = useState(defaultTo)
  const [reference, setReference] = useState('')
  const [sourceBalances, setSourceBalances] = useState<LiveStockBalance[]>([])
  const [balancesLoading, setBalancesLoading] = useState(true)
  const [lines, setLines] = useState<DraftLine[]>([
    { uid: 'ln-1', productId: '', quantity: '1' },
  ])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token || !businessId || !fromBranchId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listInventoryBalances(token, businessId, {
          branchId: fromBranchId,
          productStatus: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const tracked = res.balances.filter((b) => b.product.trackStock)
        setSourceBalances(tracked)
        if (tracked.length > 0) {
          setLines((prev) =>
            prev.map((ln, idx) =>
              idx === 0 && !ln.productId ? { ...ln, productId: tracked[0].product.id } : ln,
            ),
          )
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load source branch stock.'))
        }
      } finally {
        if (!controller.signal.aborted) setBalancesLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, fromBranchId])

  const balanceByProduct = useMemo(
    () => new Map(sourceBalances.map((b) => [b.product.id, b])),
    [sourceBalances],
  )

  const addLine = () => {
    const used = new Set(lines.map((l) => l.productId))
    const next = sourceBalances.find((b) => !used.has(b.product.id)) || sourceBalances[0]
    setLines((prev) => [
      ...prev,
      {
        uid: `ln-${Date.now()}-${prev.length + 1}`,
        productId: next?.product.id || '',
        quantity: '1',
      },
    ])
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (restricted || submitting) return
    setError(null)

    if (!fromBranchId || !toBranchId) {
      setError('Select both source and destination branches.')
      return
    }
    if (fromBranchId === toBranchId) {
      setError('Source and destination branches must be different.')
      return
    }

    const builtLines: Array<{ productId: string; quantity: number }> = []
    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i]
      if (!ln.productId) {
        setError(`Line ${i + 1}: Select a product.`)
        return
      }
      if (seen.has(ln.productId)) {
        setError(`Line ${i + 1}: Each product can only appear once.`)
        return
      }
      seen.add(ln.productId)
      const qty = Number.parseInt(ln.quantity, 10)
      if (!Number.isFinite(qty) || qty < 1) {
        setError(`Line ${i + 1}: Quantity must be at least 1.`)
        return
      }
      builtLines.push({ productId: ln.productId, quantity: qty })
    }

    setSubmitting(true)
    try {
      const created = await createTransfer(token, businessId, {
        fromBranchId,
        toBranchId,
        reference: reference.trim() || null,
        lines: builtLines,
      })
      navigate(`/inventory/transfers/${encodeURIComponent(created.id)}`, {
        state: {
          notice: `Draft transfer ${created.number} created. Dispatch it when ready to move stock.`,
        },
      })
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create draft transfer.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5 pb-10 max-w-4xl">
      <div>
        <Link
          to="/inventory/transfers"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Transfers</span>
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink tracking-tight">
          Draft Stock Transfer
        </h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Create a draft transfer between two branches. No stock moves until you dispatch it.
        </p>
      </div>

      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Creating transfers is disabled.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl border border-divider bg-surface p-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="trf-from" className="block text-xs font-medium text-ink-muted mb-1">
              From Branch *
            </label>
            <select
              id="trf-from"
              required
              value={fromBranchId}
              onChange={(e) => {
                const nextFrom = e.target.value
                setFromBranchId(nextFrom)
                setBalancesLoading(true)
                if (toBranchId === nextFrom) {
                  setToBranchId(branches.find((b) => b.id !== nextFrom)?.id || '')
                }
              }}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">Select source</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="trf-to" className="block text-xs font-medium text-ink-muted mb-1">
              To Branch *
            </label>
            <select
              id="trf-to"
              required
              value={toBranchId}
              onChange={(e) => setToBranchId(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            >
              <option value="">Select destination</option>
              {branches
                .filter((b) => b.id !== fromBranchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="trf-ref" className="block text-xs font-medium text-ink-muted mb-1">
              Reference (optional)
            </label>
            <input
              id="trf-ref"
              type="text"
              maxLength={80}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. Friday van"
              className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Items ({lines.length})</h2>
              <p className="text-xs text-ink-muted">
                Active stock-tracked products at the source branch.
              </p>
            </div>
            <button
              type="button"
              disabled={balancesLoading || lines.length >= 200}
              onClick={addLine}
              className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary cursor-pointer disabled:opacity-50"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          </div>

          {balancesLoading ? (
            <div className="py-6 text-center text-sm text-ink-muted">
              Loading source branch products...
            </div>
          ) : sourceBalances.length === 0 ? (
            <Alert variant="warning">
              No active stock-tracked products found at this source branch.
            </Alert>
          ) : (
            <div className="space-y-3">
              {lines.map((ln, idx) => {
                const bal = balanceByProduct.get(ln.productId)
                return (
                  <div
                    key={ln.uid}
                    className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end rounded-lg border border-divider bg-app/50 p-3"
                  >
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Product #{idx + 1}
                      </label>
                      <select
                        required
                        value={ln.productId}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.uid === ln.uid ? { ...row, productId: e.target.value } : row,
                            ),
                          )
                        }
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink"
                      >
                        <option value="">Select product...</option>
                        {sourceBalances.map((b) => (
                          <option key={b.product.id} value={b.product.id}>
                            {b.product.name}{b.product.sku ? ` (${b.product.sku})` : ''} — Available: {b.onHand}{' '}
                            {b.product.unitName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Quantity {bal ? `(on hand: ${bal.onHand})` : ''}
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={ln.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.uid === ln.uid ? { ...row, quantity: e.target.value } : row,
                            ),
                          )
                        }
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink"
                      />
                    </div>

                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        disabled={lines.length === 1}
                        onClick={() =>
                          setLines((prev) =>
                            prev.length > 1 ? prev.filter((row) => row.uid !== ln.uid) : prev,
                          )
                        }
                        className="h-9.5 w-9.5 inline-flex items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Link
            to="/inventory/transfers"
            className="inline-flex items-center h-10 rounded-lg border border-divider bg-surface px-4 text-sm font-medium text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || restricted || sourceBalances.length === 0}
            className="inline-flex items-center h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Creating draft...' : 'Create Draft Transfer'}
          </button>
        </div>
      </form>
    </div>
  )
}
