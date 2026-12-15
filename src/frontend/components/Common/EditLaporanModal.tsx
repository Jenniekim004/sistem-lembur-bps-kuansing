'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Camera,
  Coffee,
  FileSpreadsheet,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  BPS_INFO,
  BREAK_END_MINUTES,
  BREAK_START_MINUTES,
  MIN_DOCUMENTATION_PHOTOS,
} from '@shared/constants'
import { downloadLaporanLemburExcel } from '@backend/exporters/excelExport'
import {
  calculateOvertime,
  calculateSlotEffectiveMinutes,
  formatHoursExcelStyle,
  generateHourlySlotsFromRange,
  minutesToHHMM,
  parseKegiatanSlots,
  parseTimeToMinutes,
  serializeKegiatanSlots,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { KepegawaianBadge } from '@frontend/components/Common/StatusBadge'
import { TimePicker24 } from '@frontend/components/Common/TimePicker24'
import type { KepalaBpsInfo, LaporanKegiatanSlot, LaporanLembur } from '@shared/types'

interface EditLaporanModalProps {
  laporan: LaporanLembur | null
  kepalaBps: KepalaBpsInfo
  isLiveSupabase: boolean
  onClose: () => void
  onSaved: (updated: LaporanLembur) => Promise<void> | void
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

function hydrateInitialSlots(lap: LaporanLembur): LaporanKegiatanSlot[] {
  if (lap.rincian_kegiatan && lap.rincian_kegiatan.length > 0) {
    return lap.rincian_kegiatan.map((s, idx) => ({
      ...s,
      id: s.id || `edit-slot-${idx + 1}`,
    }))
  }
  const parsed = parseKegiatanSlots(lap.uraian_kegiatan, lap.output_dicapai)
  if (parsed.length > 0) return parsed
  return [
    {
      id: `edit-slot-single-${lap.id}`,
      jam_mulai: lap.jam_datang || '09:00',
      jam_selesai: lap.jam_pulang || '10:00',
      uraian: lap.uraian_kegiatan || '',
      output: lap.output_dicapai || '',
    },
  ]
}

/**
 * Modal Edit Laporan Hasil Lembur untuk Pegawai (PNS & PPPK) maupun Admin.
 * Perubahan tersimpan langsung ke Supabase sehingga Excel (.xlsx), PDF A4, Arsip,
 * dan SPTPL otomatis mengikuti data terbaru.
 */
export function EditLaporanModal({
  laporan,
  kepalaBps,
  isLiveSupabase,
  onClose,
  onSaved,
  onNotify,
}: EditLaporanModalProps) {
  const [rendered, setRendered] = useState(Boolean(laporan))
  const [closing, setClosing] = useState(false)
  const [activeRecord, setActiveRecord] = useState<LaporanLembur | null>(laporan)

  const [tanggal, setTanggal] = useState('')
  const [jamDatang, setJamDatang] = useState('')
  const [jamPulang, setJamPulang] = useState('')
  const [kodeAkun, setKodeAkun] = useState<string>(BPS_INFO.defaultKodeAkun)
  const [slots, setSlots] = useState<LaporanKegiatanSlot[]>([])
  const [fotoUrls, setFotoUrls] = useState<string[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [savingMode, setSavingMode] = useState<'save' | 'excel' | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Open / close zoom transition management
  useEffect(() => {
    if (laporan) {
      setActiveRecord(laporan)
      setTanggal(laporan.tanggal)
      setJamDatang(laporan.jam_datang || '')
      setJamPulang(laporan.jam_pulang || '')
      setKodeAkun(laporan.kode_akun || BPS_INFO.defaultKodeAkun)
      setSlots(hydrateInitialSlots(laporan))
      setFotoUrls(laporan.foto_urls || [])
      setRendered(true)
      setClosing(false)
      return
    }
    if (!rendered) return
    setClosing(true)
    const timer = window.setTimeout(() => {
      setRendered(false)
      setClosing(false)
      setActiveRecord(null)
    }, 240)
    return () => window.clearTimeout(timer)
  }, [laporan, rendered])

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!laporan) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingMode) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [laporan, savingMode, onClose])

  const calculation = useMemo(
    () => calculateOvertime(jamDatang, jamPulang),
    [jamDatang, jamPulang]
  )

  const validFilledSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          calculateSlotEffectiveMinutes(s.jam_mulai, s.jam_selesai) > 0 &&
          s.uraian.trim().length > 0 &&
          s.output.trim().length > 0
      ),
    [slots]
  )

  const canSave =
    Boolean(activeRecord) &&
    tanggal.trim().length > 0 &&
    calculation.isValid &&
    kodeAkun.trim().length > 0 &&
    validFilledSlots.length > 0 &&
    fotoUrls.length >= MIN_DOCUMENTATION_PHOTOS &&
    !savingMode &&
    !uploadingPhoto

  const handleUpdateSlot = (id: string, patch: Partial<LaporanKegiatanSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  const handleAddSlot = () => {
    setSlots((prev) => {
      const last = prev[prev.length - 1]
      const lastEndMin = parseTimeToMinutes(last?.jam_selesai)
      const datangMin = parseTimeToMinutes(jamDatang)
      const pulangMin = parseTimeToMinutes(jamPulang)

      let nextStart = lastEndMin ?? datangMin ?? 9 * 60
      if (nextStart >= BREAK_START_MINUTES && nextStart < BREAK_END_MINUTES) {
        nextStart = BREAK_END_MINUTES
      }
      let nextEnd = nextStart + 60
      if (nextStart < BREAK_START_MINUTES && nextEnd > BREAK_START_MINUTES) {
        nextEnd = BREAK_START_MINUTES
      }
      if (pulangMin !== null && pulangMin > nextStart && nextEnd > pulangMin) {
        nextEnd = pulangMin
      }
      nextEnd = Math.min(23 * 60 + 59, Math.max(nextStart + 30, nextEnd))

      return [
        ...prev,
        {
          id: `edit-slot-${Date.now()}-${prev.length + 1}`,
          jam_mulai: minutesToHHMM(nextStart),
          jam_selesai: minutesToHHMM(nextEnd),
          uraian: '',
          output: '',
        },
      ]
    })
  }

  const handleRemoveSlot = (id: string) => {
    setSlots((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.id !== id)))
  }

  const handleAutoSplitHourly = () => {
    if (!jamDatang) {
      onNotify('info', 'Isi Jam Datang Dulu', 'Pilih Jam Datang untuk membagi slot otomatis.')
      return
    }
    const generated = generateHourlySlotsFromRange(jamDatang, jamPulang)
    setSlots((prev) =>
      generated.map((slot, idx) => {
        const existing =
          prev.find((p) => p.jam_mulai === slot.jam_mulai && p.jam_selesai === slot.jam_selesai) ??
          prev[idx]
        return {
          ...slot,
          uraian: existing?.uraian ?? '',
          output: existing?.output ?? '',
        }
      })
    )
  }

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0 || !activeRecord) return
    setUploadingPhoto(true)
    try {
      const uploaded: string[] = []
      for (const file of Array.from(files)) {
        const url = await repository.uploadDokumentasiFoto(file, activeRecord.nip_pegawai)
        uploaded.push(url)
      }
      setFotoUrls((prev) => [...prev, ...uploaded])
      onNotify(
        'success',
        `${uploaded.length} Foto Ditambahkan`,
        isLiveSupabase ? 'Tersimpan di Supabase Storage.' : 'Foto siap disimpan pada laporan.'
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengunggah Foto',
        err instanceof Error ? err.message : 'Periksa format dan ukuran gambar.'
      )
    } finally {
      setUploadingPhoto(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSave = async (downloadExcelAfter: boolean) => {
    if (!activeRecord || !canSave) return
    setSavingMode(downloadExcelAfter ? 'excel' : 'save')
    try {
      const serialized = serializeKegiatanSlots(validFilledSlots)
      const updated = await repository.updateLaporanLembur(activeRecord.id, {
        tanggal,
        jam_datang: jamDatang,
        jam_pulang: jamPulang,
        potongan_istirahat_menit: calculation.breakDeductionMinutes,
        durasi_menit: calculation.finalMinutes,
        jumlah_jam: calculation.finalHours,
        kode_akun: kodeAkun.trim(),
        uraian_kegiatan: serialized.uraian_kegiatan,
        output_dicapai: serialized.output_dicapai,
        rincian_kegiatan: validFilledSlots,
        foto_urls: fotoUrls,
        status: 'selesai',
      })

      await onSaved(updated)

      if (downloadExcelAfter) {
        const fileName = await downloadLaporanLemburExcel([updated], {
          embedUploadedPhotos: true,
          kepalaBps,
        })
        onNotify(
          'success',
          'Laporan Diperbarui & Excel Diunduh',
          `${fileName} sudah mengikuti perubahan terbaru Anda.`
        )
      } else {
        onNotify(
          'success',
          'Perubahan Laporan Tersimpan',
          `Data Excel, PDF, dan SPTPL untuk ${updated.nama_pegawai} otomatis diperbarui.`
        )
      }
      onClose()
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Perubahan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memperbarui laporan.'
      )
    } finally {
      setSavingMode(null)
    }
  }

  if (!rendered || !activeRecord || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={`no-print fixed inset-0 z-50 flex items-end justify-center p-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4 ${
        closing ? 'animate-backdrop-out pointer-events-none' : 'animate-backdrop-in'
      }`}
      style={{ backgroundColor: 'rgba(12, 18, 29, 0.54)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-laporan-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !savingMode) onClose()
      }}
    >
      <div
        className={`liquid-glass-elevated flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl ${
          closing ? 'animate-modal-out' : 'animate-modal-in'
        }`}
      >
        {/* Sticky Modal Header */}
        <div
          className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4"
          style={{ borderBottom: '1px solid var(--separator)' }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              <Pencil className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3
                  id="edit-laporan-title"
                  className="truncate text-sm font-bold sm:text-base"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  Edit Laporan &amp; Excel Lembur
                </h3>
                <KepegawaianBadge status={activeRecord.status_kepegawaian} />
              </div>
              <p className="truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {activeRecord.nama_pegawai} • NIP.{' '}
                <span className="font-mono-tabular">{activeRecord.nip_pegawai}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={onClose}
            aria-label="Tutup dialog edit laporan"
            className="btn-icon-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              color: 'var(--ink-secondary)',
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Form Content */}
        <div className="glass-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Tanggal + Jam Datang + Jam Pulang (24 Jam WIB) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-lap-tanggal"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Tanggal Lembur
              </label>
              <input
                id="edit-lap-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="input-hig"
              />
            </div>
            <div>
              <label
                htmlFor="edit-lap-datang"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Jam Datang (24 Jam)
              </label>
              <TimePicker24
                id="edit-lap-datang"
                value={jamDatang}
                onChange={setJamDatang}
                ariaLabel="Edit jam datang (24 jam)"
              />
            </div>
            <div>
              <label
                htmlFor="edit-lap-pulang"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Jam Pulang (24 Jam)
              </label>
              <TimePicker24
                id="edit-lap-pulang"
                value={jamPulang}
                onChange={setJamPulang}
                ariaLabel="Edit jam pulang (24 jam)"
              />
            </div>
          </div>

          {/* Live Calculated Duration Pill */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: calculation.isValid
                ? 'var(--bps-blue-soft)'
                : 'var(--bps-red-soft)',
              color: calculation.isValid ? 'var(--bps-blue)' : 'var(--bps-red)',
            }}
          >
            <span className="font-medium">
              {calculation.isValid ? calculation.explanation : calculation.errorMessage}
            </span>
            {calculation.isValid && (
              <span className="font-mono-tabular shrink-0 rounded-full bg-white/75 px-2.5 py-0.5 font-bold text-[#182538]">
                {calculation.formattedDuration}
              </span>
            )}
          </div>

          {/* Kode Akun */}
          <div>
            <label
              htmlFor="edit-lap-akun"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Kode Akun
            </label>
            <input
              id="edit-lap-akun"
              type="text"
              value={kodeAkun}
              onChange={(e) => setKodeAkun(e.target.value)}
              className="input-hig font-mono-tabular"
            />
          </div>

          {/* Rincian Kegiatan Per Jam */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Rincian Kegiatan Per Jam ({slots.length})
              </span>
              <button
                type="button"
                onClick={handleAutoSplitHourly}
                className="pill-btn inline-flex min-h-[32px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bps-blue-soft)',
                  color: 'var(--bps-blue)',
                  border: '1px solid rgba(45, 110, 196, 0.22)',
                }}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bagi Otomatis Per Jam</span>
              </button>
            </div>

            <div
              className="space-y-2.5 rounded-2xl p-3"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
              }}
            >
              {slots.map((slot, idx) => {
                const prevSlot = idx > 0 ? slots[idx - 1] : null
                const prevEndMin = parseTimeToMinutes(prevSlot?.jam_selesai)
                const curStartMin = parseTimeToMinutes(slot.jam_mulai)
                const showIshomaDivider =
                  prevEndMin !== null &&
                  curStartMin !== null &&
                  prevEndMin <= BREAK_START_MINUTES &&
                  curStartMin >= BREAK_END_MINUTES
                const effMin = calculateSlotEffectiveMinutes(slot.jam_mulai, slot.jam_selesai)
                const effHours = Math.round((effMin / 60) * 10) / 10

                return (
                  <div key={slot.id} className="space-y-2.5">
                    {showIshomaDivider && (
                      <div
                        className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium italic"
                        style={{
                          backgroundColor: 'var(--bps-orange-soft)',
                          color: 'var(--bps-orange)',
                        }}
                      >
                        <Coffee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>12.00 – 13.00 • ISHOMA</span>
                      </div>
                    )}

                    <div className="pegawai-row-card space-y-2.5 rounded-2xl p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex h-6 items-center justify-center rounded-lg px-2 text-[11px] font-bold"
                            style={{
                              backgroundColor: 'var(--bps-blue-soft)',
                              color: 'var(--bps-blue)',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <TimePicker24
                            compact
                            value={slot.jam_mulai}
                            onChange={(val) => handleUpdateSlot(slot.id, { jam_mulai: val })}
                            ariaLabel={`Jam mulai slot ${idx + 1}`}
                          />
                          <span className="text-xs font-semibold" style={{ color: 'var(--ink-tertiary)' }}>
                            –
                          </span>
                          <TimePicker24
                            compact
                            value={slot.jam_selesai}
                            onChange={(val) => handleUpdateSlot(slot.id, { jam_selesai: val })}
                            ariaLabel={`Jam selesai slot ${idx + 1}`}
                          />
                          <span
                            className="font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor:
                                effMin > 0 ? 'var(--bps-green-soft)' : 'var(--bps-red-soft)',
                              color: effMin > 0 ? 'var(--bps-green)' : 'var(--bps-red)',
                            }}
                          >
                            {effMin > 0 ? formatHoursExcelStyle(effHours) : 'Jam tidak valid'}
                          </span>
                        </div>

                        {slots.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(slot.id)}
                            aria-label={`Hapus slot ${idx + 1}`}
                            className="btn-icon-danger flex h-8 w-8 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor: 'var(--surface-secondary)',
                              color: 'var(--bps-red)',
                              border: '1px solid var(--separator)',
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`edit-uraian-${slot.id}`}
                            className="mb-1 block text-[11px] font-semibold"
                            style={{ color: 'var(--ink-secondary)' }}
                          >
                            Uraian Kegiatan
                          </label>
                          <textarea
                            id={`edit-uraian-${slot.id}`}
                            rows={2}
                            value={slot.uraian}
                            onChange={(e) => handleUpdateSlot(slot.id, { uraian: e.target.value })}
                            placeholder="Kegiatan yang dikerjakan..."
                            className="input-hig min-h-[60px] resize-y sm:text-xs"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-output-${slot.id}`}
                            className="mb-1 block text-[11px] font-semibold"
                            style={{ color: 'var(--ink-secondary)' }}
                          >
                            Output yang Dicapai
                          </label>
                          <textarea
                            id={`edit-output-${slot.id}`}
                            rows={2}
                            value={slot.output}
                            onChange={(e) => handleUpdateSlot(slot.id, { output: e.target.value })}
                            placeholder="Hasil / output yang dicapai..."
                            className="input-hig min-h-[60px] resize-y sm:text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}

              <button
                type="button"
                onClick={handleAddSlot}
                className="pill-btn flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed py-2.5 text-xs font-semibold hover:bg-[var(--surface-hover)]"
                style={{
                  borderColor: 'var(--separator-strong)',
                  color: 'var(--bps-blue)',
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Slot Jam</span>
              </button>
            </div>
          </div>

          {/* Foto Dokumentasi */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Foto Dokumentasi
              </span>
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor:
                      fotoUrls.length >= MIN_DOCUMENTATION_PHOTOS
                        ? 'var(--bps-green-soft)'
                        : 'var(--bps-orange-soft)',
                    color:
                      fotoUrls.length >= MIN_DOCUMENTATION_PHOTOS
                        ? 'var(--bps-green)'
                        : 'var(--bps-orange)',
                  }}
                >
                  {fotoUrls.length} / {MIN_DOCUMENTATION_PHOTOS} foto
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="pill-btn inline-flex min-h-[32px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bps-blue-soft)',
                    color: 'var(--bps-blue)',
                  }}
                >
                  {uploadingPhoto ? (
                    <Upload className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{uploadingPhoto ? 'Mengunggah...' : '+ Tambah Foto'}</span>
                </button>
              </div>
            </div>

            {fotoUrls.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {fotoUrls.map((url, idx) => (
                  <div
                    key={`${url.slice(0, 24)}-${idx}`}
                    className="overflow-hidden rounded-xl"
                    style={{
                      backgroundColor: 'var(--surface-solid)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <img
                      src={url}
                      alt={`Dokumentasi ${idx + 1}`}
                      className="h-24 w-full object-cover"
                    />
                    <div className="flex items-center justify-between px-2 py-1 text-[11px]">
                      <span style={{ color: 'var(--ink-secondary)' }}>Foto {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => setFotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Hapus foto ${idx + 1}`}
                        className="btn-icon-danger flex h-6 w-6 items-center justify-center rounded-md"
                        style={{ color: 'var(--bps-red)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p
                className="rounded-xl p-3 text-center text-xs"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  color: 'var(--bps-orange)',
                }}
              >
                Unggah minimal {MIN_DOCUMENTATION_PHOTOS} foto dokumentasi untuk menyimpan.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div
          className="flex flex-col-reverse gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6"
          style={{ borderTop: '1px solid var(--separator)' }}
        >
          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={onClose}
            className="btn-secondary w-full sm:w-auto"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => void handleSave(false)}
            className="btn-secondary w-full sm:w-auto"
            style={{ color: 'var(--bps-green)' }}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{savingMode === 'save' ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => void handleSave(true)}
            className="btn-prominent w-full sm:w-auto"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>
              {savingMode === 'excel' ? 'Menyimpan & Ekspor...' : 'Simpan & Unduh Excel'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
