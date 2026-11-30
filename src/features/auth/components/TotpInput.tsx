import React, { useRef, useState } from 'react'

export interface TotpInputProps {
  length?: number
  value: string
  onChange: (value: string) => void
  onComplete?: (code: string) => void
  disabled?: boolean
  error?: boolean
}

export function TotpInput({
  length = 6,
  value,
  onChange,
  onComplete,
  disabled = false,
  error = false,
}: TotpInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const [focusedIndex, setFocusedIndex] = useState<number | null>(0)

  const digits = Array.from({ length }, (_, i) => value[i] || '')

  const handleChange = (index: number, char: string) => {
    // Only accept numeric inputs
    const numericChar = char.replace(/\D/g, '')
    if (!numericChar) return

    const newDigits = [...digits]
    newDigits[index] = numericChar[numericChar.length - 1]
    const nextCode = newDigits.join('').slice(0, length)
    onChange(nextCode)

    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus()
    }

    if (nextCode.length === length && onComplete) {
      onComplete(nextCode)
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus()
        const newDigits = [...digits]
        newDigits[index - 1] = ''
        onChange(newDigits.join(''))
      } else {
        const newDigits = [...digits]
        newDigits[index] = ''
        onChange(newDigits.join(''))
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault()
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (pasted) {
      onChange(pasted)
      const targetFocus = Math.min(pasted.length, length - 1)
      inputRefs.current[targetFocus]?.focus()
      if (pasted.length === length && onComplete) {
        onComplete(pasted)
      }
    }
  }

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3" onPaste={handlePaste}>
      {Array.from({ length }, (_, i) => {
        const isCurrentFocus = focusedIndex === i
        const borderClass = error
          ? 'border-danger-ink text-danger-ink focus:border-danger-ink focus:ring-danger-ink/20'
          : isCurrentFocus
            ? 'border-primary ring-2 ring-primary/20'
            : 'border-divider text-ink'

        return (
          <input
            key={i}
            ref={(el) => {
              inputRefs.current[i] = el
            }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            disabled={disabled}
            value={digits[i]}
            onFocus={() => setFocusedIndex(i)}
            onBlur={() => setFocusedIndex(null)}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            className={`h-12 w-11 sm:h-14 sm:w-12 rounded-xl border bg-surface text-center font-heading text-xl font-bold transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-divider/30 ${borderClass}`}
            aria-label={`Digit ${i + 1} of verification code`}
          />
        )
      })}
    </div>
  )
}
