'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X, FileCheck2, FileDown } from 'lucide-react'

interface PrintModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  onDownloadWord?: () => void | Promise<void>
  downloadingWord?: boolean
  wordButtonLabel?: string
  inlineEditor?: ReactNode
  children: ReactNode
}

export function PrintModal({
  open,
  title,
  subtitle,
  onClose,
  onDownloadWord,
  downloadingWord = false,
  wordButtonLabel = 'Unduh Word (.docx)',
  inlineEditor,
  children,
}: PrintModalProps) {
  useEffect(() => {
    if (!open) return
    document.body.classList.add('printing-document')
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        window.print()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.classList.remove('printing-document')
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  const content = (
    <div
      id="print-portal-root"
      className="animate-backdrop-in fixed inset-0 z-50 flex flex-col overflow-y-auto"
      style={{ backgroundColor: 'rgba(12, 18, 29, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Cetak ${title}`}
    >
      {/* Floating Liquid Glass Print Action Toolbar — hidden completely on @media print */}
      <div className="no-print animate-modal-in sticky top-0 z-20 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="liquid-glass-elevated mx-auto max-w-5xl rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
              >
                <FileCheck2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  {title}
                </p>
                <p className="truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  {subtitle ?? 'Format Kertas A4 Portrait • Siap Cetak / Simpan sebagai PDF'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Tutup</span>
              </button>
              {onDownloadWord && (
                <button
                  type="button"
                  disabled={downloadingWord}
                  onClick={onDownloadWord}
                  className="btn-secondary"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  <span>{downloadingWord ? 'Menyiapkan Word...' : wordButtonLabel}</span>
                </button>
              )}
              <button type="button" onClick={() => window.print()} className="btn-prominent">
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          {inlineEditor && (
            <div
              className="mt-3 flex flex-wrap items-center gap-3 pt-3"
              style={{ borderTop: '1px solid var(--separator)' }}
            >
              {inlineEditor}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable A4 Paper Preview Area */}
      <div className="flex-1 overflow-x-auto px-3 py-6 sm:px-6">
        <div className="mx-auto w-fit rounded-lg shadow-2xl print:w-full print:rounded-none print:shadow-none">
          {children}
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
