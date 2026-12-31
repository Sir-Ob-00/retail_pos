import {
  BoxesIcon,
  BuildingIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
} from '../../../shared/ui/icons'

export type NotificationCategory =
  | 'Billing'
  | 'Security'
  | 'Operations'
  | 'Companies'
  | 'Inventory'
  | 'Sales'
  | 'System'

export function PushPinSvg({
  filled = false,
  className = 'h-3.5 w-3.5',
}: {
  filled?: boolean
  className?: string
}) {
  return (
    <svg
      fill={filled ? 'currentColor' : 'none'}
      viewBox="0 0 24 24"
      strokeWidth={1.85}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 4.5h6m-4.5 0v4.1a2.25 2.25 0 0 1-.66 1.59L7.5 12.53a1.5 1.5 0 0 0 1.06 2.56h6.88a1.5 1.5 0 0 0 1.06-2.56l-2.34-2.34a2.25 2.25 0 0 1-.66-1.59V4.5M12 15.09V21"
      />
    </svg>
  )
}

export function ArchiveBoxSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
      />
    </svg>
  )
}

export function GridSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

export function ListSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

export function CategoryGlyph({
  category,
  className = 'h-4 w-4',
}: {
  category: NotificationCategory
  className?: string
}) {
  switch (category) {
    case 'Security':
      return <ShieldCheckIcon className={className} />
    case 'Billing':
      return <ReceiptIcon className={className} />
    case 'Operations':
      return <RefreshCwIcon className={className} />
    case 'Companies':
      return <BuildingIcon className={className} />
    case 'Inventory':
      return <BoxesIcon className={className} />
    case 'Sales':
      return <ShoppingCartIcon className={className} />
    case 'System':
    default:
      return <SettingsIcon className={className} />
  }
}
