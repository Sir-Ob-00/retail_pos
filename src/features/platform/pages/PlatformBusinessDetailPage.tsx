import { useContext, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LivePlatformBusinessDetailView } from '../components/LivePlatformBusinessDetailView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import {
  listSupportSessions,
  revokeSupportSession,
  startSupportSession,
  type SupportSession,
} from '../api/platformSupportApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import type {
  PlatformInvoiceStatus,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

type CompanyTab = 'overview' | 'branches' | 'users' | 'transactions' | 'invoices' | 'audit'

function companyInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function PlatformBusinessDetailPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LivePlatformBusinessDetailView />
  }
  return <LegacyPlatformBusinessDetailPage />
}

function LegacyPlatformBusinessDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { session, user } = useAuth()
  const {
    platformBusinesses,
    platformInvoices,
    platformTerminals,
    platformUsers,
    platformTransactions,
    branches: workspaceBranches,
    auditLogs,
    securityAlerts,
    merchantFeatureFlags,
    plans,
    updatePlatformBusiness,
    updateMerchantFeatureFlags,
    extendPlatformTrial,
    markPlatformInvoicePaid,
    voidPlatformInvoice,
    syncPlatformTerminal,
    togglePlatformTerminalRevoke,
    togglePlatformUserStatus,
    flagPlatformTransaction,
  } = useWorkspaceData()

  const biz = platformBusinesses.find((b) => b.id === id)
  const [activeTab, setActiveTab] = useState<CompanyTab>('overview')
  const [planId, setPlanId] = useState<SubscriptionPlanId>(biz?.planId || 'growth')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(biz?.billingCycle || 'monthly')
  const [status, setStatus] = useState<SubscriptionStatus>(biz?.status || 'Active')
  const [changeReason, setChangeReason] = useState('')
  const [supportDuration, setSupportDuration] = useState('60')
  const [supportReason, setSupportReason] = useState('')
  const [isStartingSupport, setIsStartingSupport] = useState(false)
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null)
  const [bizSupportSessions, setBizSupportSessions] = useState<SupportSession[]>([])
  const [auditSearch, setAuditSearch] = useState('')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'warning' | 'info' | 'danger'; message: string } | null>(
    null,
  )

  const bizInvoices = useMemo(
    () => (biz ? platformInvoices.filter((inv) => inv.businessId === biz.id) : []),
    [biz, platformInvoices],
  )
  const bizTerminals = useMemo(
    () => (biz ? platformTerminals.filter((t) => t.businessId === biz.id) : []),
    [biz, platformTerminals],
  )
  const bizUsers = useMemo(
    () => (biz ? platformUsers.filter((u) => u.businessId === biz.id) : []),
    [biz, platformUsers],
  )
  const bizTransactions = useMemo(
    () => (biz ? platformTransactions.filter((t) => t.businessId === biz.id) : []),
    [biz, platformTransactions],
  )
  useEffect(() => {
    const token = session?.token
    const businessId = biz?.id
    if (!token || !businessId) return

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listSupportSessions(token, {
          businessId,
          limit: 25,
          signal: controller.signal,
        })
        if (active) setBizSupportSessions(res.sessions)
      } catch {
        // Ignore if business ID is mock-only or offline
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [session?.token, biz?.id])
  const bizSecurityAlerts = useMemo(
    () => (biz ? securityAlerts.filter((a) => a.businessId === biz.id) : []),
    [biz, securityAlerts],
  )

  // Derive branch summary cards for this company
  const bizBranches = useMemo(() => {
    if (!biz) return []
    const map = new Map<
      string,
      {
        name: string
        code: string
        city: string
        manager: string
        status: 'Active' | 'Archived'
        isHeadquarters: boolean
        tillsOnline: number
        tillsTotal: number
        queuedSync: number
        salesTotal: number
        txCount: number
      }
    >()

    if (biz.id === 'biz_apex_01') {
      for (const br of workspaceBranches) {
        map.set(br.name, {
          name: br.name,
          code: br.code,
          city: br.city,
          manager: br.manager,
          status: br.status,
          isHeadquarters: br.isHeadquarters,
          tillsOnline: 0,
          tillsTotal: 0,
          queuedSync: 0,
          salesTotal: 0,
          txCount: 0,
        })
      }
    }

    for (const term of bizTerminals) {
      const existing = map.get(term.branchName) || {
        name: term.branchName,
        code: term.code.split('-')[0] || 'BR',
        city: biz.country,
        manager: biz.ownerName,
        status: term.status === 'Revoked' && biz.status === 'Suspended' ? ('Archived' as const) : ('Active' as const),
        isHeadquarters: map.size === 0,
        tillsOnline: 0,
        tillsTotal: 0,
        queuedSync: 0,
        salesTotal: 0,
        txCount: 0,
      }
      existing.tillsTotal += 1
      if (term.status === 'Online') existing.tillsOnline += 1
      existing.queuedSync += term.pendingOfflineTx
      map.set(term.branchName, existing)
    }

    for (const tx of bizTransactions) {
      const existing = map.get(tx.branchName) || {
        name: tx.branchName,
        code: tx.terminalCode.split('-')[0] || 'BR',
        city: biz.country,
        manager: biz.ownerName,
        status: 'Active' as const,
        isHeadquarters: map.size === 0,
        tillsOnline: 1,
        tillsTotal: 1,
        queuedSync: 0,
        salesTotal: 0,
        txCount: 0,
      }
      if (tx.status === 'Completed' || tx.status === 'Flagged') {
        existing.salesTotal += tx.amount
      }
      existing.txCount += 1
      map.set(tx.branchName, existing)
    }

    return Array.from(map.values())
  }, [biz, workspaceBranches, bizTerminals, bizTransactions])

  // Combine live Audit Logs + company onboarding/billing/security milestones
  const bizAuditLogs = useMemo(() => {
    if (!biz) return []
    const needleName = biz.name.toLowerCase()
    const needleId = biz.id.toLowerCase()
    const invoiceIds = new Set(bizInvoices.map((i) => i.id.toLowerCase()))
    const terminalCodes = new Set(bizTerminals.map((t) => t.code.toLowerCase()))
    const userIds = new Set(bizUsers.map((u) => u.id.toLowerCase()))
    const txRefs = new Set(bizTransactions.map((t) => t.reference.toLowerCase()))

    const matchedLive = auditLogs.filter((entry) => {
      if (biz.id === 'biz_apex_01' && entry.category !== 'Platform') return true
      const ref = (entry.entityRef || '').toLowerCase()
      const text = `${entry.summary} ${entry.details || ''} ${entry.branchName}`.toLowerCase()
      return (
        ref === needleId ||
        invoiceIds.has(ref) ||
        terminalCodes.has(ref) ||
        userIds.has(ref) ||
        txRefs.has(ref) ||
        text.includes(needleName)
      )
    })

    const baseline = [
      {
        id: `BASE-ONB-${biz.id}`,
        timestamp: `${biz.createdAt}T09:00:00Z`,
        category: 'Platform',
        action: 'Company Onboarded',
        summary: `Provisioned ${biz.name} (${biz.planId} plan) with owner ${biz.ownerName}`,
        actor: 'Super Admin',
        role: 'Super Admin',
        branchName: 'Platform Console',
        entityRef: biz.id,
        details: `Workspace slug: ${biz.slug} · Country: ${biz.country}`,
      },
      ...bizSecurityAlerts.map((a) => ({
        id: `BASE-${a.id}`,
        timestamp: a.detectedAt,
        category: 'Security',
        action: a.category,
        summary: a.summary,
        actor: a.actorName,
        role: a.severity,
        branchName: biz.name,
        entityRef: a.id,
        details: a.resolutionNote || `Status: ${a.status}`,
      })),
    ]

    const combined = [...matchedLive, ...baseline]
    const q = auditSearch.trim().toLowerCase()
    if (!q) return combined
    return combined.filter(
      (e) =>
        e.action.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.entityRef.toLowerCase().includes(q),
    )
  }, [biz, auditLogs, bizInvoices, bizTerminals, bizUsers, bizTransactions, bizSecurityAlerts, auditSearch])

  if (!biz) {
    return (
      <div className="space-y-4 pb-8">
        <Alert variant="warning">Company account not found.</Alert>
        <Link
          to="/platform/companies"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Companies</span>
        </Link>
      </div>
    )
  }

  const planObj = plans.find((p) => p.id === biz.planId) || plans[1]
  const maxTills = biz.maxTills ?? planObj?.maxTills ?? 10
  const maxStaff = biz.maxStaff ?? planObj?.maxStaff ?? 20
  const activeStaff = Math.max(biz.activeStaff ?? 0, bizUsers.filter((u) => u.status === 'Active').length)
  const totalSalesVolume = bizTransactions
    .filter((t) => t.status === 'Completed' || t.status === 'Flagged')
    .reduce((s, t) => s + t.amount, 0)
  const totalPaidBilling = bizInvoices
    .filter((i) => i.status === 'Paid')
    .reduce((s, i) => s + i.amount, 0)
  const mfaEnabledUsers = bizUsers.filter((u) => u.mfaEnabled).length

  const flags = merchantFeatureFlags[biz.id] || {
    offlinePos: true,
    multiWarehouse: biz.planId !== 'starter',
    apiAccess: biz.planId === 'enterprise',
    advancedReports: biz.planId !== 'starter',
  }

  const handleSaveEntitlements = (e: FormEvent) => {
    e.preventDefault()
    if (!changeReason.trim()) {
      setFeedback({ variant: 'warning', message: 'Enter an operator audit reason before saving.' })
      return
    }
    try {
      updatePlatformBusiness(biz.id, { planId, billingCycle, status }, changeReason.trim())
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to change plan.',
      })
      return
    }
    setChangeReason('')
    setFeedback({
      variant: 'success',
      message: `Updated ${biz.name} to ${planId.toUpperCase()} (${billingCycle} · ${status}). Audit log recorded.`,
    })
  }

  const handleQuickExtendTrial = () => {
    extendPlatformTrial(biz.id, 14, 'Super Admin 14-day trial extension')
    setStatus('Trial')
    setFeedback({
      variant: 'success',
      message: `Extended trial for ${biz.name} by 14 days and recorded in Audit Log.`,
    })
  }

  const handleQuickToggleSuspend = () => {
    const nextStatus: SubscriptionStatus = biz.status === 'Suspended' ? 'Active' : 'Suspended'
    updatePlatformBusiness(
      biz.id,
      { status: nextStatus, healthStatus: nextStatus === 'Suspended' ? 'Critical' : 'Healthy' },
      nextStatus === 'Suspended' ? 'Manual Super Admin suspension' : 'Manual Super Admin reactivation',
    )
    setStatus(nextStatus)
    setFeedback({
      variant: nextStatus === 'Suspended' ? 'warning' : 'success',
      message: `${biz.name} is now ${nextStatus}.`,
    })
  }

  const handleGrantSupport = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedReason = supportReason.trim()
    if (trimmedReason.length < 10 || trimmedReason.length > 500) {
      setFeedback({
        variant: 'warning',
        message: 'Enter a support reason between 10 and 500 characters (shown to business owners).',
      })
      return
    }
    const token = session?.token
    if (!token) {
      setFeedback({ variant: 'danger', message: 'Your session expired. Please sign in again.' })
      return
    }

    const mins = Number(supportDuration) || 60
    setIsStartingSupport(true)
    try {
      const created = await startSupportSession(token, biz.id, {
        reason: trimmedReason,
        durationMinutes: mins,
      })
      setBizSupportSessions((prev) => [created, ...prev])
      setSupportReason('')
      setFeedback({
        variant: 'success',
        message: `Support session ${created.id} started for ${mins} minutes. Owners have been notified.`,
      })
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Could not start support session.'),
      })
    } finally {
      setIsStartingSupport(false)
    }
  }

  const handleRevokeSupport = async (supportSessionId: string) => {
    const token = session?.token
    if (!token) {
      setFeedback({ variant: 'danger', message: 'Your session expired. Please sign in again.' })
      return
    }
    setRevokingSessionId(supportSessionId)
    try {
      const ended = await revokeSupportSession(token, supportSessionId)
      setBizSupportSessions((prev) => prev.map((s) => (s.id === ended.id ? ended : s)))
      setFeedback({ variant: 'info', message: `Ended support session ${ended.id}.` })
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: extractErrorMessage(err, 'Could not end support session.'),
      })
    } finally {
      setRevokingSessionId(null)
    }
  }

  const handleExportAudit = () => {
    downloadCsvFile(`${biz.slug}_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Timestamp', 'Category', 'Action', 'Summary', 'Actor', 'Reference', 'Details'],
      ...bizAuditLogs.map((e) => [
        e.timestamp,
        e.category,
        e.action,
        e.summary,
        e.actor,
        e.entityRef,
        e.details || '',
      ]),
    ])
    setFeedback({ variant: 'info', message: `Exported ${bizAuditLogs.length} audit logs for ${biz.name}.` })
  }

  const invoicePill = (st: PlatformInvoiceStatus) => {
    if (st === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const statusPill = (st: SubscriptionStatus) => {
    if (st === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Trial') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due' || st === 'Grace Period') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const healthPill = (health: 'Healthy' | 'Degraded' | 'Critical') => {
    if (health === 'Healthy') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (health === 'Degraded') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const tabs: { id: CompanyTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'branches', label: 'Branches & Terminals', count: bizBranches.length },
    { id: 'users', label: 'Users', count: bizUsers.length },
    { id: 'transactions', label: 'Transactions', count: bizTransactions.length },
    { id: 'invoices', label: 'Invoices', count: bizInvoices.length },
    { id: 'audit', label: 'Audit Logs', count: bizAuditLogs.length },
  ]

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Full-Width Company Header */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            to="/platform/companies"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Companies"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-app border border-divider font-heading text-sm font-bold text-ink">
            {companyInitials(biz.name)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-2xl font-bold text-ink truncate">
                {biz.name}
              </h1>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(biz.status)}`}>
                {biz.status}
              </span>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${healthPill(biz.healthStatus)}`}>
                {biz.healthStatus}
              </span>
            </div>
            <p className="text-xs text-ink-muted truncate mt-0.5">
              pos.app/{biz.slug} · Owner: {biz.ownerName} ({biz.ownerEmail}) · {biz.country} · Joined {biz.createdAt}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleQuickExtendTrial}
            className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            Extend Trial (+14d)
          </button>
          <button
            type="button"
            onClick={handleQuickToggleSuspend}
            className={`inline-flex items-center h-9 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
              biz.status === 'Suspended'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            {biz.status === 'Suspended' ? 'Activate Company' : 'Suspend Company'}
          </button>
          <Link
            to={`/platform/invoices/new?businessId=${biz.id}`}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Issue Invoice</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Monthly Revenue</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            {biz.currency} {formatMoney(biz.mrr)}
          </p>
          <p className="mt-1 text-xs text-ink-muted capitalize">
            {biz.planId} · {biz.billingCycle || 'monthly'} · Paid {biz.currency} {formatMoney(totalPaidBilling)}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Sales</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums truncate">
            {biz.currency} {formatMoney(totalSalesVolume)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {bizTransactions.length} recent POS transactions
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Shops</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {biz.activeShops} / {biz.maxShops}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-app overflow-hidden">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, Math.round((biz.activeShops / Math.max(1, biz.maxShops)) * 100))}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {biz.onlineTills}/{biz.activeTills} tills online (limit {maxTills})
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Staff</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {activeStaff} / {maxStaff}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-app overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600"
              style={{ width: `${Math.min(100, Math.round((activeStaff / Math.max(1, maxStaff)) * 100))}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {mfaEnabledUsers} of {bizUsers.length} users with MFA
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-divider flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink hover:border-divider'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-selected text-primary' : 'bg-app text-ink-muted'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Complete Company Profile Information */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-4">
              Company Details
            </h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Company ID</dt>
                <dd className="font-mono font-semibold text-ink mt-0.5">{biz.id}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Workspace URL</dt>
                <dd className="font-mono font-semibold text-primary mt-0.5">pos.app/{biz.slug}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Business Owner</dt>
                <dd className="font-semibold text-ink mt-0.5">{biz.ownerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Owner Email</dt>
                <dd className="font-semibold text-ink mt-0.5 truncate">{biz.ownerEmail}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Country &amp; Currency</dt>
                <dd className="font-semibold text-ink mt-0.5">
                  {biz.country} ({biz.currency})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Onboarded Date</dt>
                <dd className="font-semibold text-ink tabular-nums mt-0.5">{biz.createdAt}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">
                  {biz.status === 'Trial' ? 'Trial Ends' : 'Next Renewal'}
                </dt>
                <dd className="font-semibold text-ink tabular-nums mt-0.5">{biz.renewalDate || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Last Activity &amp; Sync</dt>
                <dd className="font-semibold text-ink mt-0.5">
                  {biz.lastActivityAt} · {biz.pendingSyncEvents} queued
                </dd>
              </div>
            </dl>
          </section>

          {/* Plan Control & Support Access */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveEntitlements}
              className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4"
            >
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                Plan &amp; Status
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="plat-plan" className="text-xs font-semibold text-ink">
                    Assigned Plan
                  </label>
                  <select
                    id="plat-plan"
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value as SubscriptionPlanId)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({biz.currency} {formatMoney(p.monthlyPrice)}/mo)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="plat-cycle" className="text-xs font-semibold text-ink">
                    Billing Cycle
                  </label>
                  <select
                    id="plat-cycle"
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual (15% off)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plat-status" className="text-xs font-semibold text-ink">
                  Account Status
                </label>
                <select
                  id="plat-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  {(['Trial', 'Active', 'Past Due', 'Grace Period', 'Suspended', 'Cancelled'] as const).map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plat-reason" className="text-xs font-semibold text-ink">
                  Audit Reason *
                </label>
                <input
                  id="plat-reason"
                  type="text"
                  required
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="e.g. Approved plan upgrade per owner request"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Save Plan &amp; Status</span>
              </button>
            </form>

            <form
              onSubmit={handleGrantSupport}
              className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4.5 w-4.5 text-amber-600" />
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                  Support Access
                </h2>
              </div>
              <p className="text-xs text-ink-muted">
                Grant timed, audited access to diagnose sync or billing issues for this company.
              </p>

              <div className="space-y-1.5">
                <label htmlFor="sup-duration" className="text-xs font-semibold text-ink">
                  Duration
                </label>
                <select
                  id="sup-duration"
                  value={supportDuration}
                  onChange={(e) => setSupportDuration(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="15">15 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="60">60 minutes (default)</option>
                  <option value="120">2 hours</option>
                  <option value="240">4 hours (max)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sup-reason" className="text-xs font-semibold text-ink">
                  Reason (10–500 chars, shown to owners) *
                </label>
                <input
                  id="sup-reason"
                  type="text"
                  required
                  minLength={10}
                  maxLength={500}
                  value={supportReason}
                  onChange={(e) => setSupportReason(e.target.value)}
                  placeholder="e.g. Owner reported a wrong stock count at Osu"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isStartingSupport}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer disabled:opacity-50"
              >
                <ShieldCheckIcon className="h-4 w-4" />
                <span>{isStartingSupport ? 'Starting Session...' : 'Start Support Session'}</span>
              </button>
            </form>
          </div>

          {/* Module Feature Toggles */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-3">
            <div>
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                Feature Toggles
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Enable or restrict POS features specifically for {biz.name}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {(
                [
                  { key: 'offlinePos', label: 'Offline POS', desc: 'Queue sales when offline' },
                  { key: 'multiWarehouse', label: 'Multi-Branch Stock', desc: 'Inter-branch stock transfers' },
                  { key: 'advancedReports', label: 'Advanced Reports', desc: 'Profit, tax & CSV exports' },
                  { key: 'apiAccess', label: 'API & Webhooks', desc: 'External ERP / store sync' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-2.5 rounded-lg border border-divider/80 bg-app/40 p-3.5 cursor-pointer hover:bg-app/70 transition"
                >
                  <div>
                    <p className="text-xs font-semibold text-ink">{item.label}</p>
                    <p className="text-[11px] text-ink-muted mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={flags[item.key]}
                    onChange={(e) => {
                      updateMerchantFeatureFlags(biz.id, { [item.key]: e.target.checked })
                      setFeedback({
                        variant: 'info',
                        message: `${item.label} ${e.target.checked ? 'enabled' : 'disabled'} for ${biz.name}.`,
                      })
                    }}
                    className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: BRANCHES & TERMINALS */}
      {activeTab === 'branches' && (
        <div className="space-y-5">
          <section className="space-y-3">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Branches ({bizBranches.length})
            </h2>
            {bizBranches.length === 0 ? (
              <div className="rounded-xl border border-divider bg-surface p-6 text-xs text-ink-muted">
                No branches registered yet for this company.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {bizBranches.map((br) => (
                  <div
                    key={br.name}
                    className="rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-heading text-sm font-bold text-black">{br.name}</h3>
                          {br.isHeadquarters && (
                            <span className="rounded-full bg-selected/60 border border-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                              HQ
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5">
                          Code: <span className="font-mono">{br.code}</span> · {br.city} · Mgr: {br.manager}
                        </p>
                      </div>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          br.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {br.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-app/70 p-2.5 text-center text-xs">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Tills</p>
                        <p className="font-bold text-ink tabular-nums mt-0.5">
                          {br.tillsOnline}/{br.tillsTotal}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Sales</p>
                        <p className="font-bold text-primary tabular-nums mt-0.5">
                          {biz.currency} {formatMoney(br.salesTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-ink-muted">Queued</p>
                        <p
                          className={`font-bold tabular-nums mt-0.5 ${
                            br.queuedSync > 0 ? 'text-amber-800' : 'text-ink'
                          }`}
                        >
                          {br.queuedSync}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                POS Terminals ({bizTerminals.length})
              </h2>
            </div>
            {bizTerminals.length === 0 ? (
              <p className="p-5 text-xs text-ink-muted">No POS terminals enrolled for this company yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="py-2.5 px-4">Terminal</th>
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3">Cashier</th>
                      <th className="py-2.5 px-3">Version</th>
                      <th className="py-2.5 px-3">Last Sync</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {bizTerminals.map((t) => (
                      <tr key={t.id} className="hover:bg-app/40 transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-semibold text-ink">{t.code}</div>
                          <div className="text-[11px] text-ink-muted">{t.name}</div>
                        </td>
                        <td className="py-2.5 px-3 text-ink">{t.branchName}</td>
                        <td className="py-2.5 px-3 text-ink">{t.activeCashier}</td>
                        <td className="py-2.5 px-3 font-mono text-xs text-ink-muted">{t.appVersion}</td>
                        <td className="py-2.5 px-3 text-xs text-ink-muted">
                          {t.lastSyncAt}
                          {t.pendingOfflineTx > 0 && (
                            <span className="ml-1.5 text-amber-800 font-semibold">
                              ({t.pendingOfflineTx} queued)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              t.status === 'Online'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                                : t.status === 'Offline'
                                  ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2.5">
                          {(t.status === 'Offline' || t.pendingOfflineTx > 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                syncPlatformTerminal(t.id)
                                setFeedback({ variant: 'success', message: `Force-synced terminal ${t.code}.` })
                              }}
                              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Sync
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              togglePlatformTerminalRevoke(t.id)
                              setFeedback({
                                variant: 'info',
                                message: `${t.status === 'Revoked' ? 'Reactivated' : 'Revoked'} terminal ${t.code}.`,
                              })
                            }}
                            className={`text-xs font-semibold hover:underline cursor-pointer ${
                              t.status === 'Revoked' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {t.status === 'Revoked' ? 'Activate' : 'Revoke'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: USERS */}
      {activeTab === 'users' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Company Users ({bizUsers.length})
            </h2>
          </div>
          {bizUsers.length === 0 ? (
            <p className="p-5 text-xs text-ink-muted">No users registered for this company.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Branch Scope</th>
                    <th className="py-2.5 px-3 text-center">MFA</th>
                    <th className="py-2.5 px-3">Last Login</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {bizUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink">{u.name}</div>
                        <div className="text-xs text-ink-muted">{u.email}</div>
                      </td>
                      <td className="py-3 px-3 text-ink font-medium">{u.role}</td>
                      <td className="py-3 px-3 text-ink-muted">{u.branchScope}</td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            u.mfaEnabled
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : 'bg-app text-ink-muted border border-divider'
                          }`}
                        >
                          {u.mfaEnabled ? 'On' : 'Off'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted">{u.lastLoginAt}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            togglePlatformUserStatus(u.id)
                            setFeedback({
                              variant: 'info',
                              message: `${u.status === 'Suspended' ? 'Reactivated' : 'Suspended'} ${u.name}.`,
                            })
                          }}
                          className={`text-xs font-semibold hover:underline cursor-pointer ${
                            u.status === 'Suspended' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {u.status === 'Suspended' ? 'Activate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Company Transactions ({bizTransactions.length})
            </h2>
          </div>
          {bizTransactions.length === 0 ? (
            <p className="p-5 text-xs text-ink-muted">No POS transactions recorded for this company yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">Reference &amp; Time</th>
                    <th className="py-2.5 px-3">Branch &amp; Terminal</th>
                    <th className="py-2.5 px-3">Cashier</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {bizTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-ink">{tx.reference}</div>
                        <div className="text-[11px] text-ink-muted">{tx.timestamp}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-ink">{tx.branchName}</div>
                        <div className="font-mono text-[11px] text-ink-muted">{tx.terminalCode}</div>
                      </td>
                      <td className="py-3 px-3 text-ink">{tx.cashierName}</td>
                      <td className="py-3 px-3 text-ink">{tx.paymentMethod}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            tx.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                              : tx.status === 'Flagged'
                                ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                : tx.status === 'Refunded'
                                  ? 'bg-sky-50 text-sky-800 border border-sky-200/80'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums">
                        {tx.currency} {formatMoney(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {tx.status === 'Flagged' ? (
                          <button
                            type="button"
                            onClick={() => {
                              flagPlatformTransaction(tx.id, false, 'Cleared on company detail page')
                              setFeedback({ variant: 'success', message: `Cleared flag on ${tx.reference}.` })
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Clear Flag
                          </button>
                        ) : tx.status === 'Completed' ? (
                          <button
                            type="button"
                            onClick={() => {
                              flagPlatformTransaction(tx.id, true, 'Flagged on company detail page')
                              setFeedback({ variant: 'warning', message: `Flagged ${tx.reference} for review.` })
                            }}
                            className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                          >
                            Flag
                          </button>
                        ) : (
                          <span className="text-[11px] text-ink-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: INVOICES */}
      {activeTab === 'invoices' && (
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Company Invoices ({bizInvoices.length})
            </h2>
            <Link
              to={`/platform/invoices/new?businessId=${biz.id}`}
              className="text-xs font-semibold text-primary hover:underline"
            >
              + Issue Invoice
            </Link>
          </div>
          {bizInvoices.length === 0 ? (
            <p className="p-5 text-xs text-ink-muted">No invoices recorded for this company yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">Invoice</th>
                    <th className="py-2.5 px-3">Plan / Cycle</th>
                    <th className="py-2.5 px-3">Issued / Due</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {bizInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-semibold text-ink">{inv.id}</div>
                        {inv.notes && <div className="text-[11px] text-ink-muted">{inv.notes}</div>}
                      </td>
                      <td className="py-2.5 px-3 capitalize text-ink">
                        {inv.planId} · {inv.billingCycle}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {inv.issuedAt} &rarr; {inv.dueAt}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoicePill(inv.status)}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {inv.currency} {formatMoney(inv.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                        {(inv.status === 'Pending' || inv.status === 'Past Due') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                markPlatformInvoicePaid(inv.id)
                                setStatus('Active')
                                setFeedback({
                                  variant: 'success',
                                  message: `Marked ${inv.id} Paid and activated ${biz.name}.`,
                                })
                              }}
                              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                voidPlatformInvoice(inv.id, 'Voided by Super Admin')
                                setFeedback({ variant: 'info', message: `Voided invoice ${inv.id}.` })
                              }}
                              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              Void
                            </button>
                          </>
                        )}
                        {inv.status === 'Paid' && (
                          <span className="text-[11px] text-ink-muted">Paid {inv.paidAt || ''}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 6: AUDIT LOGS & SUPPORT SESSIONS */}
      {activeTab === 'audit' && (
        <div className="space-y-5">
          {bizSupportSessions.length > 0 && (
            <section className="rounded-xl border border-divider bg-surface overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                  Support Sessions ({bizSupportSessions.length})
                </h2>
              </div>
              <div className="divide-y divide-divider/60">
                {bizSupportSessions.map((sess) => {
                  const isMine = Boolean(user?.id && sess.operator.id === user.id)
                  return (
                    <div key={sess.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-ink">
                          <span className="font-mono">{sess.id}</span> · {sess.operator.fullName} ·{' '}
                          {sess.requestCount} requests
                        </p>
                        <p className="text-ink-muted mt-0.5">{sess.reason}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            sess.status === 'active'
                              ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                              : 'bg-app text-ink-muted border border-divider'
                          }`}
                        >
                          {sess.status}
                        </span>
                        {sess.status === 'active' && isMine && (
                          <button
                            type="button"
                            disabled={revokingSessionId === sess.id}
                            onClick={() => void handleRevokeSupport(sess.id)}
                            className="inline-flex items-center h-7.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                          >
                            {revokingSessionId === sess.id ? 'Ending...' : 'End Session'}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                Audit Logs ({bizAuditLogs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                  <input
                    type="text"
                    placeholder="Search audit events..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportAudit}
                  className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {bizAuditLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">No matching audit log events.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="py-2.5 px-4">Time</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3">Action &amp; Summary</th>
                      <th className="py-2.5 px-3">Actor</th>
                      <th className="py-2.5 px-4 text-right">Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {bizAuditLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-app/40 transition-colors">
                        <td className="py-2.5 px-4 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                          {entry.timestamp.includes('T')
                            ? entry.timestamp.replace('T', ' ').slice(0, 16)
                            : entry.timestamp}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink">
                            {entry.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-ink">{entry.action}</div>
                          <div className="text-xs text-ink-muted">{entry.summary}</div>
                          {entry.details && (
                            <div className="text-[11px] text-ink-muted/80 mt-0.5">{entry.details}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-medium text-ink">{entry.actor}</div>
                          <div className="text-[11px] text-ink-muted">{entry.role}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-ink-muted whitespace-nowrap">
                          {entry.entityRef}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

export default PlatformBusinessDetailPage
