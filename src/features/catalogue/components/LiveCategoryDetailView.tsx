import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  getCategory,
  type LiveCategoryDetail,
} from '../api/catalogueApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon } from '../../../shared/ui/icons'
import { LiveCatalogueView } from './LiveCatalogueView'

export function LiveCategoryDetailView() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { session } = useAuth()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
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

  const coverImage = category.imageUrl || category.thumbnailUrl || null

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

      {(category.status ?? 'active') === 'active' ? (
        <LiveCatalogueView key={category.id} fixedCategoryId={category.id} embedded />
      ) : (
        <Alert variant="info" className="text-sm">
          This category is archived. Reactivate it to add or manage its products.
        </Alert>
      )}
    </div>
  )
}
