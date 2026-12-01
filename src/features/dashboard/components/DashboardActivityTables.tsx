import { useState } from 'react'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  BoxesIcon,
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
        s.primaryItem.toLowerCase().includes(searchQuery.toLowerCase()) ||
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
        m.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.actor.toLowerCase().includes(searchQuery.toLowerCase()),
    )

  const filteredShifts = allShifts
    .filter((sh) => selectedBranchId === 'all' || sh.branchId === selectedBranchId)
    .filter(
      (sh) =>
        !searchQuery ||
        sh.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sh.cashier.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sh.branchName.toLowerCase().includes(searchQuery.toLowerCase()),
    )

  // Dynamic background & accent palette per active table
  // 'sales' dynamically inherits the user's selected Theme Primary/Selected colors
  const tabTheme: Record<
    TabType,
    {
      card: string
      headerBar: string
      thead: string
      row: string
      mobileCard: string
      activeTab: string
      countBadge: string
      placeholder: string
    }
  > = {
    sales: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      mobileCard: 'even:bg-selected/25 hover:bg-selected/50',
      activeTab: 'bg-primary text-on-primary shadow-xs',
      countBadge: 'bg-white/20 text-on-primary',
      placeholder: 'Search receipts, items, cashiers...',
    },
    inventory: {
      card: 'border-teal-200/80 bg-surface',
      headerBar: 'bg-teal-50/75 border-teal-200/60',
      thead: 'bg-teal-50 text-teal-900 border-teal-200/60',
      row: 'even:bg-teal-50/35 hover:bg-teal-50/75',
      mobileCard: 'even:bg-teal-50/35 hover:bg-teal-50/70',
      activeTab: 'bg-teal-600 text-white shadow-xs',
      countBadge: 'bg-white/20 text-white',
      placeholder: 'Search products, SKUs, refs...',
    },
    shifts: {
      card: 'border-indigo-200/80 bg-surface',
      headerBar: 'bg-indigo-50/75 border-indigo-200/60',
      thead: 'bg-indigo-50 text-indigo-900 border-indigo-200/60',
      row: 'even:bg-indigo-50/35 hover:bg-indigo-50/75',
      mobileCard: 'even:bg-indigo-50/35 hover:bg-indigo-50/70',
      activeTab: 'bg-indigo-600 text-white shadow-xs',
      countBadge: 'bg-white/20 text-white',
      placeholder: 'Search shift ID, cashier, branch...',
    },
  }

  const currentTheme = tabTheme[activeTab]

  return (
    <div
      className={`rounded-xl border shadow-2xs overflow-hidden min-w-0 transition-colors duration-200 ${currentTheme.card}`}
    >
      {/* Dynamic Tinted Header Bar: Tabs + Search */}
      <div
        className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors duration-200 ${currentTheme.headerBar}`}
      >
        {/* Clean Tab Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'sales'
                ? tabTheme.sales.activeTab
                : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
            }`}
          >
            <ReceiptIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Recent Sales</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                activeTab === 'sales' ? tabTheme.sales.countBadge : 'bg-app text-ink-muted'
              }`}
            >
              {filteredSales.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'inventory'
                ? tabTheme.inventory.activeTab
                : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
            }`}
          >
            <BoxesIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Stock Ledger</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                activeTab === 'inventory' ? tabTheme.inventory.countBadge : 'bg-app text-ink-muted'
              }`}
            >
              {filteredMovements.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shifts')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'shifts'
                ? tabTheme.shifts.activeTab
                : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
            }`}
          >
            <RefreshCwIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Cash Reconciliation</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                activeTab === 'shifts' ? tabTheme.shifts.countBadge : 'bg-app text-ink-muted'
              }`}
            >
              {filteredShifts.length}
            </span>
          </button>
        </div>

        {/* Clean Search Input */}
        <div className="relative flex items-center w-full xl:w-64 shrink-0">
          <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            placeholder={currentTheme.placeholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* TAB 1: Recent Sales */}
      {activeTab === 'sales' && (
        <>
          {/* Mobile Card List (< md) */}
          <div className="divide-y divide-divider/50 md:hidden">
            {filteredSales.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No sales match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredSales.map((sale) => (
                <div
                  key={sale.id}
                  className={`p-3.5 space-y-2.5 transition-colors ${currentTheme.mobileCard}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={sale.image}
                        alt={sale.primaryItem}
                        className="h-10 w-10 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate">
                          {sale.primaryItem}
                        </div>
                        <div className="text-xs text-ink-muted mt-0.5 truncate">
                          <span className="font-mono font-medium text-ink/80">{sale.id}</span>
                          <span> &middot; {sale.itemsCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-bold text-ink text-sm tabular-nums whitespace-nowrap">
                        {currency} {sale.amount}
                      </div>
                      <span
                        className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          sale.status === 'Confirmed'
                            ? 'bg-emerald-100/90 text-emerald-800'
                            : 'bg-rose-100/90 text-rose-800'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            sale.status === 'Confirmed' ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}
                        />
                        {sale.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-divider/40 text-xs text-ink-muted">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ThumbnailImage
                        src={sale.cashierAvatar}
                        alt={sale.cashier}
                        className="h-5 w-5 rounded-full shrink-0"
                        isAvatar
                      />
                      <span className="truncate font-medium text-ink">{sale.cashier}</span>
                      <span>&middot;</span>
                      <span className="truncate">{sale.branchName}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-surface border border-divider/70 px-1.5 py-0.5 text-[11px] font-medium text-ink">
                        {sale.tender}
                      </span>
                      <span className="whitespace-nowrap">{sale.time}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tablet & Desktop Table (md+) — Simplified to 6 Clean Columns */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr
                  className={`border-b uppercase tracking-wider text-[11px] font-bold transition-colors ${currentTheme.thead}`}
                >
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Item &amp; Receipt</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Cashier &amp; Branch</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Time</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Payment</th>
                  <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Amount ({currency})</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/40">
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-ink-muted">
                      No sales match &ldquo;{searchQuery}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((sale) => (
                    <tr key={sale.id} className={`transition-colors ${currentTheme.row}`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage
                            src={sale.image}
                            alt={sale.primaryItem}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[200px]">
                              {sale.primaryItem}
                            </div>
                            <div className="text-xs text-ink-muted mt-0.5">
                              <span className="font-mono font-medium">{sale.id}</span>
                              <span> &middot; {sale.itemsCount}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <ThumbnailImage
                            src={sale.cashierAvatar}
                            alt={sale.cashier}
                            className="h-7 w-7 rounded-full shrink-0"
                            isAvatar
                          />
                          <div>
                            <div className="font-medium text-ink text-xs lg:text-sm">{sale.cashier}</div>
                            <div className="text-xs text-ink-muted">
                              {sale.branchName} &middot; {sale.till}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-ink-muted text-xs lg:text-sm whitespace-nowrap">
                        {sale.time}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-surface border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                          {sale.tender}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-ink text-sm tabular-nums whitespace-nowrap">
                        {sale.amount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            sale.status === 'Confirmed'
                              ? 'bg-emerald-100/90 text-emerald-800'
                              : 'bg-rose-100/90 text-rose-800'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              sale.status === 'Confirmed' ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          {sale.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: Stock Ledger */}
      {activeTab === 'inventory' && (
        <>
          {/* Mobile Card List (< md) */}
          <div className="divide-y divide-divider/50 md:hidden">
            {filteredMovements.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No stock movements match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredMovements.map((mov) => (
                <div
                  key={mov.ref}
                  className={`p-3.5 space-y-2.5 transition-colors ${currentTheme.mobileCard}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={mov.image}
                        alt={mov.product}
                        className="h-10 w-10 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate">
                          {mov.product}
                        </div>
                        <div className="text-xs text-ink-muted font-mono mt-0.5 truncate">
                          {mov.sku} &middot; {mov.ref}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-heading text-base font-extrabold tabular-nums ${
                          mov.qtyChange.startsWith('+') ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {mov.qtyChange}
                      </span>
                      <div className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                        Bal: {mov.balanceAfter}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-divider/40 text-xs text-ink-muted">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${mov.typeBadge}`}
                    >
                      {mov.type}
                    </span>
                    <div className="truncate">
                      <span className="font-medium text-ink">{mov.branchName}</span>
                      <span> &middot; {mov.actor}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tablet & Desktop Table (md+) — Simplified to 5 Clean Columns */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr
                  className={`border-b uppercase tracking-wider text-[11px] font-bold transition-colors ${currentTheme.thead}`}
                >
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Product &amp; Ref</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Branch &amp; Actor</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Movement Type</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">Change</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/40">
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-ink-muted">
                      No stock movements match &ldquo;{searchQuery}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((mov) => (
                    <tr key={mov.ref} className={`transition-colors ${currentTheme.row}`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage
                            src={mov.image}
                            alt={mov.product}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[220px]">
                              {mov.product}
                            </div>
                            <div className="text-xs text-ink-muted font-mono mt-0.5">
                              {mov.sku} &middot; {mov.ref}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink text-xs lg:text-sm">{mov.branchName}</div>
                        <div className="text-xs text-ink-muted">
                          {mov.actor} &middot; {mov.time}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${mov.typeBadge}`}
                        >
                          {mov.type}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`font-heading text-sm font-extrabold tabular-nums ${
                            mov.qtyChange.startsWith('+') ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {mov.qtyChange}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-ink text-xs lg:text-sm whitespace-nowrap">
                        {mov.balanceAfter}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 3: Shift Cash Reconciliation */}
      {activeTab === 'shifts' && (
        <>
          {/* Mobile Card List (< md) */}
          <div className="divide-y divide-divider/50 md:hidden">
            {filteredShifts.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No shifts match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredShifts.map((shift) => (
                <div
                  key={shift.id}
                  className={`p-3.5 space-y-2.5 transition-colors ${currentTheme.mobileCard}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={shift.cashierAvatar}
                        alt={shift.cashier}
                        className="h-9 w-9 rounded-full shrink-0"
                        isAvatar
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate">{shift.cashier}</div>
                        <div className="text-xs text-ink-muted truncate mt-0.5">
                          <span className="font-mono font-medium text-ink/80">{shift.id}</span>
                          <span> &middot; {shift.branchName} ({shift.till})</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                        shift.variance === '0.00'
                          ? 'bg-emerald-100/90 text-emerald-800'
                          : 'bg-amber-100/90 text-amber-900'
                      }`}
                    >
                      {shift.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-divider/40 text-xs tabular-nums">
                    <div className="rounded-lg bg-surface border border-divider/60 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Float</div>
                      <div className="font-semibold text-ink mt-0.5">{currency} {shift.float}</div>
                    </div>
                    <div className="rounded-lg bg-surface border border-divider/60 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Cash Sales</div>
                      <div className="font-semibold text-ink mt-0.5">{currency} {shift.cashSales}</div>
                    </div>
                    <div className="rounded-lg bg-surface border border-divider/60 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Expected</div>
                      <div className="font-bold text-ink mt-0.5">{currency} {shift.expected}</div>
                    </div>
                    <div className="rounded-lg bg-surface border border-divider/60 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Counted</div>
                      <div className="font-bold text-indigo-700 mt-0.5">{currency} {shift.counted}</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tablet & Desktop Table (md+) — Simplified to 6 Clean Columns */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr
                  className={`border-b uppercase tracking-wider text-[11px] font-bold transition-colors ${currentTheme.thead}`}
                >
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Cashier &amp; Shift</th>
                  <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Float</th>
                  <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Cash Sales</th>
                  <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Expected</th>
                  <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Counted</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/40">
                {filteredShifts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-ink-muted">
                      No shifts match &ldquo;{searchQuery}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredShifts.map((shift) => (
                    <tr key={shift.id} className={`transition-colors ${currentTheme.row}`}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <ThumbnailImage
                            src={shift.cashierAvatar}
                            alt={shift.cashier}
                            className="h-8 w-8 rounded-full shrink-0"
                            isAvatar
                          />
                          <div>
                            <div className="font-semibold text-ink text-sm">{shift.cashier}</div>
                            <div className="text-xs text-ink-muted">
                              <span className="font-mono font-medium">{shift.id}</span>
                              <span> &middot; {shift.branchName} ({shift.till})</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-ink-muted text-xs lg:text-sm tabular-nums whitespace-nowrap">
                        {currency} {shift.float}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-ink text-xs lg:text-sm tabular-nums whitespace-nowrap">
                        {currency} {shift.cashSales}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink text-xs lg:text-sm tabular-nums whitespace-nowrap">
                        {currency} {shift.expected}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-ink text-xs lg:text-sm tabular-nums whitespace-nowrap">
                        {currency} {shift.counted}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            shift.variance === '0.00'
                              ? 'bg-emerald-100/90 text-emerald-800'
                              : 'bg-amber-100/90 text-amber-900'
                          }`}
                        >
                          {shift.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

export default DashboardActivityTables
