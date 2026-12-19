/** Turns a `data:` URL (from compressCategoryImageFile) into a File for multipart upload. */
export function dataUrlToFile(dataUrl: string, fileName = 'category.jpg'): File {
  const [header, base64 = ''] = dataUrl.split(',')
  const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/jpeg'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], fileName, { type: mime })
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
