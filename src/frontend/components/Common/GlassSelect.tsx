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
import { Check, ChevronDown, Search, X } from 'lucide-react'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

export interface GlassSelectOption {
  value: string
  label: string
  subtitle?: string
  badge?: string
  badgeTone?: 'violet' | 'amber' | 'green' | 'gray'
  meta?: string
  searchText?: string
}

interface GlassSelectProps {
  id?: string
  value: string
  options: GlassSelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  searchable?: boolean
  disabled?: boolean
  emptyText?: string
  showInitials?: boolean
  ariaLabel?: string
  compact?: boolean
}

function getInitials(label: string): string {
  const parts = label
    .replace(/,.*$/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'BP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function getBadgeStyle(tone: GlassSelectOption['badgeTone']) {
  if (tone === 'amber') {
    return { backgroundColor: 'var(--bps-orange-soft)', color: 'var(--bps-orange)' }
  }
  if (tone === 'green') {
    return { backgroundColor: 'var(--bps-green-soft)', color: 'var(--bps-green)' }
  }
  if (tone === 'gray') {
    return { backgroundColor: 'var(--surface-tertiary)', color: 'var(--ink-secondary)' }
  }
  return { backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }
}

export function GlassSelect({
  id,
  value,
  options,
  onChange,
  placeholder = '— Pilih opsi —',
  searchPlaceholder = 'Cari nama, NIP, atau jabatan...',
  searchable = false,
  disabled = false,
  emptyText = 'Tidak ada pilihan yang cocok.',
  showInitials = false,
  ariaLabel,
  compact = false,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const [menuPos, setMenuPos] = useState<{
    top: number
    left: number
    width: number
    openUpward: boolean
    maxHeight: number
  } | null>(null)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.subtitle ?? ''} ${opt.badge ?? ''} ${opt.meta ?? ''} ${opt.searchText ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [options, query])

  // Compute portal coordinates with automatic upward flip when near viewport bottom
  const updatePosition = () => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const viewportH = window.innerHeight
    const viewportW = window.innerWidth
    const spaceBelow = viewportH - rect.bottom - 14
    const spaceAbove = rect.top - 14
    const desiredHeight = Math.min(340, Math.max(160, options.length * 54 + (searchable ? 56 : 16)))
    const openUpward = spaceBelow < Math.min(desiredHeight, 240) && spaceAbove > spaceBelow
    const maxHeight = Math.max(140, Math.min(340, openUpward ? spaceAbove - 8 : spaceBelow - 8))
    const width = Math.min(Math.max(rect.width, 240), viewportW - 24)
    const left = Math.min(Math.max(12, rect.left), viewportW - width - 12)
    const top = openUpward ? rect.top - 8 : rect.bottom + 8

    setMenuPos({ top, left, width, openUpward, maxHeight })
  }

  useIsomorphicLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const onScrollOrResize = () => updatePosition()
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('scroll', onScrollOrResize, true)
    return () => {
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('scroll', onScrollOrResize, true)
    }
  }, [open, options.length, searchable])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const idx = filteredOptions.findIndex((o) => o.value === value)
    setHighlightedIdx(idx >= 0 ? idx : 0)

    if (searchable) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 30)
      return () => window.clearTimeout(t)
    }
  }, [open])

  useEffect(() => {
    setHighlightedIdx(0)
  }, [query])

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleSelect = (optValue: string) => {
    onChange(optValue)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleKeyNav = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      )
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      )
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = filteredOptions[highlightedIdx]
      if (target) handleSelect(target.value)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyNav}
        className={`input-hig group flex items-center justify-between gap-2.5 text-left ${
          compact ? '!min-h-[34px] !py-1.5 !text-xs' : ''
        }`}
        style={{
          borderColor: open ? 'var(--bps-blue)' : undefined,
          boxShadow: open ? '0 0 0 3.5px var(--bps-blue-soft)' : undefined,
        }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {selectedOption && showInitials && (
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: 'var(--bps-blue-soft)',
                color: 'var(--bps-blue)',
              }}
            >
              {getInitials(selectedOption.label)}
            </span>
          )}
          <span
            className="truncate font-medium"
            style={{
              color: selectedOption ? 'var(--ink-primary)' : 'var(--ink-placeholder)',
            }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide"
              style={getBadgeStyle(selectedOption.badgeTone)}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>

        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ease-out ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
          style={{ color: open ? 'var(--bps-blue)' : 'var(--ink-tertiary)' }}
          aria-hidden="true"
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            className={`no-print fixed z-[90] ${
              menuPos.openUpward ? 'animate-dropdown-up' : 'animate-dropdown-in'
            }`}
            style={{
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              ...(menuPos.openUpward
                ? { bottom: `${window.innerHeight - menuPos.top}px` }
                : { top: `${menuPos.top}px` }),
            }}
            onKeyDown={handleKeyNav}
          >
            <div className="dropdown-surface overflow-hidden rounded-2xl p-1.5">
              {/* Built-in Live Search Bar */}
              {searchable && (
                <div
                  className="relative mb-1.5 px-1 pt-0.5"
                  style={{ borderBottom: '1px solid var(--separator)', paddingBottom: '0.45rem' }}
                >
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-[62%]"
                    style={{ color: 'var(--ink-tertiary)' }}
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-xl py-2 pl-8 pr-8 text-xs font-medium outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      color: 'var(--ink-primary)',
                      border: '1px solid var(--separator)',
                    }}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-[62%] items-center justify-center rounded-full"
                      style={{ color: 'var(--ink-tertiary)' }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Scrollable Options List */}
              <ul
                role="listbox"
                aria-label={ariaLabel ?? placeholder}
                className="glass-scroll space-y-0.5 overflow-y-auto pr-0.5"
                style={{ maxHeight: `${menuPos.maxHeight - (searchable ? 54 : 12)}px` }}
              >
                {filteredOptions.length === 0 ? (
                  <li
                    className="px-3 py-6 text-center text-xs"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    {emptyText}
                  </li>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const isSelected = opt.value === value
                    const isHighlighted = idx === highlightedIdx
                    return (
                      <li key={opt.value} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          onClick={() => handleSelect(opt.value)}
                          className="flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 ease-out"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--surface-selected)'
                              : isHighlighted
                                ? 'var(--surface-hover)'
                                : 'transparent',
                          }}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            {showInitials && (
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors"
                                style={{
                                  backgroundColor: isSelected
                                    ? 'var(--bps-blue)'
                                    : 'var(--surface-secondary)',
                                  color: isSelected ? '#FFFFFF' : 'var(--bps-blue)',
                                  border: '1px solid var(--separator)',
                                }}
                              >
                                {getInitials(opt.label)}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="truncate text-sm font-semibold"
                                  style={{
                                    color: isSelected
                                      ? 'var(--bps-blue)'
                                      : 'var(--ink-primary)',
                                  }}
                                >
                                  {opt.label}
                                </span>
                                {opt.badge && (
                                  <span
                                    className="rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide"
                                    style={getBadgeStyle(opt.badgeTone)}
                                  >
                                    {opt.badge}
                                  </span>
                                )}
                                {opt.meta && (
                                  <span
                                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--surface-secondary)',
                                      color: 'var(--ink-secondary)',
                                    }}
                                  >
                                    {opt.meta}
                                  </span>
                                )}
                              </div>
                              {opt.subtitle && (
                                <p
                                  className="truncate text-xs"
                                  style={{ color: 'var(--ink-tertiary)' }}
                                >
                                  {opt.subtitle}
                                </p>
                              )}
                            </div>
                          </div>

                          {isSelected && (
                            <span
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                              style={{ backgroundColor: 'var(--bps-blue)' }}
                            >
                              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })
                )}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
