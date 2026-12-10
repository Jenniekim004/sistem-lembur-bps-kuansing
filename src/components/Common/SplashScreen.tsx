'use client'

import { useEffect, useState } from 'react'
import { BPS_INFO } from '../../lib/constants'

interface SplashScreenProps {
  ready: boolean
  onDone: () => void
}

/**
 * Layar pembuka (Splash Screen) dengan Logo resmi BPS Kabupaten Kuantan Singingi:
 * Muncul lembut dengan pendar biru soft, lalu saat aplikasi siap perlahan
 * membesar (zoom) dan menghilang halus menyingkap halaman utama.
 */
export function SplashScreen({ ready, onDone }: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false)
  const [exiting, setExiting] = useState(false)

  // Guarantee the emblem has a smooth, legible beat before zooming out
  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), 880)
    return () => window.clearTimeout(t)
  }, [])

  // Trigger smooth zoom-fade exit once both data and minimum beat are ready
  useEffect(() => {
    if (ready && minElapsed) {
      setExiting(true)
    }
  }, [ready, minElapsed])

  // Unmount cleanly after the 700ms zoom-fade exit animation finishes
  useEffect(() => {
    if (!exiting) return
    const doneTimer = window.setTimeout(() => {
      onDone()
    }, 740)
    return () => window.clearTimeout(doneTimer)
  }, [exiting, onDone])

  return (
    <div
      className={`no-print fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 ${
        exiting ? 'splash-overlay-exit pointer-events-none' : 'splash-overlay-enter'
      }`}
      style={{
        backgroundColor: 'var(--surface-canvas)',
        backgroundImage: 'var(--ambient-mesh)',
      }}
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${BPS_INFO.appName} — ${BPS_INFO.appFullName} ${BPS_INFO.satkerFull}`}
    >
      {/* Expanding Soft Blue Aura Rings behind Logo */}
      <div className="relative flex flex-col items-center">
        <div
          className="splash-ring-pulse pointer-events-none absolute -inset-7 rounded-full"
          style={{
            background: 'radial-gradient(circle, var(--bps-blue-soft) 0%, transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className={exiting ? 'splash-logo-zoom-out' : 'splash-logo-enter'}>
          <div className="flex flex-col items-center text-center">
            <div
              className="flex h-32 w-32 items-center justify-center rounded-[30px] p-3 sm:h-36 sm:w-36"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.96)',
                border: '1px solid rgba(45, 110, 196, 0.16)',
                boxShadow:
                  '0 22px 50px rgba(18, 42, 76, 0.14), 0 4px 14px rgba(45, 110, 196, 0.10)',
              }}
            >
              <img
                src={BPS_INFO.webLogoPath}
                alt="Logo BPS Kabupaten Kuantan Singingi"
                className="h-full w-full object-contain"
              />
            </div>

            <p
              className="mt-5 text-xl font-extrabold tracking-wide sm:text-2xl"
              style={{ color: 'var(--ink-primary)' }}
            >
              {BPS_INFO.appName}
            </p>
            <p
              className="mt-1 text-xs font-semibold sm:text-[13px]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {BPS_INFO.appFullName}
            </p>
            <p className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              {BPS_INFO.satkerFull}
            </p>

            {/* Sleek minimal soft-blue shimmer loading bar */}
            <div
              className="mt-4 h-1 w-28 overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bps-blue-soft)' }}
              aria-hidden="true"
            >
              <div
                className="splash-progress-bar h-full w-1/2 rounded-full"
                style={{ background: 'var(--accent-gradient)' }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
