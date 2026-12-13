const STORAGE_PREFIX = 'rp_cat_img_v1:'

function storageKey(businessId: string, categoryId: string): string {
  return `${STORAGE_PREFIX}${businessId}:${categoryId}`
}

export function getCategoryImage(businessId: string, categoryId: string): string | null {
  if (typeof window === 'undefined' || !businessId || !categoryId) return null
  try {
    return window.localStorage.getItem(storageKey(businessId, categoryId))
  } catch {
    return null
  }
}

export function setCategoryImage(
  businessId: string,
  categoryId: string,
  dataUrl: string | null,
): void {
  if (typeof window === 'undefined' || !businessId || !categoryId) return
  try {
    const key = storageKey(businessId, categoryId)
    if (!dataUrl) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, dataUrl)
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function removeCategoryImage(businessId: string, categoryId: string): void {
  setCategoryImage(businessId, categoryId, null)
}

export function compressCategoryImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowed.includes(file.type)) {
      reject(new Error('Please choose a JPEG, PNG, or WebP image.'))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image must be 5 MB or smaller.'))
      return
    }

    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the selected image file.'))
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!rawUrl) {
        reject(new Error('Could not read the selected image file.'))
        return
      }
      const img = new Image()
      img.onerror = () => reject(new Error('Selected file is not a valid image.'))
      img.onload = () => {
        const maxW = 720
        const maxH = 450
        let { width, height } = img
        if (width > maxW || height > maxH) {
          const ratio = Math.min(maxW / width, maxH / height)
          width = Math.max(1, Math.round(width * ratio))
          height = Math.max(1, Math.round(height * ratio))
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawUrl)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = rawUrl
    }
    reader.readAsDataURL(file)
  })
}
