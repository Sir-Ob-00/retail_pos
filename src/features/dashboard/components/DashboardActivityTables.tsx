import { useState } from 'react'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowRightLeftIcon,
  BoxesIcon,
  CheckCircleIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
} from '../../../shared/ui/icons'

export interface DashboardActivityTablesProps {
  currency: string
  selectedBranchId: string
}

type TabType = 'sales' | 'inventory' | 'shifts'

export function DashboardActivityTables({
  currency,
  selectedBranchId,
}: DashboardActivityTablesProps) {
  const [activeTab, setActiveTab] = useState<TabType>('sales')
  const [searchQuery, setSearchQuery] = useState('')

  // 1. Sales Data
  const allSales = [
    {
      id: 'REC-OSU-1049',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '10:42 AM',
      till: 'Till 01',
      cashier: 'Kofi Mensah',
      cashierAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Vegetable Cooking Oil 1L',
      image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=120&auto=format&fit=crop&q=80',
      itemsCount: '4 items',
      tender: 'Cash',
      amount: '385.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-EL-2034',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      time: '10:38 AM',
      till: 'Till 01',
      cashier: 'Emmanuel Tetteh',
      cashierAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Jasmine Fragrant Rice 5kg',
      image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=120&auto=format&fit=crop&q=80',
      itemsCount: '7 items',
      tender: 'Mobile Money',
      amount: '750.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1048',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '10:35 AM',
      till: 'Till 02',
      cashier: 'Abena Osei',
      cashierAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Whole Milk Powder 400g',
      image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=120&auto=format&fit=crop&q=80',
      itemsCount: '12 items',
      tender: 'Cash',
      amount: '1,240.50',
      status: 'Confirmed',
    },
    {
      id: 'REC-EL-2033',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      time: '10:22 AM',
      till: 'Till 02',
      cashier: 'Grace Asante',
      cashierAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Natural Mineral Water 500ml',
      image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=120&auto=format&fit=crop&q=80',
      itemsCount: '3 items',
      tender: 'Cash',
      amount: '165.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1047',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '10:18 AM',
      till: 'Till 01',
      cashier: 'Kofi Mensah',
      cashierAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Golden Brown Sugar 1kg',
      image: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?w=120&auto=format&fit=crop&q=80',
      itemsCount: '2 items',
      tender: 'Mobile Money',
      amount: '95.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1046',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '09:55 AM',
      till: 'Till 02',
      cashier: 'Abena Osei',
      cashierAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      primaryItem: 'Table Iodized Salt 500g',
      image: 'https://images.unsplash.com/photo-1518110903416-d84d720b0806?w=120&auto=format&fit=crop&q=80',
      itemsCount: '1 item',
      tender: 'Cash',
      amount: '45.00',
      status: 'Refunded',
    },
  ]

  // 2. Stock Movements Data
  const allMovements = [
    {
      ref: 'MOV-2026-0891',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '10:30 AM',
      product: 'Jasmine Fragrant Rice 5kg',
      sku: 'SKU-RIC-005',
      image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=120&auto=format&fit=crop&q=80',
      type: 'Goods Received',
      typeBadge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      qtyChange: '+50',
      balanceAfter: '142 units',
      actor: 'Kofi Addo',
    },
    {
      ref: 'MOV-2026-0890',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '10:42 AM',
      product: 'Vegetable Cooking Oil 1L',
      sku: 'SKU-OIL-001',
      image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=120&auto=format&fit=crop&q=80',
      type: 'Till Checkout Sale',
      typeBadge: 'bg-selected text-primary border-primary/20',
      qtyChange: '-2',
      balanceAfter: '4 units (Low)',
      actor: 'Till 01 (Auto)',
    },
    {
      ref: 'MOV-2026-0889',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      time: '09:45 AM',
      product: 'Milk Powder 400g',
      sku: 'SKU-MLK-002',
      image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=120&auto=format&fit=crop&q=80',
      type: 'Intra-Shop Transfer In',
      typeBadge: 'bg-purple-50 text-purple-800 border-purple-200',
      qtyChange: '+20',
      balanceAfter: '65 units',
      actor: 'Emmanuel T.',
    },
    {
      ref: 'MOV-2026-0888',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      time: '09:15 AM',
      product: 'Table Salt 500g',
      sku: 'SKU-SLT-010',
      image: 'https://images.unsplash.com/photo-1518110903416-d84d720b0806?w=120&auto=format&fit=crop&q=80',
      type: 'Count Adjustment',
      typeBadge: 'bg-amber-50 text-amber-900 border-amber-200',
      qtyChange: '-1',
      balanceAfter: '89 units',
      actor: 'Abena Osei',
    },
    {
      ref: 'MOV-2026-0887',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      time: '08:50 AM',
      product: 'Brown Sugar 1kg',
      sku: 'SKU-SGR-004',
      image: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?w=120&auto=format&fit=crop&q=80',
      type: 'Damage Write-off',
      typeBadge: 'bg-rose-50 text-rose-800 border-rose-200',
      qtyChange: '-2',
      balanceAfter: '31 units',
      actor: 'Grace Asante',
    },
  ]

  // 3. Shift Cash Reconciliation Data
  const allShifts = [
    {
      id: 'SHF-OSU-042',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      till: 'Till 01',
      cashier: 'Kofi Mensah',
      cashierAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      float: '200.00',
      cashSales: '4,850.00',
      cashRefunds: '45.00',
      expected: '5,005.00',
      counted: '5,005.00',
      variance: '0.00',
      status: 'Balanced',
    },
    {
      id: 'SHF-OSU-041',
      branchId: 'br_osu',
      branchName: 'Osu Flagship',
      till: 'Till 02',
      cashier: 'Abena Osei',
      cashierAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      float: '200.00',
      cashSales: '3,420.00',
      cashRefunds: '0.00',
      expected: '3,620.00',
      counted: '3,625.00',
      variance: '+5.00',
      status: 'Over (+5.00)',
    },
    {
      id: 'SHF-EL-019',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      till: 'Till 01',
      cashier: 'Emmanuel Tetteh',
      cashierAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80',
      float: '150.00',
      cashSales: '2,940.00',
      cashRefunds: '0.00',
      expected: '3,090.00',
      counted: '3,090.00',
      variance: '0.00',
      status: 'Balanced',
    },
    {
      id: 'SHF-EL-018',
      branchId: 'br_east_legon',
      branchName: 'East Legon Branch',
      till: 'Till 02',
      cashier: 'Grace Asante',
      cashierAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80',
      float: '150.00',
      cashSales: '1,890.00',
      cashRefunds: '0.00',
      expected: '2,040.00',
      counted: '2,040.00',
      variance: '0.00',
      status: 'Balanced',
    },
  ]

  const filteredSales = allSales
    .filter((s) => selectedBranchId === 'all' || s.branchId === selectedBranchId)
    .filter(
      (s) =>
        !searchQuery ||
        s.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.cashier.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.tender.toLowerCase().includes(searchQuery.toLowerCase()),
    )

  const filteredMovements = allMovements
    .filter((m) => selectedBranchId === 'all' || m.branchId === selectedBranchId)
    .filter(
      (m) =>
        !searchQuery ||
        m.ref.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.product.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.sku.toLowerCase().includes(searchQuery.toLowerCase()),
    )

  const filteredShifts = allShifts.filter(
    (sh) => selectedBranchId === 'all' || sh.branchId === selectedBranchId,
  )

  return (
    <div className="rounded-xl border border-divider bg-surface shadow-2xs overflow-hidden">
      {/* Tab Navigation Header & Search Bar */}
      <div className="flex flex-col gap-2.5 border-b border-divider bg-app/40 px-4 pt-3 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Tab Buttons Pill Track */}
        <div className="flex items-center gap-1 rounded-xl bg-app p-1 border border-divider/70 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'sales'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <ReceiptIcon className={`h-4 w-4 ${activeTab === 'sales' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Recent Sales ({filteredSales.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <BoxesIcon className={`h-4 w-4 ${activeTab === 'inventory' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Stock Ledger ({filteredMovements.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shifts')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'shifts'
                ? 'bg-surface text-ink font-bold shadow-xs border border-divider/60'
                : 'text-ink-muted hover:text-ink hover:bg-surface/50'
            }`}
          >
            <RefreshCwIcon className={`h-4 w-4 ${activeTab === 'shifts' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Cash Reconciliation ({filteredShifts.length})</span>
          </button>
        </div>

        {/* Live Filter Search Bar */}
        {activeTab !== 'shifts' && (
          <div className="relative flex items-center min-w-[200px] max-w-xs">
            <SearchIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder={activeTab === 'sales' ? 'Filter receipt, cashier...' : 'Filter SKU, product...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full rounded-md border border-divider/80 bg-surface pl-8 pr-3 text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Sales & Receipts Table */}
      {activeTab === 'sales' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-divider text-ink-muted uppercase tracking-wider text-xs font-bold bg-app/30">
                <th className="py-3 px-4 font-bold">Receipt Reference</th>
                <th className="py-3 px-3 font-bold">Time</th>
                <th className="py-3 px-3 font-bold">Branch</th>
                <th className="py-3 px-3 font-bold">Till &amp; Cashier</th>
                <th className="py-3 px-3 font-bold">Purchased Items</th>
                <th className="py-3 px-3 font-bold">Payment</th>
                <th className="py-3 px-3 font-bold text-right">Amount ({currency})</th>
                <th className="py-3 px-4 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/50">
              {filteredSales.map((sale) => (
                <tr key={sale.id} className="hover:bg-app/40 transition">
                  <td className="py-2.5 px-4 font-mono font-bold text-ink text-xs sm:text-sm">
                    {sale.id}
                  </td>
                  <td className="py-2.5 px-3 text-ink-muted text-xs sm:text-sm">{sale.time}</td>
                  <td className="py-2.5 px-3 font-medium text-ink text-xs sm:text-sm">
                    {sale.branchName}
                  </td>
                  <td className="py-2.5 px-3 text-ink text-xs sm:text-sm">
                    <div className="font-semibold">{sale.till}</div>
                    <div className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5">
                      <ThumbnailImage
                        src={sale.cashierAvatar}
                        alt={sale.cashier}
                        className="h-4.5 w-4.5 rounded-full"
                        isAvatar
                      />
                      <span>{sale.cashier}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <ThumbnailImage
                        src={sale.image}
                        alt={sale.primaryItem}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-xs sm:text-sm truncate max-w-[140px]">
                          {sale.primaryItem}
                        </div>
                        <div className="text-xs text-ink-muted">{sale.itemsCount}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center rounded bg-app border border-divider/60 px-2 py-0.5 text-xs font-semibold text-ink">
                      {sale.tender}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-ink text-sm">
                    {sale.amount}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        sale.status === 'Confirmed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      <CheckCircleIcon className="h-3 w-3" />
                      <span>{sale.status}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: Stock Movements Ledger */}
      {activeTab === 'inventory' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-divider text-ink-muted uppercase tracking-wider text-xs font-bold bg-app/30">
                <th className="py-3 px-4 font-bold">Movement Ref</th>
                <th className="py-3 px-3 font-bold">Product &amp; SKU</th>
                <th className="py-3 px-3 font-bold">Branch</th>
                <th className="py-3 px-3 font-bold">Movement Type</th>
                <th className="py-3 px-3 font-bold text-center">Change</th>
                <th className="py-3 px-3 font-bold">Balance After</th>
                <th className="py-3 px-4 font-bold">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/50">
              {filteredMovements.map((mov) => (
                <tr key={mov.ref} className="hover:bg-app/40 transition">
                  <td className="py-2.5 px-4 font-mono text-ink font-semibold text-xs sm:text-sm">
                    {mov.ref}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <ThumbnailImage
                        src={mov.image}
                        alt={mov.product}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-ink text-xs sm:text-sm truncate max-w-[180px]">
                          {mov.product}
                        </div>
                        <div className="text-xs text-ink-muted font-mono">{mov.sku}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-ink text-xs sm:text-sm">
                    {mov.branchName}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${mov.typeBadge}`}
                    >
                      {mov.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`font-heading text-sm font-extrabold ${
                        mov.qtyChange.startsWith('+') ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mov.qtyChange}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-ink text-xs sm:text-sm">
                    {mov.balanceAfter}
                  </td>
                  <td className="py-2.5 px-4 text-ink-muted text-xs">
                    {mov.actor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Shift Cash Reconciliation */}
      {activeTab === 'shifts' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-divider text-ink-muted uppercase tracking-wider text-xs font-bold bg-app/30">
                <th className="py-3 px-4 font-bold">Shift ID</th>
                <th className="py-3 px-3 font-bold">Branch &amp; Till</th>
                <th className="py-3 px-3 font-bold">Cashier</th>
                <th className="py-3 px-3 font-bold text-right">Float</th>
                <th className="py-3 px-3 font-bold text-right">Cash Sales</th>
                <th className="py-3 px-3 font-bold text-right">Expected</th>
                <th className="py-3 px-3 font-bold text-right">Counted</th>
                <th className="py-3 px-4 font-bold text-right">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/50">
              {filteredShifts.map((shift) => (
                <tr key={shift.id} className="hover:bg-app/40 transition">
                  <td className="py-2.5 px-4 font-mono font-bold text-ink text-xs sm:text-sm">
                    {shift.id}
                  </td>
                  <td className="py-2.5 px-3 text-xs sm:text-sm">
                    <div className="font-semibold text-ink">{shift.branchName}</div>
                    <div className="text-xs text-ink-muted">{shift.till}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <ThumbnailImage
                        src={shift.cashierAvatar}
                        alt={shift.cashier}
                        className="h-7 w-7 rounded-full shrink-0"
                        isAvatar
                      />
                      <span className="font-medium text-ink text-xs sm:text-sm">{shift.cashier}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right text-ink-muted text-xs sm:text-sm">
                    {currency} {shift.float}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium text-ink text-xs sm:text-sm">
                    {currency} {shift.cashSales}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-ink text-xs sm:text-sm">
                    {currency} {shift.expected}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-ink text-xs sm:text-sm">
                    {currency} {shift.counted}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                        shift.variance === '0.00'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {shift.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer Summary Note */}
      <div className="flex flex-col sm:flex-row items-center justify-between border-t border-divider px-4 py-2.5 text-xs text-ink-muted bg-app/20 gap-2">
        <div className="flex items-center gap-1.5">
          <ArrowRightLeftIcon className="h-3.5 w-3.5 text-primary" />
          <span>Double-entry ledger &middot; Africa/Accra business day cutoff</span>
        </div>
        <span>Real-time events stream</span>
      </div>
    </div>
  )
}

export default DashboardActivityTables
