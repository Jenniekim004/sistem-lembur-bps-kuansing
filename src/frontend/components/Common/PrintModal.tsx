'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  FileCheck2,
  FileDown,
  Maximize2,
  Minimize2,
  Pencil,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react'

const A4_PORTRAIT_WIDTH_PX = 794 // 210mm at 96dpi
const A4_LANDSCAPE_WIDTH_PX = 1123 // 297mm at 96dpi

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
  /** Gunakan orientasi A4 Landscape (mis. untuk Rekap Ceklis 31 Hari) */
  landscape?: boolean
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
  landscape = false,
  children,
}: PrintModalProps) {
  const targetPaperWidth = landscape ? A4_LANDSCAPE_WIDTH_PX : A4_PORTRAIT_WIDTH_PX
  const [isEditing, setIsEditing] = useState(false)
  const [hasDirectEdits, setHasDirectEdits] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [zoomMode, setZoomMode] = useState<'fit' | 'actual'>('fit')
  const [fitScale, setFitScale] = useState(1)
  const [paperHeight, setPaperHeight] = useState<number | null>(null)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const paperWrapRef = useRef<HTMLDivElement | null>(null)

  // Reset edit & zoom session whenever modal opens or closes
  useEffect(() => {
    if (!open) {
      setIsEditing(false)
      setHasDirectEdits(false)
      setZoomMode('fit')
    }
  }, [open])

  // Measure viewport & A4 paper size for crisp auto-fit preview on HP / tablet
  useEffect(() => {
    if (!open) return

    const updateMetrics = () => {
      const containerW = viewportRef.current?.clientWidth ?? window.innerWidth
      const availableW = Math.max(280, containerW - 24)
      const nextScale =
        availableW < targetPaperWidth ? Math.max(0.28, availableW / targetPaperWidth) : 1
      setFitScale(nextScale)

      if (paperWrapRef.current) {
        const measuredH = paperWrapRef.current.scrollHeight
        if (measuredH > 0) setPaperHeight(measuredH)
      }
    }

    updateMetrics()
    const raf = window.requestAnimationFrame(updateMetrics)
    const timer = window.setTimeout(updateMetrics, 180)

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateMetrics)
      if (viewportRef.current) ro.observe(viewportRef.current)
      if (paperWrapRef.current) ro.observe(paperWrapRef.current)
    }
    window.addEventListener('resize', updateMetrics)

    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      ro?.disconnect()
      window.removeEventListener('resize', updateMetrics)
    }
  }, [open, resetKey, isEditing, targetPaperWidth])

  const triggerSafePrint = () => {
    if (typeof document !== 'undefined') {
      const active = document.activeElement as HTMLElement | null
      active?.blur()

      // Kosongkan sementara judul tab agar browser tidak pernah mencetak judul SIJALUR di header kertas
      const originalTitle = document.title
      document.title = '\u00A0'
      const restoreTitle = () => {
        document.title = originalTitle
        window.removeEventListener('afterprint', restoreTitle)
      }
      window.addEventListener('afterprint', restoreTitle)

      window.setTimeout(() => {
        window.print()
        window.setTimeout(restoreTitle, 1500)
      }, 30)
      return
    }
    window.print()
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

  const isCompactScreen = fitScale < 0.99
  const effectiveScale = isCompactScreen && zoomMode === 'fit' ? fitScale : 1

  const content = (
    <div
      id="print-portal-root"
      className="animate-backdrop-in fixed inset-0 z-50 flex flex-col overflow-y-auto"
      style={{ backgroundColor: 'rgba(12, 18, 29, 0.74)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Cetak ${title}`}
    >
      {landscape && (
        <style>{`@media print { @page { size: A4 landscape; margin: 0mm; } }`}</style>
      )}
      {/* Floating Liquid Glass Print Action Toolbar — hidden completely on @media print */}
      <div className="no-print animate-modal-in sticky top-0 z-20 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
        <div className="liquid-glass-elevated mx-auto max-w-5xl rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9"
                  style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
                >
                  <FileCheck2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p
                      className="truncate text-xs font-semibold sm:text-sm"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {title}
                    </p>
                    {canEditContent && hasDirectEdits && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bps-orange-soft)',
                          color: 'var(--bps-orange)',
                        }}
                      >
                        Diedit
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] sm:text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    {subtitle ?? 'Format Kertas A4 Portrait • Siap Cetak / Simpan PDF'}
                  </p>
                </div>
              </div>

              {/* Quick close X button on mobile top-right */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pratinjau cetak"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:hidden"
                style={{
                  backgroundColor: 'var(--surface-solid)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--separator-strong)',
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button type="button" onClick={onClose} className="btn-secondary hidden sm:inline-flex">
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Tutup</span>
              </button>

              {isCompactScreen && (
                <button
                  type="button"
                  onClick={() => setZoomMode((m) => (m === 'fit' ? 'actual' : 'fit'))}
                  className="btn-secondary min-h-[38px] px-2.5 py-1.5 text-xs sm:min-h-[40px]"
                  title={zoomMode === 'fit' ? 'Perbesar ke 100% ukuran A4' : 'Sesuaikan lebar layar HP'}
                >
                  {zoomMode === 'fit' ? (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>100%</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pas Layar</span>
                    </>
                  )}
                </button>
              )}

              {canEditContent && hasDirectEdits && (
                <button
                  type="button"
                  onClick={handleResetEdits}
                  className="btn-secondary min-h-[38px] px-2.5 py-1.5 text-xs sm:min-h-[40px] sm:px-3.5 sm:text-sm"
                  title="Kembalikan teks surat ke isi asli"
                >
                  <RotateCcw
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                    style={{ color: 'var(--bps-orange)' }}
                    aria-hidden="true"
                  />
                  <span>Reset</span>
                </button>
              )}

              {canEditContent && (
                <button
                  type="button"
                  onClick={() =>
                    setIsEditing((prev) => {
                      const next = !prev
                      if (next && isCompactScreen) setZoomMode('actual')
                      return next
                    })
                  }
                  className="btn-secondary min-h-[38px] px-2.5 py-1.5 text-xs sm:min-h-[40px] sm:px-3.5 sm:text-sm"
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
                      <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                      <span>Selesai</span>
                    </>
                  ) : (
                    <>
                      <Pencil
                        className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                        style={{ color: 'var(--bps-blue)' }}
                        aria-hidden="true"
                      />
                      <span>Edit Surat</span>
                    </>
                  )}
                </button>
              )}

              {onDownloadWord && (
                <button
                  type="button"
                  disabled={downloadingWord}
                  onClick={onDownloadWord}
                  className="btn-secondary min-h-[38px] px-2.5 py-1.5 text-xs sm:min-h-[40px] sm:px-3.5 sm:text-sm"
                >
                  <FileDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span>{downloadingWord ? 'Menyiapkan...' : wordButtonLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={triggerSafePrint}
                className="btn-prominent ml-auto min-h-[38px] flex-1 px-3 py-1.5 text-xs sm:ml-0 sm:min-h-[40px] sm:flex-none sm:px-4 sm:text-sm"
              >
                <Printer className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                <span>Cetak PDF</span>
              </button>
            </div>
          </div>

          {canEditContent && isEditing && (
            <div
              className="mt-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed sm:text-xs"
              style={{
                backgroundColor: 'var(--bps-blue-soft)',
                color: 'var(--bps-blue)',
                border: '1px solid rgba(45, 110, 196, 0.25)',
              }}
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Mode Edit Langsung (Khusus Admin):</strong> Ketuk teks, nomor, tanggal, atau
                tabel mana saja di surat untuk mengoreksi langsung — otomatis ikut tercetak saat
                klik <strong>Cetak PDF</strong>.
              </span>
            </div>
          )}

          {inlineEditor && (
            <div
              className="mt-2.5 flex flex-col gap-2.5 pt-2.5 sm:mt-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:pt-3"
              style={{ borderTop: '1px solid var(--separator)' }}
            >
              {inlineEditor}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable A4 Paper Preview Area — auto-fits cleanly on HP, 100% exact on print */}
      <div
        ref={viewportRef}
        className="flex-1 overflow-x-auto px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6"
      >
        <div
          className="print-zoom-outer mx-auto"
          style={
            effectiveScale < 1
              ? {
                  width: `${Math.round(targetPaperWidth * effectiveScale)}px`,
                  height: paperHeight ? `${Math.ceil(paperHeight * effectiveScale)}px` : undefined,
                  overflow: 'hidden',
                }
              : { width: 'fit-content' }
          }
        >
          <div
            ref={paperWrapRef}
            key={resetKey}
            contentEditable={canEditContent && isEditing}
            suppressContentEditableWarning
            spellCheck={false}
            onInput={() => {
              if (canEditContent && isEditing) {
                setHasDirectEdits(true)
              }
            }}
            className={`print-zoom-inner w-fit origin-top-left rounded-lg shadow-2xl print:w-full print:rounded-none print:shadow-none ${
              canEditContent && isEditing ? 'a4-editable-active' : ''
            }`}
            style={
              effectiveScale < 1
                ? { transform: `scale(${effectiveScale})` }
                : undefined
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
