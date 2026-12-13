import { useContext, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LivePlatformSubscriptionsView } from '../components/LivePlatformSubscriptionsView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  PlatformInvoice,
  PlatformInvoiceStatus,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  MailIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptIcon,
  SearchIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

type SubTab = 'subscriptions' | 'invoices' | 'trials'
type CycleFilter = 'All' | 'monthly' | 'annual'
type InvoiceSort = 'newest' | 'due_soon' | 'amount_desc'

export function PlatformSubscriptionsPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LivePlatformSubscriptionsView />
  }
  return <LegacyPlatformSubscriptionsPage />
}

function LegacyPlatformSubscriptionsPage() {
  const {
    platformBusinesses,
    platformInvoices,
    plans,
    markPlatformInvoicePaid,
    voidPlatformInvoice,
    sendInvoiceReminder,
    extendPlatformTrial,
    updatePlatformBusiness,
  } = useWorkspaceData()

  const [activeTab, setActiveTab] = useState<SubTab>('subscriptions')
  const [subStatusFilter, setSubStatusFilter] = useState<'All' | SubscriptionStatus>('All')
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'All' | PlatformInvoiceStatus>('All')
  const [planFilter, setPlanFilter] = useState<'All' | SubscriptionPlanId>('All')
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('All')
  const [invoiceSort, setInvoiceSort] = useState<InvoiceSort>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const selectedInvoice: PlatformInvoice | undefined = useMemo(
    () => (selectedInvoiceId ? platformInvoices.find((i) => i.id === selectedInvoiceId) : undefined),
    [selectedInvoiceId, platformInvoices],
  )
  const selectedInvoiceBiz = useMemo(
    () =>
      selectedInvoice
        ? platformBusinesses.find((b) => b.id === selectedInvoice.businessId)
        : undefined,
    [selectedInvoice, platformBusinesses],
  )

  const hasFilters =
    planFilter !== 'All' ||
    cycleFilter !== 'All' ||
    subStatusFilter !== 'All' ||
    invoiceStatusFilter !== 'All' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setPlanFilter('All')
    setCycleFilter('All')
    setSubStatusFilter('All')
    setInvoiceStatusFilter('All')
    setSearchQuery('')
    setCurrentPage(1)
  }

  // Filtered Company Subscriptions
  const filteredSubscriptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformBusinesses.filter((b) => {
      if (subStatusFilter !== 'All' && b.status !== subStatusFilter) return false
      if (planFilter !== 'All' && b.planId !== planFilter) return false
      if (cycleFilter !== 'All' && (b.billingCycle || 'monthly') !== cycleFilter) return false
      if (!q) return true
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.planId.toLowerCase().includes(q)
      )
    })
  }, [platformBusinesses, subStatusFilter, planFilter, cycleFilter, searchQuery])

  // Filtered Invoices
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = platformInvoices.filter((inv) => {
      if (invoiceStatusFilter !== 'All' && inv.status !== invoiceStatusFilter) return false
      if (planFilter !== 'All' && inv.planId !== planFilter) return false
      if (cycleFilter !== 'All' && inv.billingCycle !== cycleFilter) return false
      if (!q) return true
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.businessName.toLowerCase().includes(q) ||
        (inv.notes || '').toLowerCase().includes(q)
      )
    })

    return [...matches].sort((a, b) => {
      if (invoiceSort === 'due_soon') return a.dueAt.localeCompare(b.dueAt)
      if (invoiceSort === 'amount_desc') return b.amount - a.amount
      return b.issuedAt.localeCompare(a.issuedAt)
    })
  }, [platformInvoices, invoiceStatusFilter, planFilter, cycleFilter, invoiceSort, searchQuery])

  const trialCompanies = useMemo(
    () => platformBusinesses.filter((b) => b.status === 'Trial'),
    [platformBusinesses],
  )

  const activeListLength =
    activeTab === 'subscriptions' ? filteredSubscriptions.length : filteredInvoices.length
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(activeListLength / pageSize)))
  const paginatedSubscriptions = filteredSubscriptions.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )
  const paginatedInvoices = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize)

  // Accurate KPI metrics
  const paidInvoices = platformInvoices.filter((i) => i.status === 'Paid')
  const pastDueInvoices = platformInvoices.filter((i) => i.status === 'Past Due')
  const pendingInvoices = platformInvoices.filter((i) => i.status === 'Pending')
  const collected = paidInvoices.reduce((s, i) => s + i.amount, 0)
  const pastDue = pastDueInvoices.reduce((s, i) => s + i.amount, 0)
  const pending = pendingInvoices.reduce((s, i) => s + i.amount, 0)
  const activePaidCompanies = platformBusinesses.filter((b) => b.status === 'Active')

  const subPill = (status: SubscriptionStatus) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Trial') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (status === 'Past Due' || status === 'Grace Period') {
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    }
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const invoicePill = (st: PlatformInvoiceStatus) => {
    if (st === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const handleExportCsv = () => {
    if (activeTab === 'subscriptions') {
      downloadCsvFile(`platform_subscriptions_${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Company', 'Owner', 'Email', 'Plan', 'Cycle', 'Monthly Fee', 'Status', 'Renewal Date'],
        ...filteredSubscriptions.map((b) => [
          b.name,
          b.ownerName,
          b.ownerEmail,
          b.planId,
          b.billingCycle || 'monthly',
          b.mrr,
          b.status,
          b.renewalDate || '',
        ]),
      ])
      setNotice(`Exported ${filteredSubscriptions.length} company subscriptions to CSV.`)
      return
    }
    downloadCsvFile(`platform_invoices_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Invoice ID', 'Company', 'Plan', 'Cycle', 'Amount', 'Currency', 'Issued', 'Due', 'Paid At', 'Status', 'Method'],
      ...filteredInvoices.map((inv) => [
        inv.id,
        inv.businessName,
        inv.planId,
        inv.billingCycle,
        inv.amount,
        inv.currency,
        inv.issuedAt,
        inv.dueAt,
        inv.paidAt || '',
        inv.status,
        inv.paymentMethod || '',
      ]),
    ])
    setNotice(`Exported ${filteredInvoices.length} billing invoices to CSV.`)
  }

  const handlePrintInvoice = (inv: PlatformInvoice) => {
    const win = window.open('', '_blank', 'width=720,height=780')
    if (!win) {
      setNotice('Allow pop-ups to print the invoice statement.')
      return
    }
    win.document.write(`
      <html>
        <head>
          <title>Invoice ${inv.id}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; color: #111827; padding: 36px; }
            .head { display: flex; justify-content: space-between; border-bottom: 1px solid #e5e7eb; padding-bottom: 18px; margin-bottom: 24px; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #f3f4f6; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { padding: 10px 8px; border-bottom: 1px solid #e5e7eb; text-align: left; font-size: 13px; }
            .right { text-align: right; }
            .total { font-size: 18px; font-weight: 800; margin-top: 20px; text-align: right; }
          </style>
        </head>
        <body>
          <div class="head">
            <div>
              <h2 style="margin:0;">Retail POS Platform</h2>
              <p style="margin:4px 0 0;color:#6b7280;font-size:13px;">SaaS Subscription Invoice</p>
            </div>
            <div style="text-align:right;">
              <h3 style="margin:0;font-family:monospace;">${inv.id}</h3>
              <span class="badge">${inv.status}</span>
            </div>
          </div>
          <p style="font-size:13px;"><strong>Billed To:</strong> ${inv.businessName}</p>
          <p style="font-size:13px;color:#4b5563;">Issued: ${inv.issuedAt} &nbsp;|&nbsp; Due: ${inv.dueAt}${inv.paidAt ? ` &nbsp;|&nbsp; Paid: ${inv.paidAt}` : ''}</p>
          <table>
            <thead>
              <tr><th>Description</th><th>Billing Cycle</th><th>Payment Method</th><th class="right">Amount</th></tr>
            </thead>
            <tbody>
              <tr>
                <td style="text-transform:capitalize;">${inv.planId} Plan Subscription${inv.notes ? `<br/><small style="color:#6b7280;">${inv.notes}</small>` : ''}</td>
                <td style="text-transform:capitalize;">${inv.billingCycle}</td>
                <td>${inv.paymentMethod || '—'}</td>
                <td class="right"><strong>${inv.currency} ${formatMoney(inv.amount)}</strong></td>
              </tr>
            </tbody>
          </table>
          <div class="total">Total: ${inv.currency} ${formatMoney(inv.amount)}</div>
          <script>window.print()</script>
        </body>
      </html>
    `)
    win.document.close()
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Subscriptions &amp; Billing
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage company plans, billing invoices, payment reminders, and free trial conversions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/platform/invoices/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Issue Invoice</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Uniform Accurate KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Revenue</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums truncate">
            GHS {formatMoney(collected)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {paidInvoices.length} paid invoice{paidInvoices.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Unpaid Balance</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums truncate ${
              pastDue > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            GHS {formatMoney(pastDue)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {pastDueInvoices.length} past due invoice{pastDueInvoices.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Pending</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums truncate">
            GHS {formatMoney(pending)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {pendingInvoices.length} pending invoice{pendingInvoices.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Free Trials</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-sky-800 tabular-nums">
            {trialCompanies.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {activePaidCompanies.length} active paid companies
          </p>
        </div>
      </div>

      {/* 3 Navigation Tabs */}
      <div className="border-b border-divider flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'subscriptions', label: 'Subscriptions', count: platformBusinesses.length },
            { id: 'invoices', label: 'Invoices', count: platformInvoices.length },
            { id: 'trials', label: 'Free Trials', count: trialCompanies.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id)
                setCurrentPage(1)
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink hover:border-divider'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                  active ? 'bg-selected text-primary' : 'bg-app text-ink-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: SUBSCRIPTIONS */}
      {activeTab === 'subscriptions' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter subscriptions by plan"
                value={planFilter}
                onChange={(e) => {
                  setPlanFilter(e.target.value as 'All' | SubscriptionPlanId)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Plans</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter subscriptions by cycle"
                value={cycleFilter}
                onChange={(e) => {
                  setCycleFilter(e.target.value as CycleFilter)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Cycles</option>
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </select>

              <select
                aria-label="Filter subscriptions by status"
                value={subStatusFilter}
                onChange={(e) => {
                  setSubStatusFilter(e.target.value as 'All' | SubscriptionStatus)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                {(['All', 'Active', 'Trial', 'Past Due', 'Grace Period', 'Suspended', 'Cancelled'] as const).map(
                  (st) => (
                    <option key={st} value={st}>
                      {st === 'All' ? 'All Statuses' : st}
                    </option>
                  ),
                )}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative w-full xl:w-60">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search company or owner..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Company</th>
                  <th className="py-2.5 px-3">Plan &amp; Cycle</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Renewal Date</th>
                  <th className="py-2.5 px-3 text-right">Monthly Fee</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                      No company subscriptions match your filter.
                    </td>
                  </tr>
                ) : (
                  paginatedSubscriptions.map((biz) => (
                    <tr key={biz.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          to={`/platform/businesses/${biz.id}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {biz.name}
                        </Link>
                        <div className="text-xs text-ink-muted">
                          {biz.ownerName} · {biz.ownerEmail}
                        </div>
                      </td>
                      <td className="py-3 px-3 capitalize whitespace-nowrap">
                        <div className="font-semibold text-ink">{biz.planId}</div>
                        <div className="text-[11px] text-ink-muted">
                          {biz.billingCycle || 'monthly'} billing
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${subPill(biz.status)}`}>
                          {biz.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {biz.renewalDate || '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {biz.currency} {formatMoney(biz.mrr)}/mo
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/platform/businesses/${biz.id}`}
                            title="Manage subscription"
                            aria-label={`Manage ${biz.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </Link>
                          <Link
                            to={`/platform/invoices/new?businessId=${biz.id}`}
                            title="Issue invoice"
                            aria-label={`Issue invoice for ${biz.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition"
                          >
                            <ReceiptIcon className="h-4 w-4" />
                          </Link>
                          {biz.status !== 'Active' && (
                            <button
                              type="button"
                              onClick={() => {
                                updatePlatformBusiness(
                                  biz.id,
                                  { status: 'Active', healthStatus: 'Healthy' },
                                  'Activated subscription from Subscriptions page',
                                )
                                setNotice(`Activated subscription for ${biz.name}.`)
                              }}
                              title="Activate subscription"
                              aria-label={`Activate ${biz.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                            >
                              <CheckCircleIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filteredSubscriptions.length > pageSize && (
            <TablePagination
              currentPage={safePage}
              totalItems={filteredSubscriptions.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(s) => {
                setPageSize(s)
                setCurrentPage(1)
              }}
              itemLabel="subscriptions"
            />
          )}
        </section>
      )}

      {/* TAB 2: INVOICES LEDGER */}
      {activeTab === 'invoices' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter invoices by status"
                value={invoiceStatusFilter}
                onChange={(e) => {
                  setInvoiceStatusFilter(e.target.value as 'All' | PlatformInvoiceStatus)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Past Due">Past Due</option>
                <option value="Void">Void</option>
              </select>

              <select
                aria-label="Filter invoices by plan"
                value={planFilter}
                onChange={(e) => {
                  setPlanFilter(e.target.value as 'All' | SubscriptionPlanId)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Plans</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter invoices by cycle"
                value={cycleFilter}
                onChange={(e) => {
                  setCycleFilter(e.target.value as CycleFilter)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Cycles</option>
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </select>

              <select
                aria-label="Sort invoices"
                value={invoiceSort}
                onChange={(e) => setInvoiceSort(e.target.value as InvoiceSort)}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="newest">Sort: Newest</option>
                <option value="due_soon">Sort: Due Date</option>
                <option value="amount_desc">Sort: Highest Amount</option>
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative w-full xl:w-60">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search invoice or company..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3">Plan &amp; Cycle</th>
                  <th className="py-2.5 px-3">Due Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                      No invoices match your filter.
                    </td>
                  </tr>
                ) : (
                  paginatedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceId(inv.id)}
                          className="font-mono font-semibold text-ink hover:text-primary hover:underline cursor-pointer text-left"
                        >
                          {inv.id}
                        </button>
                        {inv.notes && (
                          <div className="text-[11px] text-ink-muted truncate max-w-[210px]">
                            {inv.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          to={`/platform/businesses/${inv.businessId}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {inv.businessName}
                        </Link>
                      </td>
                      <td className="py-3 px-3 capitalize whitespace-nowrap text-ink">
                        {inv.planId}{' '}
                        <span className="text-[11px] text-ink-muted">({inv.billingCycle})</span>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {inv.dueAt}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoicePill(inv.status)}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {inv.currency} {formatMoney(inv.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceId(inv.id)}
                            title="Preview invoice"
                            aria-label={`Preview invoice ${inv.id}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition cursor-pointer"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>
                          {(inv.status === 'Pending' || inv.status === 'Past Due') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  sendInvoiceReminder(inv.id)
                                  setNotice(`Sent payment reminder for ${inv.id} to ${inv.businessName}.`)
                                }}
                                title="Send payment reminder"
                                aria-label={`Send reminder for ${inv.id}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
                              >
                                <MailIcon className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  markPlatformInvoicePaid(inv.id)
                                  setNotice(`Marked ${inv.id} Paid and activated ${inv.businessName}.`)
                                }}
                                title="Mark paid"
                                aria-label={`Mark ${inv.id} paid`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                              >
                                <CheckCircleIcon className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  voidPlatformInvoice(inv.id, 'Voided from Billing Ledger')
                                  setNotice(`Voided invoice ${inv.id}.`)
                                }}
                                title="Void invoice"
                                aria-label={`Void ${inv.id}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                              >
                                <XIcon className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filteredInvoices.length > pageSize && (
            <TablePagination
              currentPage={safePage}
              totalItems={filteredInvoices.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(s) => {
                setPageSize(s)
                setCurrentPage(1)
              }}
              itemLabel="invoices"
            />
          )}
        </section>
      )}

      {/* TAB 3: FREE TRIALS */}
      {activeTab === 'trials' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Active Free Trials ({trialCompanies.length})
            </h2>
          </div>
          {trialCompanies.length === 0 ? (
            <p className="p-6 text-center text-xs text-ink-muted">
              No companies are currently on a free trial.
            </p>
          ) : (
            <div className="divide-y divide-divider/60">
              {trialCompanies.map((biz) => (
                <div
                  key={biz.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="text-sm font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {biz.name}
                    </Link>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {biz.ownerName} ({biz.ownerEmail}) ·{' '}
                      <span className="capitalize">{biz.planId}</span> plan · Ends{' '}
                      <strong className="text-ink tabular-nums">
                        {biz.trialEndsAt || biz.renewalDate || '—'}
                      </strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        extendPlatformTrial(biz.id, 14, 'Trial extended from Subscriptions page')
                        setNotice(`Extended trial for ${biz.name} by 14 days.`)
                      }}
                      className="inline-flex items-center h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                    >
                      Extend +14d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updatePlatformBusiness(
                          biz.id,
                          { status: 'Active', healthStatus: 'Healthy' },
                          'Converted trial to active paid plan',
                        )
                        setNotice(`Converted ${biz.name} from Trial to Active paid plan.`)
                      }}
                      className="inline-flex items-center h-8.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                    >
                      Convert to Active
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Slide-Over Invoice Statement Preview Drawer */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice ${selectedInvoice.id}`}
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setSelectedInvoiceId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-surface h-full shadow-2xl border-l border-divider flex flex-col justify-between overflow-y-auto">
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-divider">
                <div>
                  <p className="font-mono text-base font-bold text-ink">{selectedInvoice.id}</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Issued {selectedInvoice.issuedAt} · Due {selectedInvoice.dueAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceId(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider text-ink-muted hover:text-ink hover:bg-app cursor-pointer"
                  aria-label="Close invoice preview"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${invoicePill(selectedInvoice.status)}`}>
                  {selectedInvoice.status}
                </span>
                <button
                  type="button"
                  onClick={() => handlePrintInvoice(selectedInvoice)}
                  className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  <PrinterIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>Print Statement</span>
                </button>
              </div>

              {/* Amount Card */}
              <div className="rounded-xl border border-divider bg-app/50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Plan</span>
                  <span className="capitalize font-semibold text-ink">
                    {selectedInvoice.planId} ({selectedInvoice.billingCycle})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Payment Method</span>
                  <span className="font-semibold text-ink">
                    {selectedInvoice.paymentMethod || '—'}
                  </span>
                </div>
                {selectedInvoice.paidAt && (
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Paid Date</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {selectedInvoice.paidAt}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-divider text-sm">
                  <span className="font-bold text-black">Invoice Total</span>
                  <span className="font-heading font-extrabold text-primary tabular-nums">
                    {selectedInvoice.currency} {formatMoney(selectedInvoice.amount)}
                  </span>
                </div>
              </div>

              {/* Billed To Details */}
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Company</dt>
                  <dd className="font-semibold text-primary">
                    <Link
                      to={`/platform/businesses/${selectedInvoice.businessId}`}
                      onClick={() => setSelectedInvoiceId(null)}
                      className="hover:underline"
                    >
                      {selectedInvoice.businessName}
                    </Link>
                  </dd>
                </div>
                {selectedInvoiceBiz && (
                  <>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Owner</dt>
                      <dd className="font-semibold text-ink">{selectedInvoiceBiz.ownerName}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Billing Email</dt>
                      <dd className="font-semibold text-ink">{selectedInvoiceBiz.ownerEmail}</dd>
                    </div>
                  </>
                )}
                {selectedInvoice.notes && (
                  <div className="pt-2 border-t border-divider/60">
                    <dt className="text-ink-muted mb-1">Notes</dt>
                    <dd className="text-ink">{selectedInvoice.notes}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-5 border-t border-divider bg-app/30 flex flex-wrap items-center justify-end gap-2">
              {(selectedInvoice.status === 'Pending' || selectedInvoice.status === 'Past Due') && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      sendInvoiceReminder(selectedInvoice.id)
                      setNotice(`Sent payment reminder for ${selectedInvoice.id}.`)
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    <MailIcon className="h-3.5 w-3.5 text-ink-muted" />
                    <span>Remind</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markPlatformInvoicePaid(selectedInvoice.id)
                      setNotice(
                        `Marked ${selectedInvoice.id} Paid and activated ${selectedInvoice.businessName}.`,
                      )
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Mark Paid</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedInvoiceId(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

export default PlatformSubscriptionsPage
