import { useContext } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveDeliveryDetailView } from '../components/LiveDeliveryDetailView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile, escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowLeftIcon,
  BoxesIcon,
  CheckCircleIcon,
  DownloadIcon,
  PrinterIcon,
  ShoppingCartIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

export function DeliveryDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveDeliveryDetailView />
  }
  return <LegacyDeliveryDetailPage />
}

function LegacyDeliveryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const { deliveries } = useWorkspaceData()
  const justPosted = Boolean((location.state as { justPosted?: boolean } | null)?.justPosted)

  const delivery = deliveries.find((d) => d.id === id)
  const currency = delivery?.currency || session?.activeBusiness.currency || 'GHS'

  if (!delivery) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">
          Delivery receipt <strong>{id}</strong> was not found.
        </Alert>
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Inventory</span>
        </Link>
      </div>
    )
  }

  const handlePrint = () => {
    const rowsHtml = delivery.lines
      .map(
        (l) => `
        <tr>
          <td><strong>${l.productName}</strong><br/><span class="muted">${l.sku}</span></td>
          <td class="right">+${l.quantity} ${escapeHtml(l.unit || 'Each')}</td>
          <td class="right">${currency} ${formatMoney(l.unitCost)}</td>
          <td class="right bold">${currency} ${formatMoney(l.lineTotal)}</td>
        </tr>`,
      )
      .join('')

    printHtmlDocument(
      `Goods Received Note ${delivery.id}`,
      `
      <div class="doc">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
          <div>
            <h1>Goods Received Note (GRN)</h1>
            <div class="muted">${delivery.branchName}</div>
          </div>
          <div style="text-align:right;">
            <div class="bold" style="font-size:16px;">${delivery.id}</div>
            <span class="badge">${delivery.status}</span>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;font-size:13px;">
          <div><span class="muted">Supplier:</span> <strong>${delivery.supplier}</strong></div>
          <div><span class="muted">Delivery Ref:</span> <strong>${delivery.deliveryReference}</strong></div>
          <div><span class="muted">Received By:</span> <strong>${delivery.receivedBy}</strong></div>
          <div><span class="muted">Received At:</span> <strong>${new Date(delivery.receivedAt).toLocaleString()}</strong></div>
        </div>
        ${delivery.notes ? `<p style="font-size:12px;" class="muted">Notes: ${delivery.notes}</p>` : ''}
        <table>
          <thead>
            <tr><th>Product</th><th class="right">Qty</th><th class="right">Unit Cost</th><th class="right">Line Total</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="text-align:right;font-size:15px;margin-top:12px;">
          <div>Total Units: <strong>+${delivery.totalUnits}</strong></div>
          <div>Grand Total: <strong>${currency} ${formatMoney(delivery.totalCost)}</strong></div>
        </div>
      </div>`,
    )
  }

  const handleExportCsv = () => {
    downloadCsvFile(`${delivery.id}.csv`, [
      ['GRN ID', 'Supplier', 'Delivery Ref', 'Branch', 'SKU', 'Product', 'Qty Received', 'Unit', 'Unit Cost', 'Line Total'],
      ...delivery.lines.map((l) => [
        delivery.id,
        delivery.supplier,
        delivery.deliveryReference,
        delivery.branchName,
        l.sku,
        l.productName,
        l.quantity,
        l.unit || 'Each',
        l.unitCost,
        l.lineTotal,
      ]),
    ])
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/inventory"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider/90 bg-surface text-ink-muted hover:text-ink hover:border-primary/40 transition shadow-2xs"
            aria-label="Back to Inventory"
          >
            <ArrowLeftIcon className="h-4.5 w-4.5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink font-mono">
                {delivery.id}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                <CheckCircleIcon className="h-3.5 w-3.5" />
                {delivery.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted">
              Goods Received Note · {delivery.supplier} · {delivery.branchName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-primary" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <PrinterIcon className="h-3.5 w-3.5 text-primary" />
            <span>Print GRN</span>
          </button>
          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <ShoppingCartIcon className="h-3.5 w-3.5" />
            <span>Sell at POS</span>
          </Link>
        </div>
      </div>

      {justPosted && (
        <Alert variant="success" className="text-sm">
          Delivery <strong>{delivery.id}</strong> posted! Stock balances for{' '}
          <strong>{delivery.branchName}</strong> have been incremented by{' '}
          <strong>+{delivery.totalUnits} units</strong> and are ready for checkout.
        </Alert>
      )}

      {/* Metadata Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Supplier</p>
          <p className="text-sm font-bold text-ink mt-1 truncate">{delivery.supplier}</p>
          <p className="text-[11px] font-mono text-ink-muted mt-0.5">
            Ref: {delivery.deliveryReference}
          </p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Receiving Shop</p>
          <p className="text-sm font-bold text-ink mt-1 truncate">{delivery.branchName}</p>
          <p className="text-[11px] text-ink-muted mt-0.5">By {delivery.receivedBy}</p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Units Received</p>
          <p className="font-heading text-xl font-bold text-emerald-700 tabular-nums mt-1">
            +{delivery.totalUnits}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">{delivery.lines.length} product lines</p>
        </div>
        <div className="rounded-xl border border-divider/90 bg-surface p-3.5 shadow-2xs">
          <p className="text-xs text-ink-muted">Total Cost Value</p>
          <p className="font-heading text-xl font-bold text-ink tabular-nums mt-1">
            {currency} {formatMoney(delivery.totalCost)}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            {new Date(delivery.receivedAt).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Itemized Delivery Table */}
      <div className="rounded-xl border border-primary/15 bg-surface shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-primary/15 bg-selected/45">
          <div className="flex items-center gap-2">
            <BoxesIcon className="h-4 w-4 text-primary" />
            <h2 className="font-heading text-sm font-bold text-ink">Received Line Items</h2>
          </div>
          {delivery.notes && <span className="text-xs text-ink-muted">{delivery.notes}</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-divider/70 bg-selected/25 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 pl-4 pr-3">Product</th>
                <th className="py-2.5 px-3 text-right">Qty Received</th>
                <th className="py-2.5 px-3 text-right">Unit Cost</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60 text-sm">
              {delivery.lines.map((line, index) => (
                <tr key={`${line.productId}-${index}`} className="hover:bg-selected/20 transition-colors">
                  <td className="py-3 pl-4 pr-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ThumbnailImage
                        src={line.image}
                        alt={line.productName}
                        className="h-10 w-10 rounded-lg border border-divider/70 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{line.productName}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{line.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums text-emerald-700">
                    +{line.quantity} {line.unit || 'Each'}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-ink-muted">
                    {currency} {formatMoney(line.unitCost)}
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right font-bold tabular-nums text-ink">
                    {currency} {formatMoney(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-divider bg-selected/35 font-bold text-ink">
                <td className="py-3 pl-4 pr-3">Grand Total</td>
                <td className="py-3 px-3 text-right tabular-nums text-emerald-700">
                  +{delivery.totalUnits}
                </td>
                <td className="py-3 px-3" />
                <td className="py-3 pl-3 pr-4 text-right font-heading text-base tabular-nums text-primary">
                  {currency} {formatMoney(delivery.totalCost)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}

export default DeliveryDetailPage
