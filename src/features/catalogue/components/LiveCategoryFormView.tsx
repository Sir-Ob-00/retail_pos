import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  createCategory,
  getCategory,
  updateCategory,
  type LiveCategoryDetail,
} from '../api/catalogueApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const COLOR_SWATCHES = ['#6B336F', '#2563EB', '#059669', '#F59E0B', '#DC2626', '#0D9488', '#4F46E5']

export function LiveCategoryFormView() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const isEdit = Boolean(id)

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''

  const [existing, setExisting] = useState<LiveCategoryDetail | null>(null)
  const [isLoading, setIsLoading] = useState(isEdit)
  const [reloadTick, setReloadTick] = useState(0)

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('#6B336F')
  const [sortOrder, setSortOrder] = useState('0')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isStale, setIsStale] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!isEdit || !id || !token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const cat = await getCategory(token, businessId, id, controller.signal)
        if (!active) return
        setExisting(cat)
        setName(cat.name)
        setCode(cat.code || '')
        setDescription(cat.description || '')
        setColor(cat.color || '#6B336F')
        setSortOrder(String(cat.sortOrder ?? 0))
        setError(null)
        setIsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load category.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [isEdit, id, token, businessId, reloadTick])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setIsStale(false)

    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 60) {
      setFieldErrors({ name: 'Name must be 1–60 characters.' })
      return
    }
    if (trimmedName.toLowerCase() === 'all') {
      setFieldErrors({ name: '"All" is a reserved category name.' })
      return
    }

    const orderNum = Number(sortOrder)
    if (!Number.isInteger(orderNum) || orderNum < 0 || orderNum > 10000) {
      setFieldErrors({ sortOrder: 'Sort order must be a whole number from 0 to 10000.' })
      return
    }

    setIsSubmitting(true)
    try {
      if (isEdit && id) {
        const version = existing?.version
        if (typeof version !== 'number') {
          setError('Missing category version (If-Match). Reload and try again.')
          setIsStale(true)
          setIsSubmitting(false)
          return
        }
        const updated = await updateCategory(token, businessId, id, version, {
          name: trimmedName,
          code: code.trim() || null,
          description: description.trim() || null,
          color: color.trim() || null,
          sortOrder: orderNum,
        })
        navigate(`/catalogue/categories/${updated.id}`, {
          state: { notice: `Updated category "${updated.name}".` },
        })
        return
      }

      const created = await createCategory(token, businessId, {
        name: trimmedName,
        code: code.trim() || undefined,
        description: description.trim() || undefined,
        color: color.trim() || undefined,
        sortOrder: orderNum,
      })
      navigate('/catalogue/categories', {
        state: { notice: `Created category "${created.name}".` },
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_CATEGORY') setFieldErrors({ name: err.message })
        else if (err.code === 'DUPLICATE_CATEGORY_CODE') setFieldErrors({ code: err.message })
        else if (err.code === 'PRECONDITION_FAILED') setIsStale(true)
        else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details?.fields)) {
          const mapped: Record<string, string> = {}
          for (const f of err.details.fields) {
            if (f.path) mapped[f.path] = f.message
          }
          setFieldErrors(mapped)
        }
      }
      setError(extractErrorMessage(err, `Could not ${isEdit ? 'update' : 'create'} category.`))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to={isEdit && id ? `/catalogue/categories/${id}` : '/catalogue/categories'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Categories"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isEdit ? `Edit ${existing?.name || 'Category'}` : 'Add Category'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEdit
              ? 'Update category name, code, display color, or sort order'
              : 'Create a product category for your catalogue and POS screen'}
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {isStale && (
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true)
                  setReloadTick((n) => n + 1)
                }}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
              >
                Reload Latest
              </button>
            )}
          </div>
        </Alert>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-divider bg-surface p-8 text-center text-xs text-ink-muted">
          Loading category...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="cat-name" className="text-xs font-semibold text-ink">
                Name *
              </label>
              <input
                id="cat-name"
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Noodles"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.name && <p className="text-xs text-rose-700">{fieldErrors.name}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cat-code" className="text-xs font-semibold text-ink">
                Short Code <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="cat-code"
                type="text"
                maxLength={20}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. NOODLE"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 font-mono text-sm text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.code && <p className="text-xs text-rose-700">{fieldErrors.code}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="cat-desc" className="text-xs font-semibold text-ink">
                Description <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="cat-desc"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Instant noodles and pasta"
                className="w-full rounded-lg border border-divider bg-surface px-3.5 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cat-color" className="text-xs font-semibold text-ink">
                Display Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="cat-color"
                  type="color"
                  value={color || '#6B336F'}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 w-12 rounded-lg border border-divider bg-surface p-1 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Use color ${swatch}`}
                      className={`h-6 w-6 rounded-full border cursor-pointer ${
                        color.toUpperCase() === swatch ? 'ring-2 ring-primary ring-offset-1' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cat-order" className="text-xs font-semibold text-ink">
                Sort Order (0–10000, lower first)
              </label>
              <input
                id="cat-order"
                type="number"
                min={0}
                max={10000}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
              {fieldErrors.sortOrder && (
                <p className="text-xs text-rose-700">{fieldErrors.sortOrder}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-divider/70">
            <Link
              to={isEdit && id ? `/catalogue/categories/${id}` : '/catalogue/categories'}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Category'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
