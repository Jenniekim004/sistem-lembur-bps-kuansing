'use client'

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react'

interface OtpCodeInputProps {
  value: string
  onChange: (nextValue: string) => void
  onComplete?: (code: string) => void
  disabled?: boolean
  hasError?: boolean
  shakeKey?: number
  autoFocus?: boolean
}

const OTP_LENGTH = 6

/**
 * 6-digit Google Authenticator OTP input with Apple HIG glass digit cells,
 * smart paste support ("123 456" / "123456"), keyboard arrow navigation,
 * and automatic completion callback.
 */
export function OtpCodeInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  hasError = false,
  shakeKey = 0,
  autoFocus = true,
}: OtpCodeInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])
  const lastCompletedRef = useRef<string>('')

  const digits = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] ?? '')

  useEffect(() => {
    if (autoFocus && !disabled) {
      const timer = window.setTimeout(() => {
        inputsRef.current[0]?.focus()
      }, 90)
      return () => window.clearTimeout(timer)
    }
  }, [autoFocus, disabled])

  useEffect(() => {
    if (value.length < OTP_LENGTH) {
      lastCompletedRef.current = ''
    }
  }, [value])

  const commitValue = (nextRaw: string) => {
    const clean = nextRaw.replace(/\D/g, '').slice(0, OTP_LENGTH)
    onChange(clean)
    if (clean.length === OTP_LENGTH && onComplete && lastCompletedRef.current !== clean) {
      lastCompletedRef.current = clean
      onComplete(clean)
    }
  }

  const handleDigitChange = (index: number, raw: string) => {
    if (disabled) return
    const cleaned = raw.replace(/\D/g, '')

    // Handle multi-character input (autofill / paste into single cell)
    if (cleaned.length > 1) {
      const merged = (value.slice(0, index) + cleaned).slice(0, OTP_LENGTH)
      commitValue(merged)
      const nextFocus = Math.min(index + cleaned.length, OTP_LENGTH - 1)
      inputsRef.current[nextFocus]?.focus()
      return
    }

    const nextDigits = [...digits]
    nextDigits[index] = cleaned
    const joined = nextDigits.join('').replace(/\D/g, '')
    commitValue(joined)

    if (cleaned && index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault()
        const nextDigits = [...digits]
        nextDigits[index] = ''
        commitValue(nextDigits.join(''))
      } else if (index > 0) {
        e.preventDefault()
        const nextDigits = [...digits]
        nextDigits[index - 1] = ''
        commitValue(nextDigits.join(''))
        inputsRef.current[index - 1]?.focus()
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      inputsRef.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault()
      inputsRef.current[index + 1]?.focus()
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    e.preventDefault()
    commitValue(pasted)
    const nextFocus = Math.min(pasted.length, OTP_LENGTH - 1)
    inputsRef.current[nextFocus]?.focus()
  }

  return (
    <div
      key={shakeKey}
      className={`flex items-center justify-center gap-1.5 sm:gap-2 ${
        hasError && shakeKey > 0 ? 'animate-otp-shake' : ''
      }`}
      role="group"
      aria-label="Masukkan 6 digit kode Google Authenticator"
    >
      {digits.map((digit, index) => (
        <div key={index} className="flex items-center">
          <input
            ref={(el) => {
              inputsRef.current[index] = el
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${index + 1} dari 6`}
            disabled={disabled}
            value={digit}
            onChange={(e) => handleDigitChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono-tabular h-11 w-9 rounded-xl text-center text-lg font-bold outline-none transition-all duration-200 min-[380px]:h-12 min-[380px]:w-10 min-[380px]:text-xl sm:h-13 sm:w-11 sm:text-2xl"
            style={{
              backgroundColor: 'var(--surface-solid)',
              color: 'var(--ink-primary)',
              border: hasError
                ? '1.5px solid var(--bps-red)'
                : digit
                  ? '1.5px solid var(--bps-blue)'
                  : '1.5px solid var(--separator-strong)',
              boxShadow: digit
                ? '0 4px 12px rgba(45, 110, 196, 0.14)'
                : '0 1px 4px rgba(18, 42, 76, 0.04)',
            }}
          />
          {index === 2 && (
            <span
              className="mx-1 text-base font-bold select-none sm:mx-1.5"
              style={{ color: 'var(--ink-tertiary)' }}
              aria-hidden="true"
            >
              –
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
