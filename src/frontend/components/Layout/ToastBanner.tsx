'use client'

import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'
import type { ToastMessage } from '@shared/types'

interface ToastBannerProps {
  toasts: ToastMessage[]
  onDismiss: (id: string) => void
}

export function ToastBanner({ toasts, onDismiss }: ToastBannerProps) {
  if (toasts.length === 0) return null

  return (
    <div
      className="no-print pointer-events-none fixed left-3 right-3 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-50 mx-auto flex max-w-sm flex-col gap-2.5 sm:left-auto sm:right-4 sm:mx-0 sm:w-[calc(100%-2rem)] sm:top-20"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const accentColor =
          toast.type === 'success'
            ? 'var(--bps-green)'
            : toast.type === 'error'
              ? 'var(--bps-red)'
              : 'var(--bps-blue)'
        const softBg =
          toast.type === 'success'
            ? 'var(--bps-green-soft)'
            : toast.type === 'error'
              ? 'var(--bps-red-soft)'
              : 'var(--bps-blue-soft)'

        return (
          <div
            key={toast.id}
            className={`liquid-glass-elevated relative overflow-hidden rounded-2xl p-3.5 ${
              toast.exiting
                ? 'animate-toast-out pointer-events-none'
                : 'animate-toast-in pointer-events-auto'
            }`}
            role="status"
          >
            <div className="flex items-start gap-3">
              <div
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: softBg, color: accentColor }}
              >
                {toast.type === 'success' && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                {toast.type === 'error' && <AlertCircle className="h-4 w-4" aria-hidden="true" />}
                {toast.type === 'info' && <Info className="h-4 w-4" aria-hidden="true" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--ink-primary)' }}>
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 hover:scale-105 hover:bg-[var(--surface-hover)] active:scale-95"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Ultra-subtle luminous countdown strip */}
            {!toast.exiting && (
              <div
                className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] opacity-55"
                aria-hidden="true"
              >
                <div
                  className="animate-toast-progress h-full w-full"
                  style={{ backgroundColor: accentColor }}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
