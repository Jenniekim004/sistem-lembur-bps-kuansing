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
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    readStoredThemePreference()
  )
  const [timeTheme, setTimeTheme] = useState<ResolvedTheme>(() => getTimeBasedTheme())

  const resolved: ResolvedTheme = preference === 'auto' ? timeTheme : preference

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
        prev === 'auto' ? (timeTheme === 'light' ? 'dark' : 'light') : prev === 'light' ? 'dark' : 'auto'
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // ignore
      }
      return next
    })
  }, [timeTheme])

  // Apply immediately whenever resolved theme changes
  useEffect(() => {
    applyResolvedTheme(resolved)
  }, [resolved])

  // Re-check local clock every 30s so transition happens smoothly at 06:00 & 18:00
  useEffect(() => {
    const syncClock = () => setTimeTheme(getTimeBasedTheme())
    syncClock()
    const timer = window.setInterval(syncClock, 30_000)
    return () => window.clearInterval(timer)
  }, [])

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
