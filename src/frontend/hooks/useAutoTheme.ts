'use client'

import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'bps_lembur_theme_preference'

/**
 * Automatic Day/Night schedule:
 * - Pagi ke Sore (06:00 – 17:59) -> 'light' (Mode Cerah)
 * - Sore/Malam ke Subuh (18:00 – 05:59) -> 'dark' (Mode Gelap)
 */
export function getTimeBasedTheme(date = new Date()): ResolvedTheme {
  const hour = date.getHours()
  return hour >= 6 && hour < 18 ? 'light' : 'dark'
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'auto'
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'auto' || raw === 'light' || raw === 'dark') {
      return raw
    }
  } catch {
    // ignore storage restrictions
  }
  return 'auto'
}

export function applyResolvedTheme(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.setAttribute('data-theme', resolved)
  root.style.colorScheme = resolved
}

export interface AutoThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (pref: ThemePreference) => void
  cyclePreference: () => void
  shortLabel: string
  tooltip: string
}

export function useAutoTheme(): AutoThemeState {
  // Deterministic initial values prevent Next.js SSR / React 19 hydration mismatches.
  // The inline script in src/app/layout.tsx already sets `data-theme` before first paint.
  const [mounted, setMounted] = useState(false)
  const [preference, setPreferenceState] = useState<ThemePreference>('auto')
  const [timeTheme, setTimeTheme] = useState<ResolvedTheme>('light')

  const resolved: ResolvedTheme = preference === 'auto' ? timeTheme : preference

  // Hydrate real stored preference and browser local clock on mount
  useEffect(() => {
    setPreferenceState(readStoredThemePreference())
    setTimeTheme(getTimeBasedTheme())
    setMounted(true)

    const syncClock = () => setTimeTheme(getTimeBasedTheme())
    const timer = window.setInterval(syncClock, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  // Apply to <html> only after client mount so SSR default never overrides <head> script
  useEffect(() => {
    if (!mounted) return
    applyResolvedTheme(resolved)
  }, [mounted, resolved])

  const setPreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, pref)
    } catch {
      // ignore storage errors
    }
  }, [])

  const cyclePreference = useCallback(() => {
    setPreferenceState((prev) => {
      const next: ThemePreference =
        prev === 'auto'
          ? timeTheme === 'light'
            ? 'dark'
            : 'light'
          : prev === 'light'
            ? 'dark'
            : 'auto'
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // ignore
      }
      return next
    })
  }, [timeTheme])

  const shortLabel =
    preference === 'auto'
      ? resolved === 'light'
        ? 'Otomatis • Cerah'
        : 'Otomatis • Malam'
      : preference === 'light'
        ? 'Mode Cerah'
        : 'Mode Gelap'

  const tooltip =
    preference === 'auto'
      ? `Tema Otomatis aktif (06:00–17:59 Cerah, 18:00–05:59 Gelap • saat ini ${resolved === 'light' ? 'Cerah' : 'Gelap'}). Klik untuk ganti manual.`
      : `Tema manual: ${preference === 'light' ? 'Cerah' : 'Gelap'}. Klik untuk beralih.`

  return {
    preference,
    resolved,
    setPreference,
    cyclePreference,
    shortLabel,
    tooltip,
  }
}
