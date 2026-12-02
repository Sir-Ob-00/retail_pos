import { useState } from 'react'
import { Link } from 'react-router'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { useDemoReport } from '../../demo/context/useDemoReport'
import { businessDate, inRange } from '../../demo/lib/reporting'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardActivityTablesProps {
  currency: string
  selectedBranchId: string
  datePreset?: DatePreset
  customStartDate?: string
  customEndDate?: string
}
type TabType = 'sales' | 'inventory' | 'shifts'

export function DashboardActivityTables({ currency, selectedBranchId, datePreset = 'today', customStartDate, customEndDate }: DashboardActivityTablesProps) {
  const report = useDemoReport(selectedBranchId, datePreset, customStartDate, customEndDate)
  const [activeTab, setActiveTab] = useState<TabType>('sales')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const branchMatches = (id: string) => selectedBranchId === 'all' || selectedBranchId === id
  const money = (value: number) => `${currency} ${formatMoney(value)}`
  const data: Record<TabType, { headers: string[]; rows: string[][]; link: string }> = {
    sales: { headers: ['Receipt', 'Shop', 'Cashier', 'Tender', 'Charged', 'Refunded', 'Status'], link: '/sales', rows: report.sales.map((s) => [s.id, s.branchName, s.cashierName, s.tender, money(s.totalAmount), money(s.refundedAmount), s.status]) },
    inventory: { headers: ['Reference', 'Product', 'Shop', 'Type', 'Change', 'Balance'], link: '/inventory', rows: report.state.movements.filter((m) => branchMatches(m.branchId) && inRange(businessDate(new Date(m.time), report.timezone), report.range)).map((m) => [m.ref, m.productName, m.branchName, m.type, String(m.qtyChange), String(m.balanceAfter)]) },
    shifts: { headers: ['Shift', 'Cashier', 'Shop', 'Expected cash', 'Counted cash', 'Status'], link: '/reports', rows: report.state.shifts.filter((s) => branchMatches(s.branchId) && inRange(businessDate(new Date(s.openedAt), report.timezone), report.range)).map((s) => [s.id, s.cashierName, s.branchName, money(expectedCash(s)), s.countedCash === undefined ? 'Not counted' : money(s.countedCash), s.closedAt ? 'Closed' : 'Open']) },
  }
  const current = data[activeTab]
  const rows = current.rows.filter((row) => row.join(' ').toLowerCase().includes(searchQuery.trim().toLowerCase()))
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(rows.length / pageSize)))
  return <section className="rounded-xl border border-divider bg-surface overflow-hidden shadow-2xs">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-divider bg-selected/40 p-3">
      <div className="flex gap-2">{([['sales', 'Sales'], ['inventory', 'Stock movements'], ['shifts', 'Cash shifts']] as const).map(([tab, label]) => <button key={tab} type="button" onClick={() => { setActiveTab(tab); setCurrentPage(1) }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${tab === activeTab ? 'bg-primary text-on-primary' : 'text-ink-muted hover:bg-app'}`}>{label} ({data[tab].rows.length})</button>)}</div>
      <input aria-label="Search dashboard activity" placeholder="Search activity..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1) }} className="h-9 rounded-lg border border-divider bg-surface px-3 text-sm text-ink" />
    </div>
    <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-selected/30 text-primary"><tr>{current.headers.map((h) => <th key={h} className="px-4 py-3 text-xs whitespace-nowrap">{h}</th>)}</tr></thead><tbody className="divide-y divide-divider">{rows.slice((safePage - 1) * pageSize, safePage * pageSize).map((row) => <tr key={row[0]} className="even:bg-app/40">{row.map((value, index) => <td key={index} className="px-4 py-3 text-ink tabular-nums">{index === 0 ? <Link to={current.link} className="font-semibold text-primary hover:underline">{value}</Link> : value}</td>)}</tr>)}</tbody></table></div>
    {rows.length === 0 && <p className="p-6 text-sm text-ink-muted">No activity matches the selected shop, dates and search.</p>}
    <TablePagination currentPage={safePage} totalItems={rows.length} pageSize={pageSize} onPageChange={setCurrentPage} onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1) }} itemLabel="records" />
  </section>
}

export default DashboardActivityTables
