import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  formatMinorMoney,
  getCategory,
  type LiveCategoryDetail,
} from '../api/catalogueApi'
import { getCategoryImage } from '../lib/categoryImages'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'

export function LiveCategoryDetailView() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const exponent = session?.activeBusiness.currencyExponent ?? 2
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [category, setCategory] = useState<LiveCategoryDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const data = await getCategory(token, businessId, id, controller.signal)
        if (!active) return
        setCategory(data)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load category details.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [id, token, businessId])

  if (isLoading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-xs text-ink-muted">
        Loading category...
      </div>
    )
  }

  if (error || !category) {
    return (
      <div className="space-y-4">
        <Alert variant="danger">{error || 'Category not found.'}</Alert>
        <Link
          to="/catalogue/categories"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Categories</span>
        </Link>
      </div>
    )
  }

  const coverImage = getCategoryImage(businessId, category.id)

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue/categories"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to Categories"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          {coverImage && (
            <img
              src={coverImage}
              alt={category.name}
              className="h-12 w-16 shrink-0 rounded-lg border border-divider object-cover"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: category.color || '#6B336F' }}
              />
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {category.name}
              </h1>
              {category.code && (
                <span className="rounded-md bg-app border border-divider px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                  {category.code}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {category.description || 'No description'} · Sort order {category.sortOrder} ·{' '}
              {category.productCount} active products
            </p>
          </div>
        </div>

        {isOwner && !isRestricted && (category.status ?? 'active') === 'active' && (
          <Link
            to={`/catalogue/categories/${category.id}/edit`}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition shrink-0"
          >
            Edit Category
          </Link>
        )}
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
          <h2 className="font-heading text-sm font-bold text-black">
            Active Products ({category.products?.length || 0}
            {category.productCount > (category.products?.length || 0)
              ? ` of ${category.productCount}`
              : ''}
            )
          </h2>
          <Link
            to={`/catalogue?categoryId=${encodeURIComponent(category.id)}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            View all in Catalogue &rarr;
          </Link>
        </div>

        {!category.products || category.products.length === 0 ? (
          <p className="p-6 text-center text-xs text-ink-muted">
            No active products in this category yet.
          </p>
        ) : (
          <div className="divide-y divide-divider/60">
            {category.products.map((prod) => (
              <div
                key={prod.id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm hover:bg-app/40"
              >
                <div className="min-w-0">
                  <Link
                    to={`/catalogue/${prod.id}`}
                    className="font-semibold text-ink hover:text-primary hover:underline"
                  >
                    {prod.name}
                  </Link>
                  <p className="font-mono text-[11px] text-ink-muted">{prod.sku}</p>
                </div>
                <span className="font-semibold text-ink tabular-nums shrink-0">
                  {formatMinorMoney(prod.defaultPriceMinor, currency, exponent)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
