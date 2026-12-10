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
      className="no-print pointer-events-none fixed right-4 top-20 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:top-20"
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
            className="liquid-glass-elevated animate-toast-in pointer-events-auto flex items-start gap-3 rounded-2xl p-3.5"
            role="status"
          >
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
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
