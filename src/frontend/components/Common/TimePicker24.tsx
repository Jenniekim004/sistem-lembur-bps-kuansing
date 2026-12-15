'use client'

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Clock } from 'lucide-react'
import { getCurrentTimeHHMM } from '@backend/services/overtime'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)
const QUICK_MINUTES = [0, 15, 30, 45]

/**
 * Label bantuan waktu 24-jam Indonesia (sesuai standar WIB 00–23) agar tidak membingungkan.
 */
function getIndonesianHourHint(hour: number): string {
  if (hour === 0) return '12 malam'
  if (hour <= 3) return `${hour} dini hari`
  if (hour === 4) return '4 subuh'
  if (hour <= 11) return `${hour} pagi`
  if (hour === 12) return '12 siang'
  if (hour <= 14) return `${hour - 12} siang`
  if (hour <= 17) return `${hour - 12} sore`
  if (hour === 18) return '6 petang'
  return `${hour - 12} malam`
}

function getIndonesianTimeSummary(hour: number, minute: number): string {
  const mm = String(minute).padStart(2, '0')
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  const hh12 = String(h12).padStart(2, '0')
  if (hour === 0) return `${hh12}:${mm} malam`
  if (hour <= 3) return `${hh12}:${mm} dini hari`
  if (hour === 4) return `${hh12}:${mm} subuh`
  if (hour <= 11) return `${hh12}:${mm} pagi`
  if (hour <= 14) return `${hh12}:${mm} siang`
  if (hour <= 17) return `${hh12}:${mm} sore`
  if (hour === 18) return `${hh12}:${mm} petang`
  return `${hh12}:${mm} malam`
}

function parseHHMM(val: string): { hour: number; minute: number } | null {
  const m = val.trim().match(/^(\d{1,2})[:.](\d{2})$/)
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null
  }
  return { hour, minute }
}

function formatHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

interface TimePicker24Props {
  id?: string
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  placeholder?: string
  compact?: boolean
  disabled?: boolean
}

/**
 * Pemilih Jam 24-Jam WIB (00:00 – 23:59) bebas AM/PM.
 * Menggantikan native <input type="time"> yang sering dipaksa browser Windows ke format AM/PM.
 */
export function TimePicker24({
  id,
  value,
  onChange,
  ariaLabel = 'Pilih jam (format 24 jam)',
  placeholder = '--:--',
  compact = false,
  disabled = false,
}: TimePicker24Props) {
  const [open, setOpen] = useState(false)
  const [isMobileSheet, setIsMobileSheet] = useState(false)
  const [draftText, setDraftText] = useState(value)
  const [draftError, setDraftError] = useState(false)
  const [menuPos, setMenuPos] = useState<{
    top: number
    left: number
    width: number
    openUpward: boolean
  } | null>(null)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const hourListRef = useRef<HTMLDivElement | null>(null)
  const minuteListRef = useRef<HTMLDivElement | null>(null)

  const parsed = useMemo(() => parseHHMM(value), [value])
  const activeHour = parsed?.hour ?? null
  const activeMinute = parsed?.minute ?? null

  useEffect(() => {
    setDraftText(value)
    setDraftError(false)
  }, [value])

  const updatePosition = () => {
    const trigger = triggerRef.current
    if (!trigger) return
    const viewportH = window.innerHeight
    const viewportW = window.innerWidth
    if (viewportW < 640) {
      setIsMobileSheet(true)
      setMenuPos({ top: 0, left: 0, width: viewportW, openUpward: false })
      return
    }
    setIsMobileSheet(false)
    const rect = trigger.getBoundingClientRect()
    const popoverHeight = 344
    const spaceBelow = viewportH - rect.bottom - 12
    const spaceAbove = rect.top - 12
    const openUpward = spaceBelow < popoverHeight && spaceAbove > spaceBelow
    const width = Math.min(286, viewportW - 24)
    const left = Math.min(Math.max(12, rect.left), viewportW - width - 12)
    const top = openUpward
      ? Math.max(popoverHeight + 12, rect.top - 8)
      : Math.min(rect.bottom + 8, Math.max(12, viewportH - popoverHeight - 12))
    setMenuPos({ top, left, width, openUpward })
  }

  useIsomorphicLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const onResize = () => updatePosition()
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return
      updatePosition()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  // Auto-center selected hour & minute smoothly inside their own scroll containers (never jumps outer page)
  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      const targetHour = activeHour ?? 8
      const targetMinute = activeMinute ?? 0

      if (hourListRef.current) {
        const el = hourListRef.current.querySelector<HTMLElement>(`[data-hour="${targetHour}"]`)
        if (el) {
          hourListRef.current.scrollTop = Math.max(
            0,
            el.offsetTop - hourListRef.current.clientHeight / 2 + el.clientHeight / 2
          )
        }
      }
      if (minuteListRef.current) {
        const el = minuteListRef.current.querySelector<HTMLElement>(
          `[data-minute="${targetMinute}"]`
        )
        if (el) {
          minuteListRef.current.scrollTop = Math.max(
            0,
            el.offsetTop - minuteListRef.current.clientHeight / 2 + el.clientHeight / 2
          )
        }
      }
    })
    return () => window.cancelAnimationFrame(raf)
    // Only auto-scroll right when opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const selectHour = (hour: number) => {
    const nextMinute = activeMinute ?? 0
    onChange(formatHHMM(hour, nextMinute))
  }

  const selectMinute = (minute: number) => {
    const fallbackHour = activeHour ?? (parseHHMM(getCurrentTimeHHMM())?.hour ?? 8)
    onChange(formatHHMM(fallbackHour, minute))
  }

  const applyDraftInput = (raw: string): boolean => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setDraftText(value)
      setDraftError(false)
      return false
    }
    // Support both "18:08", "18.08", and 4-digit "1808"
    let normalized = trimmed
    if (/^\d{4}$/.test(trimmed)) {
      normalized = `${trimmed.slice(0, 2)}:${trimmed.slice(2, 4)}`
    } else if (/^\d{1,2}$/.test(trimmed)) {
      normalized = `${trimmed.padStart(2, '0')}:00`
    }
    const ok = parseHHMM(normalized)
    if (!ok) {
      setDraftError(true)
      return false
    }
    const formatted = formatHHMM(ok.hour, ok.minute)
    onChange(formatted)
    setDraftText(formatted)
    setDraftError(false)
    return true
  }

  const handleDraftKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (applyDraftInput(draftText)) {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
  }

  const handleSetNow = () => {
    const now = getCurrentTimeHHMM()
    onChange(now)
    setOpen(false)
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`input-hig font-mono-tabular inline-flex items-center justify-between gap-2 text-left transition-all ${
          compact
            ? 'min-h-[36px] w-auto min-w-[106px] rounded-xl px-2.5 py-1 text-xs font-semibold'
            : 'min-h-[42px] w-full rounded-xl px-3 py-2 text-sm font-semibold'
        }`}
        style={{
          borderColor: open ? 'var(--bps-blue)' : undefined,
          boxShadow: open ? '0 0 0 3.5px var(--bps-blue-soft)' : undefined,
        }}
      >
        <span className="flex items-baseline gap-1.5">
          <span
            style={{
              color: parsed ? 'var(--ink-primary)' : 'var(--ink-placeholder)',
            }}
          >
            {parsed ? formatHHMM(parsed.hour, parsed.minute) : placeholder}
          </span>
          {!compact && parsed && (
            <span
              className="font-sans text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              WIB
            </span>
          )}
        </span>

        <Clock
          className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
          style={{ color: open ? 'var(--bps-blue)' : 'var(--ink-tertiary)' }}
          aria-hidden="true"
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {isMobileSheet && (
              <div
                className="no-print animate-backdrop-in fixed inset-0 z-[89] backdrop-blur-xs"
                style={{ backgroundColor: 'rgba(12, 18, 29, 0.42)' }}
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
            )}
            <div
              ref={menuRef}
              role="dialog"
              aria-label={ariaLabel}
              className={`no-print fixed z-[90] ${
                isMobileSheet
                  ? 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-w-sm animate-modal-in'
                  : menuPos.openUpward
                    ? 'animate-dropdown-up'
                    : 'animate-dropdown-in'
              }`}
              style={
                isMobileSheet
                  ? undefined
                  : {
                      left: `${menuPos.left}px`,
                      width: `${menuPos.width}px`,
                      ...(menuPos.openUpward
                        ? { bottom: `${window.innerHeight - menuPos.top}px` }
                        : { top: `${menuPos.top}px` }),
                    }
              }
            >
            <div className="dropdown-surface overflow-hidden rounded-2xl p-3 sm:p-2.5">
              {/* Header: Format 24-Jam + Ketik Langsung + Info Waktu Indonesia */}
              <div
                className="mb-2 flex items-center justify-between gap-2 pb-2"
                style={{ borderBottom: '1px solid var(--separator)' }}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={draftText}
                    onChange={(e) => {
                      setDraftText(e.target.value)
                      setDraftError(false)
                    }}
                    onBlur={() => {
                      if (draftText.trim() !== value) {
                        applyDraftInput(draftText)
                      }
                    }}
                    onKeyDown={handleDraftKeyDown}
                    placeholder="00:00"
                    maxLength={5}
                    aria-label="Ketik jam 24 jam (contoh 18:08)"
                    className="font-mono-tabular w-[74px] rounded-lg px-2 py-1 text-center text-base font-bold outline-none transition-colors sm:w-[68px] sm:text-sm"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      color: 'var(--ink-primary)',
                      border: `1px solid ${draftError ? 'var(--bps-red)' : 'var(--separator-strong)'}`,
                    }}
                  />
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    WIB
                  </span>
                </div>

                <span
                  className="truncate rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: draftError ? 'var(--bps-red-soft)' : 'var(--bps-blue-soft)',
                    color: draftError ? 'var(--bps-red)' : 'var(--bps-blue)',
                  }}
                >
                  {draftError
                    ? 'Format 00:00–23:59'
                    : parsed
                      ? getIndonesianTimeSummary(parsed.hour, parsed.minute)
                      : 'Format 24 Jam'}
                </span>
              </div>

              {/* Dual Column 24-Hour Picker: Jam (00–23) & Menit (00–59) */}
              <div className="grid grid-cols-12 gap-2">
                {/* Column 1: Jam 00–23 dengan petunjuk waktu Indonesia */}
                <div className="col-span-7 flex flex-col">
                  <div
                    className="mb-1 px-1.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    Jam (00–23)
                  </div>
                  <div
                    ref={hourListRef}
                    className="glass-scroll h-[204px] space-y-0.5 overflow-y-auto pr-1"
                  >
                    {HOURS.map((h) => {
                      const isSelected = activeHour === h
                      return (
                        <button
                          key={h}
                          type="button"
                          data-hour={h}
                          onClick={() => selectHour(h)}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition-colors"
                          style={{
                            backgroundColor: isSelected ? 'var(--bps-blue)' : 'transparent',
                            color: isSelected ? '#FFFFFF' : 'var(--ink-primary)',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'var(--surface-hover)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'transparent'
                            }
                          }}
                        >
                          <span className="font-mono-tabular text-xs font-bold">
                            {String(h).padStart(2, '0')}
                          </span>
                          <span
                            className="text-[11px] font-medium"
                            style={{
                              color: isSelected
                                ? 'rgba(255, 255, 255, 0.88)'
                                : 'var(--ink-tertiary)',
                            }}
                          >
                            {getIndonesianHourHint(h)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Column 2: Menit 00–59 + shortcut :00 :15 :30 :45 */}
                <div
                  className="col-span-5 flex flex-col pl-2"
                  style={{ borderLeft: '1px solid var(--separator)' }}
                >
                  <div
                    className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    Menit
                  </div>
                  <div className="mb-1.5 grid grid-cols-2 gap-1">
                    {QUICK_MINUTES.map((qm) => {
                      const isQuickActive = activeMinute === qm
                      return (
                        <button
                          key={qm}
                          type="button"
                          onClick={() => selectMinute(qm)}
                          className="font-mono-tabular rounded-lg py-0.5 text-[10px] font-bold transition-colors"
                          style={{
                            backgroundColor: isQuickActive
                              ? 'var(--bps-blue-soft)'
                              : 'var(--surface-secondary)',
                            color: isQuickActive ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                            border: `1px solid ${isQuickActive ? 'var(--bps-blue)' : 'var(--separator)'}`,
                          }}
                        >
                          :{String(qm).padStart(2, '0')}
                        </button>
                      )
                    })}
                  </div>
                  <div
                    ref={minuteListRef}
                    className="glass-scroll h-[156px] space-y-0.5 overflow-y-auto pr-1"
                  >
                    {MINUTES.map((m) => {
                      const isSelected = activeMinute === m
                      return (
                        <button
                          key={m}
                          type="button"
                          data-minute={m}
                          onClick={() => selectMinute(m)}
                          className="font-mono-tabular flex w-full items-center justify-center rounded-xl py-1.5 text-xs font-bold transition-colors"
                          style={{
                            backgroundColor: isSelected ? 'var(--bps-blue)' : 'transparent',
                            color: isSelected ? '#FFFFFF' : 'var(--ink-primary)',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'var(--surface-hover)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'transparent'
                            }
                          }}
                        >
                          {String(m).padStart(2, '0')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Footer: Sekarang & Selesai */}
              <div
                className="mt-2 flex items-center justify-between gap-2 pt-2"
                style={{ borderTop: '1px solid var(--separator)' }}
              >
                <button
                  type="button"
                  onClick={handleSetNow}
                  className="min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-[var(--surface-hover)]"
                  style={{ color: 'var(--bps-blue)' }}
                >
                  Jam Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[36px] rounded-xl px-4 py-1 text-xs font-semibold text-white transition-transform active:scale-95"
                  style={{ background: 'var(--accent-gradient)' }}
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>
          </>,
          document.body
        )}
    </>
  )
}
