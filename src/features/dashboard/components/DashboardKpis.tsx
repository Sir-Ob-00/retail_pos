import {
  ArrowRightLeftIcon,
  CheckCircleIcon,
  PackageIcon,
  ReceiptIcon,
  StoreIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from '../../../shared/ui/icons'
import type { DatePreset } from './DashboardFilterBar'

export interface DashboardKpisProps {
  currency: string
  selectedBranchId: string
  datePreset: DatePreset
}

export function DashboardKpis({
  currency,
  selectedBranchId,
  datePreset,
}: DashboardKpisProps) {
  // Multipliers based on date preset
  const dateMultiplier = {
    today: 1,
    yesterday: 0.88,
    '7days': 4.25,
    mtd: 12.8,
    '30days': 16.5,
    custom: 3.5,
  }[datePreset]

  // Branch multipliers
  const branchMultiplier =
    selectedBranchId === 'all'
      ? 1
      : selectedBranchId === 'br_osu'
        ? 0.65
        : 0.35

  // 1. Revenue & Turnover
  const grossRevenue = 14850 * dateMultiplier * branchMultiplier
  const baseTransactions = Math.round(148 * dateMultiplier * branchMultiplier)
  const returnsDiscounts = grossRevenue * 0.028 // 2.8% refund & promo discount rate
  const netRevenue = grossRevenue - returnsDiscounts

  // 2. Cost of Goods Sold (COGS)
  const cogs = netRevenue * 0.614 // 61.4% procurement cost
  const grossProfit = netRevenue - cogs

  // 3. Operating Expenses (OPEX)
  const utilitiesExpense = 450 * dateMultiplier * branchMultiplier
  const staffWagesExpense = 650 * dateMultiplier * branchMultiplier
  const suppliesExpense = 150 * dateMultiplier * branchMultiplier
  const totalOpex = utilitiesExpense + staffWagesExpense + suppliesExpense

  // 4. Operating Losses & Shrinkage (Damages, Spoilage, Count Variance)
  const damageWriteOffs = 95 * dateMultiplier * branchMultiplier
  const spoilageLoss = 60 * dateMultiplier * branchMultiplier
  const countVariance = 30 * dateMultiplier * branchMultiplier
  const totalLosses = damageWriteOffs + spoilageLoss + countVariance

  // 5. Net Profit
  const netProfit = grossProfit - totalOpex - totalLosses

  const formatMoney = (val: number) =>
    val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <div className="space-y-2.5">
      {/* ROW 1: Gross Sales, Returns, Cost of Goods & Gross Profit */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Card 1: Gross Revenue */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Gross Revenue
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50/90 border border-emerald-200/80 text-emerald-700">
              <ReceiptIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(grossRevenue)}
            </span>
          </div>
        </div>

        {/* Card 2: Returns & Refunds */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Refunds
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50/90 border border-amber-200/80 text-amber-700">
              <ArrowRightLeftIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">-{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(returnsDiscounts)}
            </span>
          </div>
        </div>

        {/* Card 3: Cost of Goods (COGS) */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-blue-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Cost of Goods
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50/90 border border-blue-200/80 text-blue-700">
              <PackageIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(cogs)}
            </span>
          </div>
        </div>

        {/* Card 4: Gross Profit */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-teal-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Gross Profit
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50/90 border border-teal-200/80 text-teal-700">
              <TrendingUpIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(grossProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* ROW 2: Operating Expenses, Losses, Net Profit & Total Sales */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Card 5: Operating Expenses (OPEX) */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-violet-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Expenses
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50/90 border border-violet-200/80 text-violet-700">
              <StoreIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">-{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(totalOpex)}
            </span>
          </div>
        </div>

        {/* Card 6: Shrinkage & Losses */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-rose-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Losses
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50/90 border border-rose-200/80 text-rose-700">
              <TrendingDownIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">-{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(totalLosses)}
            </span>
          </div>
        </div>

        {/* Card 7: Net Profit (Bottom-Line Takeaway) */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] ring-1 ring-primary/20 min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug text-ink">
              Net Profit
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/30 text-primary">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(netProfit)}
            </span>
          </div>
        </div>

        {/* Card 8: Total Sales */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3 sm:p-4 xl:p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between min-h-[96px] sm:min-h-[110px] xl:min-h-[115px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Total Sales
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50/90 border border-indigo-200/80 text-indigo-700">
              <ReceiptIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {baseTransactions.toLocaleString()}
            </span>
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">Sales</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardKpis
