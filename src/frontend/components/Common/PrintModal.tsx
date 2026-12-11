'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, FileCheck2, FileDown, Pencil, Printer, RotateCcw, X } from 'lucide-react'

interface PrintModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  onDownloadWord?: () => void | Promise<void>
  downloadingWord?: boolean
  wordButtonLabel?: string
  inlineEditor?: ReactNode
  /** Khusus Admin: izinkan edit teks langsung pada kertas surat A4 sebelum cetak PDF */
  canEditContent?: boolean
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
  canEditContent = false,
  children,
}: PrintModalProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [hasDirectEdits, setHasDirectEdits] = useState(false)
  const [resetKey, setResetKey] = useState(0)

  // Reset edit session whenever modal opens or closes
  useEffect(() => {
    if (!open) {
      setIsEditing(false)
      setHasDirectEdits(false)
    }
  }, [open])

  const triggerSafePrint = () => {
    if (typeof document !== 'undefined') {
      const active = document.activeElement as HTMLElement | null
      active?.blur()
    }
    window.setTimeout(() => {
      window.print()
    }, 30)
  }

  useEffect(() => {
    if (!open) return
    document.body.classList.add('printing-document')
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditing) {
          setIsEditing(false)
          return
        }
        onClose()
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        triggerSafePrint()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.classList.remove('printing-document')
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, isEditing, onClose])

  if (!open || typeof document === 'undefined') return null

  const handleResetEdits = () => {
    setResetKey((k) => k + 1)
    setHasDirectEdits(false)
  }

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
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    {title}
                  </p>
                  {canEditContent && hasDirectEdits && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bps-orange-soft)',
                        color: 'var(--bps-orange)',
                      }}
                    >
                      Diedit Langsung
                    </span>
                  )}
                </div>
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

              {canEditContent && hasDirectEdits && (
                <button
                  type="button"
                  onClick={handleResetEdits}
                  className="btn-secondary"
                  title="Kembalikan teks surat ke isi asli"
                >
                  <RotateCcw
                    className="h-4 w-4"
                    style={{ color: 'var(--bps-orange)' }}
                    aria-hidden="true"
                  />
                  <span>Reset</span>
                </button>
              )}

              {canEditContent && (
                <button
                  type="button"
                  onClick={() => setIsEditing((prev) => !prev)}
                  className="btn-secondary"
                  style={
                    isEditing
                      ? {
                          backgroundColor: 'var(--bps-blue-soft)',
                          color: 'var(--bps-blue)',
                          borderColor: 'var(--bps-blue)',
                        }
                      : undefined
                  }
                  title="Khusus Admin: klik untuk mengedit langsung teks mana saja di surat"
                >
                  {isEditing ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Selesai Edit</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="h-4 w-4" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
                      <span>Edit Isi Surat</span>
                    </>
                  )}
                </button>
              )}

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
              <button type="button" onClick={triggerSafePrint} className="btn-prominent">
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          {canEditContent && isEditing && (
            <div
              className="mt-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--bps-blue-soft)',
                color: 'var(--bps-blue)',
                border: '1px solid rgba(45, 110, 196, 0.25)',
              }}
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Mode Edit Langsung (Khusus Admin):</strong> Klik teks, nomor, tanggal, atau
                tabel mana saja di kertas surat untuk mengoreksi langsung — hasil edit otomatis ikut
                tercetak saat klik <strong>Cetak / Simpan PDF</strong>.
              </span>
            </div>
          )}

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
        <div
          key={resetKey}
          contentEditable={canEditContent && isEditing}
          suppressContentEditableWarning
          spellCheck={false}
          onInput={() => {
            if (canEditContent && isEditing) {
              setHasDirectEdits(true)
            }
          }}
          className={`mx-auto w-fit rounded-lg shadow-2xl print:w-full print:rounded-none print:shadow-none ${
            canEditContent && isEditing ? 'a4-editable-active' : ''
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
