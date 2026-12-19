import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  createCategory,
  getCategory,
  removeCategoryImage,
  setCategoryImage,
  updateCategory,
  type LiveCategoryDetail,
} from '../api/catalogueApi'
import { compressCategoryImageFile, dataUrlToFile } from '../lib/categoryImages'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, TrashIcon } from '../../../shared/ui/icons'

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
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  /** Newly chosen picture, uploaded after the category is saved. */
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [imageRemoved, setImageRemoved] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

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
        setImagePreview(cat.imageUrl || null)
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

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageError(null)
    try {
      const dataUrl = await compressCategoryImageFile(file)
      setImagePreview(dataUrl)
      setImageDataUrl(dataUrl)
      setImageRemoved(false)
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to process image.')
    } finally {
      e.target.value = ''
    }
  }

  /** Uploads or removes the picture; returns a warning when that step fails after the save. */
  const syncImage = async (categoryId: string): Promise<string | null> => {
    try {
      if (imageDataUrl) {
        await setCategoryImage(token, businessId, categoryId, dataUrlToFile(imageDataUrl))
      } else if (imageRemoved && existing?.imageUrl) {
        await removeCategoryImage(token, businessId, categoryId)
      }
      return null
    } catch (err) {
      return extractErrorMessage(err, 'The picture could not be saved.')
    }
  }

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
        const imageWarning = await syncImage(updated.id)
        navigate(`/catalogue/categories/${updated.id}`, {
          state: {
            notice: imageWarning
              ? `Updated category "${updated.name}", but ${imageWarning}`
              : `Updated category "${updated.name}".`,
          },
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
      const imageWarning = await syncImage(created.id)
      navigate('/catalogue/categories', {
        state: {
          notice: imageWarning
            ? `Created category "${created.name}", but ${imageWarning}`
            : `Created category "${created.name}".`,
        },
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
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5"
        >
          {/* Category Cover Image */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink">
                Category Image <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setImagePreview(null)
                    setImageDataUrl(null)
                    setImageRemoved(true)
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Remove image</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div
                className="relative h-28 w-full sm:w-48 shrink-0 overflow-hidden rounded-xl border border-divider flex items-center justify-center"
                style={{
                  backgroundColor: imagePreview ? undefined : color || '#6B336F',
                }}
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt={name || 'Category preview'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="text-center px-3">
                    <span className="text-2xl font-bold text-white/90 tracking-tight">
                      {(name.trim() || 'CAT').slice(0, 2).toUpperCase()}
                    </span>
                    <p className="text-[10px] text-white/80 mt-0.5">Card cover preview</p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleImageChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-app px-3.5 text-xs font-semibold text-ink hover:border-primary hover:text-primary transition cursor-pointer"
                >
                  {imagePreview ? 'Change Image' : 'Upload Image'}
                </button>
                <p className="text-[11px] text-ink-muted">
                  JPEG, PNG, or WebP up to 5 MB. Shown on the Categories card view.
                </p>
                {imageError && <p className="text-xs text-rose-700">{imageError}</p>}
              </div>
            </div>
          </div>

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
