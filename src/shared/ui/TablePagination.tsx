import { ChevronRightIcon } from './icons'

export interface TablePaginationProps {
  currentPage: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

export function TablePagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20],
  itemLabel = 'results',
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endItem = Math.min(totalItems, safePage * pageSize)

  // Compute visible page numbers (compact window around current page)
  const getPageNumbers = (): (number | 'ellipsis')[] => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1)
    }

    const pages: (number | 'ellipsis')[] = [1]
    const start = Math.max(2, safePage - 1)
    const end = Math.min(totalPages - 1, safePage + 1)

    if (start > 2) pages.push('ellipsis')
    for (let i = start; i <= end; i++) pages.push(i)
    if (end < totalPages - 1) pages.push('ellipsis')
    pages.push(totalPages)

    return pages
  }

  const pageNumbers = getPageNumbers()

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t border-divider/60 bg-surface px-3.5 sm:px-4 py-2.5 text-xs text-ink-muted">
      {/* Left: Compact range + rows-per-page selector */}
      <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3">
        <span className="tabular-nums">
          <strong className="text-ink">
            {startItem}&ndash;{endItem}
          </strong>{' '}
          of <strong className="text-ink">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 rounded-md border border-divider/80 bg-surface px-2 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Right: Prev / Page Numbers / Next */}
      <div className="flex items-center justify-between sm:justify-end gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app hover:border-primary/40 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
          aria-label="Previous page"
        >
          <ChevronRightIcon className="h-3.5 w-3.5 rotate-180" />
          <span className="hidden min-[380px]:inline">Prev</span>
        </button>

        <div className="flex items-center gap-1">
          {pageNumbers.map((page, idx) =>
            page === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="flex h-8 w-7 items-center justify-center text-ink-muted select-none"
              >
                &hellip;
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                aria-current={page === safePage ? 'page' : undefined}
                className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition cursor-pointer ${
                  page === safePage
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'border border-divider/70 bg-surface text-ink hover:bg-app hover:border-primary/40'
                }`}
              >
                {page}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app hover:border-primary/40 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
          aria-label="Next page"
        >
          <span className="hidden min-[380px]:inline">Next</span>
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export default TablePagination
