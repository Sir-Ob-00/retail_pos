import { useState } from 'react'

export interface ThumbnailImageProps {
  src?: string
  alt: string
  className?: string
  fallbackText?: string
  isAvatar?: boolean
}

export function ThumbnailImage({
  src,
  alt,
  className = 'h-9 w-9 rounded-lg',
  fallbackText,
  isAvatar = false,
}: ThumbnailImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const hasError = !src || failedSrc === src

  const initials = (fallbackText || alt)
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const roundedClass = isAvatar ? 'rounded-full' : 'rounded-lg'

  if (hasError) {
    return (
      <div
        className={`${className} ${roundedClass} bg-selected border border-primary/20 flex items-center justify-center font-bold text-xs text-primary shrink-0 select-none shadow-2xs`}
        title={alt}
      >
        {initials}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={`${className} ${roundedClass} object-cover border border-divider/70 bg-app shrink-0 shadow-2xs`}
    />
  )
}

export default ThumbnailImage
