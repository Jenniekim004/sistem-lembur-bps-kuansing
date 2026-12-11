'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  FileSpreadsheet,
  ListChecks,
  LogIn,
  LogOut,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  SlidersHorizontal,
  Info,
  Sparkles,
} from 'lucide-react'
import {
  BPS_INFO,
  BREAK_END_MINUTES,
  BREAK_START_MINUTES,
  MAX_OVERTIME_HOURS,
  MIN_DOCUMENTATION_PHOTOS,
} from '@shared/constants'
import { downloadLaporanLemburExcel } from '@backend/exporters/excelExport'
import {
  calculateOvertime,
  calculateSlotEffectiveMinutes,
  formatHariTanggalIndonesia,
  formatHoursExcelStyle,
  formatMinutesShort,
  generateHourlySlotsFromRange,
  getCurrentTimeHHMM,
  getCurrentTimeHHMMSS,
  getTodayIsoDate,
  isWeekendDate,
  minutesToHHMM,
  normalizeNip,
  parseTimeToMinutes,
  serializeKegiatanSlots,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { KepegawaianBadge, LaporanStatusBadge } from '@frontend/components/Common/StatusBadge'
import { GlassSelect, type GlassSelectOption } from '@frontend/components/Common/GlassSelect'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { LaporanLemburPrint } from '@frontend/components/PrintTemplates/LaporanLemburPrint'
import type {
  KepalaBpsInfo,
  LaporanKegiatanSlot,
  LaporanLembur,
  Pegawai,
} from '@shared/types'

const VERIFIED_PEGAWAI_KEY = 'bps_lembur_verified_pegawai_id'

interface AttendanceModuleProps {
  loggedInPegawai: Pegawai | null
  pegawaiList: Pegawai[]
  laporanList: LaporanLembur[]
  kepalaBps: KepalaBpsInfo
  isLiveSupabase: boolean
  isAdmin?: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

export function AttendanceModule({
  loggedInPegawai,
  pegawaiList,
  laporanList,
  kepalaBps,
  isLiveSupabase,
  isAdmin = false,
  onRefresh,
  onNotify,
}: AttendanceModuleProps) {
  const [nowClock, setNowClock] = useState(() => getCurrentTimeHHMMSS())
  const [selectedPegawaiId, setSelectedPegawaiId] = useState<string>(() => {
    if (loggedInPegawai) return loggedInPegawai.id
    if (typeof window === 'undefined') return ''
    try {
      return sessionStorage.getItem(VERIFIED_PEGAWAI_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [nipInput, setNipInput] = useState('')
  const [verifiedPegawai, setVerifiedPegawai] = useState<Pegawai | null>(loggedInPegawai)
  const [nipError, setNipError] = useState<string | null>(null)
  const [exportingExcelId, setExportingExcelId] = useState<string | null>(null)

  // Attendance & Report form states
  const [tanggal, setTanggal] = useState(() => getTodayIsoDate())
  const [activeLaporanId, setActiveLaporanId] = useState<string | null>(null)
  const [jamDatang, setJamDatang] = useState<string>('')
  const [jamPulang, setJamPulang] = useState<string>('')
  const [showManualTime, setShowManualTime] = useState(false)
  const [kodeAkun, setKodeAkun] = useState<string>(BPS_INFO.defaultKodeAkun)
  const [activityMode, setActivityMode] = useState<'per_jam' | 'ringkas'>('per_jam')
  const [kegiatanSlots, setKegiatanSlots] = useState<LaporanKegiatanSlot[]>([
    { id: 'slot-init-1', jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
  ])
  const [uraianKegiatan, setUraianKegiatan] = useState('')
  const [outputDicapai, setOutputDicapai] = useState('')
  const [fotoUrls, setFotoUrls] = useState<string[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastSavedLaporan, setLastSavedLaporan] = useState<LaporanLembur | null>(null)
  const [printLaporan, setPrintLaporan] = useState<LaporanLembur | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Live WIB Clock ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(getCurrentTimeHHMMSS())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  // Sync loggedInPegawai automatically when employee logged in via LoginPortal
  useEffect(() => {
    if (loggedInPegawai) {
      setVerifiedPegawai(loggedInPegawai)
      setSelectedPegawaiId(loggedInPegawai.id)
      return
    }
    if (!verifiedPegawai && selectedPegawaiId && pegawaiList.length > 0) {
      const savedId = sessionStorage.getItem(VERIFIED_PEGAWAI_KEY)
      if (savedId && savedId === selectedPegawaiId) {
        const found = pegawaiList.find((p) => p.id === savedId)
        if (found) setVerifiedPegawai(found)
      }
    }
  }, [loggedInPegawai, pegawaiList, selectedPegawaiId, verifiedPegawai])

  const handleExportSingleExcel = async (lap: LaporanLembur) => {
    setExportingExcelId(lap.id)
    try {
      const fileName = await downloadLaporanLemburExcel([lap], {
        embedUploadedPhotos: true,
        kepalaBps,
      })
      onNotify('success', 'Excel Laporan Lembur Diunduh', fileName)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengekspor Excel',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat berkas .xlsx.'
      )
    } finally {
      setExportingExcelId(null)
    }
  }

  // Load any in-progress ('berlangsung') attendance record for verifiedPegawai + tanggal
  useEffect(() => {
    if (!verifiedPegawai) return
    const existing = laporanList.find(
      (l) =>
        l.pegawai_id === verifiedPegawai.id &&
        l.tanggal === tanggal &&
        l.status === 'berlangsung'
    )
    if (existing) {
      setActiveLaporanId(existing.id)
      setJamDatang(existing.jam_datang)
      setJamPulang(existing.jam_pulang ?? '')
      setKodeAkun(existing.kode_akun || BPS_INFO.defaultKodeAkun)
      if (existing.rincian_kegiatan && existing.rincian_kegiatan.length > 0) {
        setActivityMode('per_jam')
        setKegiatanSlots(existing.rincian_kegiatan)
      } else {
        setUraianKegiatan(existing.uraian_kegiatan || '')
        setOutputDicapai(existing.output_dicapai || '')
      }
      setFotoUrls(existing.foto_urls || [])
    } else if (activeLaporanId) {
      // Switching dates when no open record exists for that date
      const activeRec = laporanList.find((l) => l.id === activeLaporanId)
      if (activeRec && activeRec.tanggal !== tanggal) {
        setActiveLaporanId(null)
        setJamDatang('')
        setJamPulang('')
        setUraianKegiatan('')
        setOutputDicapai('')
        setKegiatanSlots([
          { id: 'slot-reset-1', jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
        ])
        setFotoUrls([])
      }
    }
  }, [verifiedPegawai, tanggal, laporanList, activeLaporanId])

  const selectedPegawaiCandidate = useMemo(
    () => pegawaiList.find((p) => p.id === selectedPegawaiId) ?? null,
    [pegawaiList, selectedPegawaiId]
  )

  const pegawaiSelectOptions: GlassSelectOption[] = useMemo(
    () =>
      pegawaiList.map((p) => ({
        value: p.id,
        label: p.nama,
        subtitle: `${p.jabatan} • NIP. ${p.nip}`,
        badge: p.status_kepegawaian,
        badgeTone: p.status_kepegawaian === 'PNS' ? 'violet' : 'amber',
        meta: `Gol. ${p.golongan}`,
        searchText: `${p.nama} ${p.nip} ${p.jabatan} ${p.golongan} ${p.status_kepegawaian}`,
      })),
    [pegawaiList]
  )

  const calculation = useMemo(
    () => calculateOvertime(jamDatang, jamPulang),
    [jamDatang, jamPulang]
  )

  const myRecentReports = useMemo(() => {
    if (!verifiedPegawai) return []
    return laporanList.filter((l) => l.pegawai_id === verifiedPegawai.id).slice(0, 5)
  }, [laporanList, verifiedPegawai])

  const handleSelectPegawai = (id: string) => {
    setSelectedPegawaiId(id)
    setNipInput('')
    setNipError(null)
    setVerifiedPegawai(null)
    setActiveLaporanId(null)
    sessionStorage.removeItem(VERIFIED_PEGAWAI_KEY)
  }

  const handleNipChange = (value: string) => {
    setNipInput(value)
    setNipError(null)

    if (!selectedPegawaiCandidate) return
    const entered = normalizeNip(value)
    const expected = normalizeNip(selectedPegawaiCandidate.nip)

    if (entered.length === expected.length) {
      if (entered === expected) {
        setVerifiedPegawai(selectedPegawaiCandidate)
        sessionStorage.setItem(VERIFIED_PEGAWAI_KEY, selectedPegawaiCandidate.id)
        onNotify(
          'success',
          'Identitas Pegawai Terverifikasi',
          `${selectedPegawaiCandidate.nama} (${selectedPegawaiCandidate.status_kepegawaian})`
        )
      } else {
        setNipError('NIP tidak cocok dengan pegawai yang dipilih. Periksa kembali angka NIP Anda.')
      }
    }
  }

  const handleVerifySubmit = () => {
    if (!selectedPegawaiCandidate) {
      setNipError('Pilih nama pegawai terlebih dahulu.')
      return
    }
    const entered = normalizeNip(nipInput)
    const expected = normalizeNip(selectedPegawaiCandidate.nip)
    if (entered === expected) {
      setVerifiedPegawai(selectedPegawaiCandidate)
      sessionStorage.setItem(VERIFIED_PEGAWAI_KEY, selectedPegawaiCandidate.id)
      setNipError(null)
      onNotify(
        'success',
        'Identitas Pegawai Terverifikasi',
        `${selectedPegawaiCandidate.nama} (${selectedPegawaiCandidate.status_kepegawaian})`
      )
    } else {
      setNipError('NIP tidak cocok dengan data master pegawai. Pastikan 18 digit NIP sesuai.')
    }
  }

  const handleSwitchPegawai = () => {
    setVerifiedPegawai(null)
    setSelectedPegawaiId('')
    setNipInput('')
    setNipError(null)
    setActiveLaporanId(null)
    setJamDatang('')
    setJamPulang('')
    setUraianKegiatan('')
    setOutputDicapai('')
    setFotoUrls([])
    setLastSavedLaporan(null)
    sessionStorage.removeItem(VERIFIED_PEGAWAI_KEY)
  }

  const handleAbsenDatang = async () => {
    if (!verifiedPegawai) return
    const nowHHMM = getCurrentTimeHHMM()
    setJamDatang(nowHHMM)
    setSaving(true)
    try {
      if (activeLaporanId) {
        const calc = calculateOvertime(nowHHMM, jamPulang)
        await repository.updateLaporanLembur(activeLaporanId, {
          jam_datang: nowHHMM,
          potongan_istirahat_menit: calc.isValid ? calc.breakDeductionMinutes : 0,
          durasi_menit: calc.isValid ? calc.finalMinutes : 0,
          jumlah_jam: calc.isValid ? calc.finalHours : 0,
        })
      } else {
        const created = await repository.createLaporanLembur({
          pegawai_id: verifiedPegawai.id,
          nama_pegawai: verifiedPegawai.nama,
          nip_pegawai: verifiedPegawai.nip,
          golongan: verifiedPegawai.golongan,
          jabatan: verifiedPegawai.jabatan,
          status_kepegawaian: verifiedPegawai.status_kepegawaian,
          tanggal,
          jam_datang: nowHHMM,
          jam_pulang: null,
          potongan_istirahat_menit: 0,
          durasi_menit: 0,
          jumlah_jam: 0,
          kode_akun: kodeAkun.trim() || BPS_INFO.defaultKodeAkun,
          uraian_kegiatan: uraianKegiatan.trim(),
          output_dicapai: outputDicapai.trim(),
          foto_urls: fotoUrls,
          status: 'berlangsung',
        })
        setActiveLaporanId(created.id)
      }
      await onRefresh()
      onNotify(
        'success',
        'Absen Datang Tercatat',
        `Pukul ${nowHHMM} WIB pada ${formatHariTanggalIndonesia(tanggal)}.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mencatat Absen Datang',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleAbsenPulang = async () => {
    if (!verifiedPegawai) return
    if (!jamDatang) {
      onNotify('error', 'Belum Absen Datang', 'Silakan klik Absen Datang terlebih dahulu.')
      return
    }
    const nowHHMM = getCurrentTimeHHMM()
    const calc = calculateOvertime(jamDatang, nowHHMM)
    setJamPulang(nowHHMM)

    if (!calc.isValid) {
      setShowManualTime(true)
      onNotify(
        'info',
        'Jam Pulang Sama/Lebih Awal dari Jam Datang',
        'Anda dapat menyesuaikan jam secara manual di bawah jika diperlukan.'
      )
      return
    }

    if (activeLaporanId) {
      setSaving(true)
      try {
        await repository.updateLaporanLembur(activeLaporanId, {
          jam_pulang: nowHHMM,
          potongan_istirahat_menit: calc.breakDeductionMinutes,
          durasi_menit: calc.finalMinutes,
          jumlah_jam: calc.finalHours,
        })
        await onRefresh()
      } catch (err) {
        onNotify(
          'error',
          'Gagal Memperbarui Jam Pulang',
          err instanceof Error ? err.message : 'Terjadi kesalahan.'
        )
      } finally {
        setSaving(false)
      }
    }

    onNotify(
      'success',
      'Absen Pulang Tercatat',
      `Durasi bersih terhitung ${calc.formattedDuration}. Lengkapi uraian & minimal 2 foto untuk menyelesaikan laporan.`
    )
  }

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0 || !verifiedPegawai) return

    setUploadingPhoto(true)
    try {
      const uploaded: string[] = []
      for (const file of Array.from(files)) {
        const url = await repository.uploadDokumentasiFoto(file, verifiedPegawai.nip)
        uploaded.push(url)
      }
      setFotoUrls((prev) => [...prev, ...uploaded])
      onNotify(
        'success',
        `${uploaded.length} Foto Dokumentasi Diunggah`,
        isLiveSupabase
          ? 'Tersimpan di Supabase Storage (dokumentasi-lembur).'
          : 'Foto terkompresi siap dilampirkan pada laporan.'
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengunggah Foto',
        err instanceof Error ? err.message : 'Periksa format dan ukuran berkas.'
      )
    } finally {
      setUploadingPhoto(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleRemovePhoto = (index: number) => {
    setFotoUrls((prev) => prev.filter((_, i) => i !== index))
  }

  const handleUpdateSlot = (id: string, patch: Partial<LaporanKegiatanSlot>) => {
    setKegiatanSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  const handleAddSlot = () => {
    setKegiatanSlots((prev) => {
      const last = prev[prev.length - 1]
      const lastEndMin = parseTimeToMinutes(last?.jam_selesai)
      const datangMin = parseTimeToMinutes(jamDatang)
      const pulangMin = parseTimeToMinutes(jamPulang)

      let nextStart = lastEndMin ?? datangMin ?? 9 * 60
      // Automatically jump past ISHOMA 12:00 - 13:00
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
          id: `slot-${Date.now()}-${prev.length + 1}`,
          jam_mulai: minutesToHHMM(nextStart),
          jam_selesai: minutesToHHMM(nextEnd),
          uraian: '',
          output: '',
        },
      ]
    })
  }

  const handleRemoveSlot = (id: string) => {
    setKegiatanSlots((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.id !== id)))
  }

  const handleAutoSplitHourly = () => {
    if (!jamDatang) {
      onNotify(
        'info',
        'Catat Jam Datang Dulu',
        'Klik Absen Datang (atau isi jam manual) supaya slot jam bisa dibagi otomatis.'
      )
      return
    }
    const generated = generateHourlySlotsFromRange(jamDatang, jamPulang)
    setKegiatanSlots((prev) =>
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
    onNotify(
      'success',
      `${generated.length} Slot Jam Dibuat Otomatis`,
      jamPulang
        ? `Rentang ${jamDatang} – ${jamPulang} (otomatis melewati ISHOMA 12:00–13:00 bila melewati siang).`
        : `Slot awal dimulai dari ${jamDatang}. Anda bisa menambah slot jam berikutnya kapan saja.`
    )
  }

  const validFilledSlots = useMemo(
    () =>
      kegiatanSlots.filter(
        (s) =>
          calculateSlotEffectiveMinutes(s.jam_mulai, s.jam_selesai) > 0 &&
          s.uraian.trim().length > 0 &&
          s.output.trim().length > 0
      ),
    [kegiatanSlots]
  )

  const hasValidActivityContent =
    activityMode === 'per_jam'
      ? validFilledSlots.length > 0
      : uraianKegiatan.trim().length > 0 && outputDicapai.trim().length > 0

  const canSubmitReport =
    Boolean(verifiedPegawai) &&
    calculation.isValid &&
    kodeAkun.trim().length > 0 &&
    hasValidActivityContent &&
    fotoUrls.length >= MIN_DOCUMENTATION_PHOTOS &&
    !saving &&
    !uploadingPhoto

  const handleSubmitReport = async () => {
    if (!verifiedPegawai || !canSubmitReport) return
    setSaving(true)
    try {
      const serialized =
        activityMode === 'per_jam'
          ? serializeKegiatanSlots(validFilledSlots)
          : {
              uraian_kegiatan: uraianKegiatan.trim(),
              output_dicapai: outputDicapai.trim(),
            }

      const payload = {
        pegawai_id: verifiedPegawai.id,
        nama_pegawai: verifiedPegawai.nama,
        nip_pegawai: verifiedPegawai.nip,
        golongan: verifiedPegawai.golongan,
        jabatan: verifiedPegawai.jabatan,
        status_kepegawaian: verifiedPegawai.status_kepegawaian,
        tanggal,
        jam_datang: jamDatang,
        jam_pulang: jamPulang,
        potongan_istirahat_menit: calculation.breakDeductionMinutes,
        durasi_menit: calculation.finalMinutes,
        jumlah_jam: calculation.finalHours,
        kode_akun: kodeAkun.trim(),
        uraian_kegiatan: serialized.uraian_kegiatan,
        output_dicapai: serialized.output_dicapai,
        rincian_kegiatan: activityMode === 'per_jam' ? validFilledSlots : undefined,
        foto_urls: fotoUrls,
        status: 'selesai' as const,
      }

      const saved = activeLaporanId
        ? await repository.updateLaporanLembur(activeLaporanId, payload)
        : await repository.createLaporanLembur(payload)

      setLastSavedLaporan(saved)
      setActiveLaporanId(null)
      setJamDatang('')
      setJamPulang('')
      setUraianKegiatan('')
      setOutputDicapai('')
      setKegiatanSlots([
        { id: `slot-new-${Date.now()}`, jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
      ])
      setFotoUrls([])
      setShowManualTime(false)
      await onRefresh()

      onNotify(
        'success',
        'Laporan Hasil Lembur Tersimpan',
        activityMode === 'per_jam'
          ? `Durasi ${calculation.formattedDuration} (${validFilledSlots.length} slot kegiatan per jam) siap diekspor ke Excel & PDF.`
          : `Durasi ${calculation.formattedDuration} telah masuk ke Arsip Laporan Lembur.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Laporan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan ke database.'
      )
    } finally {
      setSaving(false)
    }
  }

  const progressPercent = calculation.isValid
    ? Math.min(100, Math.round((calculation.finalHours / MAX_OVERTIME_HOURS) * 100))
    : 0

  return (
    <div className="stagger-children space-y-5">
      {/* STEP 1: IDENTITAS & VERIFIKASI NIP */}
      <section className="surface-card rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: verifiedPegawai ? 'var(--bps-green-soft)' : 'var(--bps-blue-soft)',
                color: verifiedPegawai ? 'var(--bps-green)' : 'var(--bps-blue)',
              }}
            >
              {verifiedPegawai ? (
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {verifiedPegawai ? 'Pegawai Terverifikasi' : 'Pilih Pegawai & Verifikasi NIP'}
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                {verifiedPegawai
                  ? 'Identitas aktif untuk sesi absensi dan pelaporan lembur hari ini'
                  : 'Pilih nama dari daftar master pegawai lalu masukkan NIP Anda'}
              </p>
            </div>
          </div>

          {verifiedPegawai && !loggedInPegawai && (
            <button type="button" onClick={handleSwitchPegawai} className="btn-secondary">
              Ganti Pegawai
            </button>
          )}
        </div>

        {!verifiedPegawai ? (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="pegawai-select"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Nama Pegawai
              </label>
              <GlassSelect
                id="pegawai-select"
                value={selectedPegawaiId}
                options={pegawaiSelectOptions}
                searchable
                showInitials
                placeholder="Pilih nama pegawai BPS Kuantan Singingi"
                searchPlaceholder="Cari nama, NIP, atau jabatan..."
                ariaLabel="Nama pegawai"
                onChange={handleSelectPegawai}
              />
            </div>

            <div>
              <label
                htmlFor="nip-verify"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Verifikasi NIP (18 Digit)
              </label>
              <div className="flex gap-2">
                <input
                  id="nip-verify"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={!selectedPegawaiCandidate}
                  value={nipInput}
                  onChange={(e) => handleNipChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleVerifySubmit()
                  }}
                  placeholder={
                    selectedPegawaiCandidate
                      ? 'Ketik NIP Anda (dengan atau tanpa spasi)'
                      : 'Pilih nama pegawai terlebih dahulu'
                  }
                  className="input-hig font-mono-tabular"
                />
                <button
                  type="button"
                  disabled={!selectedPegawaiCandidate || nipInput.trim().length < 8}
                  onClick={handleVerifySubmit}
                  className="btn-prominent shrink-0"
                >
                  Verifikasi
                </button>
              </div>
              {nipError && (
                <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--bps-red)' }}>
                  {nipError}
                </p>
              )}
              {selectedPegawaiCandidate && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span style={{ color: 'var(--ink-tertiary)' }}>
                    Lupa NIP?{' '}
                    <code className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      {selectedPegawaiCandidate.nip}
                    </code>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleNipChange(selectedPegawaiCandidate.nip)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors"
                    style={{
                      backgroundColor: 'var(--bps-blue-soft)',
                      color: 'var(--bps-blue)',
                    }}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Isi Otomatis
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              border: '1px solid var(--separator)',
            }}
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                  {verifiedPegawai.nama}
                </span>
                <KepegawaianBadge status={verifiedPegawai.status_kepegawaian} />
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--surface-primary)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--separator)',
                  }}
                >
                  Gol. {verifiedPegawai.golongan}
                </span>
              </div>
              <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-secondary)' }}>
                NIP. {verifiedPegawai.nip} &nbsp;•&nbsp; {verifiedPegawai.jabatan}
              </p>
            </div>
            {activeLaporanId && <LaporanStatusBadge status="berlangsung" />}
          </div>
        )}
      </section>

      {/* Banner Cetak Instan setelah laporan baru saja disimpan */}
      {lastSavedLaporan && (
        <div
          className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
          style={{ borderColor: 'var(--bps-green)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-green-soft)', color: 'var(--bps-green)' }}
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Laporan Hasil Lembur Berhasil Disimpan
              </p>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {formatHariTanggalIndonesia(lastSavedLaporan.tanggal)} • {lastSavedLaporan.jam_datang}–
                {lastSavedLaporan.jam_pulang} WIB ({lastSavedLaporan.jumlah_jam} Jam)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingExcelId === lastSavedLaporan.id}
              onClick={() => handleExportSingleExcel(lastSavedLaporan)}
              className="btn-secondary"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>
                {exportingExcelId === lastSavedLaporan.id ? 'Menyiapkan...' : 'Unduh Excel (.xlsx)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPrintLaporan(lastSavedLaporan)}
              className="btn-prominent"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Cetak Laporan PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* MAIN WORKFLOW: CHRONOMETER + REPORT FORM (Active once employee is verified) */}
      {verifiedPegawai && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT COLUMN (5 cols): SIGNATURE CHRONOMETER & AUTO-CALCULATOR */}
          <div className="space-y-5 lg:col-span-5">
            <section className="surface-card rounded-2xl p-5">
              {/* Live Institutional Chronometer Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    Waktu Saat Ini (WIB)
                  </span>
                  <div
                    className="font-mono-tabular mt-0.5 text-3xl font-bold tracking-tight"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {nowClock}
                  </div>
                </div>
                <div className="text-right">
                  <label
                    htmlFor="tanggal-lembur"
                    className="block text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    Tanggal Lembur
                  </label>
                  <input
                    id="tanggal-lembur"
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="input-hig mt-1 max-w-[165px] text-xs"
                  />
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span style={{ color: 'var(--ink-secondary)' }}>
                  {formatHariTanggalIndonesia(tanggal)}
                </span>
                {isWeekendDate(tanggal) && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--bps-orange-soft)',
                      color: 'var(--bps-orange)',
                    }}
                  >
                    Akhir Pekan (Sabtu/Minggu)
                  </span>
                )}
              </div>

              {/* Absen Datang & Absen Pulang Action Buttons */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAbsenDatang}
                  className="flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 font-semibold transition-all active:scale-[0.98]"
                  style={{
                    backgroundColor: jamDatang ? 'var(--bps-green-soft)' : 'var(--bps-blue)',
                    color: jamDatang ? 'var(--bps-green)' : '#FFFFFF',
                    border: jamDatang ? '1px solid var(--bps-green)' : '1px solid transparent',
                  }}
                >
                  <span className="flex items-center gap-1.5 text-sm">
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    Absen Datang
                  </span>
                  <span className="font-mono-tabular text-xs opacity-90">
                    {jamDatang ? `Tercatat ${jamDatang}` : 'Catat Jam Sekarang'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={saving || !jamDatang}
                  onClick={handleAbsenPulang}
                  className="flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    backgroundColor: jamPulang
                      ? 'var(--bps-blue-soft)'
                      : 'var(--surface-secondary)',
                    color: jamPulang ? 'var(--bps-blue)' : 'var(--ink-primary)',
                    border: jamPulang
                      ? '1px solid var(--bps-blue)'
                      : '1px solid var(--separator-strong)',
                  }}
                >
                  <span className="flex items-center gap-1.5 text-sm">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Absen Pulang
                  </span>
                  <span className="font-mono-tabular text-xs opacity-90">
                    {jamPulang ? `Tercatat ${jamPulang}` : 'Catat Jam Pulang'}
                  </span>
                </button>
              </div>

              {/* Progressive Disclosure: Manual Time Adjustment */}
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setShowManualTime((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold transition-colors"
                  style={{ color: 'var(--bps-blue)' }}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {showManualTime
                      ? 'Sembunyikan input jam manual'
                      : 'Koreksi / masukkan jam datang & pulang manual'}
                  </span>
                </button>

                {showManualTime && (
                  <div
                    className="mt-2.5 space-y-3 rounded-xl p-3"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="manual-datang"
                          className="mb-1 block text-xs font-medium"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Jam Datang
                        </label>
                        <input
                          id="manual-datang"
                          type="time"
                          value={jamDatang}
                          onChange={(e) => setJamDatang(e.target.value)}
                          className="input-hig font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manual-pulang"
                          className="mb-1 block text-xs font-medium"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Jam Pulang
                        </label>
                        <input
                          id="manual-pulang"
                          type="time"
                          value={jamPulang}
                          onChange={(e) => setJamPulang(e.target.value)}
                          className="input-hig font-mono-tabular"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Real-time Overtime Calculation Gauge */}
              <div
                className="mt-5 rounded-xl p-4"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  border: '1px solid var(--separator)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Perhitungan Lembur Bersih
                  </span>
                  <span
                    className="font-mono-tabular text-xl font-bold"
                    style={{
                      color: calculation.isValid ? 'var(--bps-blue)' : 'var(--ink-tertiary)',
                    }}
                  >
                    {calculation.isValid ? calculation.formattedDuration : '0 Jam'}
                  </span>
                </div>

                {/* 0–8 Hour Cap Bar */}
                <div
                  className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface-tertiary)' }}
                  role="progressbar"
                  aria-valuenow={calculation.finalHours}
                  aria-valuemin={0}
                  aria-valuemax={MAX_OVERTIME_HOURS}
                  aria-label="Durasi lembur terhadap batas maksimal 8 jam"
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPercent}%`,
                      backgroundColor: calculation.isCappedAtMax
                        ? 'var(--bps-orange)'
                        : 'var(--bps-blue)',
                    }}
                  />
                </div>
                <div
                  className="mt-1 flex justify-between text-[11px]"
                  style={{ color: 'var(--ink-tertiary)' }}
                >
                  <span>0 jam</span>
                  <span>Batas maksimal 8 jam/hari</span>
                </div>

                {calculation.isValid ? (
                  <dl
                    className="mt-3 space-y-1.5 pt-3 text-xs"
                    style={{ borderTop: '1px solid var(--separator)' }}
                  >
                    <div className="flex justify-between">
                      <dt style={{ color: 'var(--ink-secondary)' }}>Rentang Waktu</dt>
                      <dd className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                        {jamDatang} – {jamPulang} WIB ({formatMinutesShort(calculation.rawMinutes)})
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt style={{ color: 'var(--ink-secondary)' }}>Potongan Istirahat (12:00–13:00)</dt>
                      <dd
                        className="font-mono-tabular font-semibold"
                        style={{
                          color:
                            calculation.breakDeductionMinutes > 0
                              ? 'var(--bps-orange)'
                              : 'var(--bps-green)',
                        }}
                      >
                        {calculation.breakDeductionMinutes > 0
                          ? `−${formatMinutesShort(calculation.breakDeductionMinutes)}`
                          : '0 menit (Tidak dipotong)'}
                      </dd>
                    </div>
                    <p
                      className="pt-1 text-[11px] leading-relaxed"
                      style={{ color: 'var(--ink-tertiary)' }}
                    >
                      {calculation.explanation}
                    </p>
                  </dl>
                ) : (
                  <p
                    className="mt-2.5 text-xs"
                    style={{
                      color:
                        jamDatang && jamPulang ? 'var(--bps-red)' : 'var(--ink-secondary)',
                    }}
                  >
                    {calculation.errorMessage}
                  </p>
                )}
              </div>

              {/* Concise Rule Reference */}
              <div
                className="mt-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--bps-blue-soft)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--bps-blue)' }}
                  aria-hidden="true"
                />
                <ul className="space-y-0.5 leading-relaxed">
                  <li>• Maksimal lembur diakui <strong>8 jam per hari</strong>.</li>
                  <li>• Pagi ke sore (&lt; 12:00 s.d. &gt; 12:00): potong istirahat 12:00–13:00 (maks. 1 jam).</li>
                  <li>• Sore ke malam (datang ≥ 13:00): tanpa potongan istirahat.</li>
                </ul>
              </div>
            </section>

            {/* Quick Recent History for This Employee */}
            {myRecentReports.length > 0 && (
              <section className="surface-card rounded-2xl p-5">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Riwayat Lembur Terakhir Anda
                </h3>
                <ul className="mt-3 divide-y" style={{ borderColor: 'var(--separator)' }}>
                  {myRecentReports.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {formatHariTanggalIndonesia(item.tanggal)}
                        </p>
                        <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-secondary)' }}>
                          {item.jam_datang}–{item.jam_pulang ?? '...'} • {item.jumlah_jam} Jam
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <LaporanStatusBadge status={item.status} />
                        {item.status === 'selesai' && (
                          <>
                            <button
                              type="button"
                              disabled={exportingExcelId === item.id}
                              onClick={() => handleExportSingleExcel(item)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
                              style={{
                                backgroundColor: 'var(--bps-green-soft)',
                                color: 'var(--bps-green)',
                              }}
                              aria-label={`Unduh Excel laporan tanggal ${item.tanggal}`}
                              title="Unduh Excel (.xlsx)"
                            >
                              <FileSpreadsheet className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintLaporan(item)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
                              style={{
                                backgroundColor: 'var(--surface-secondary)',
                                color: 'var(--ink-primary)',
                              }}
                              aria-label={`Cetak laporan tanggal ${item.tanggal}`}
                              title="Cetak PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* RIGHT COLUMN (7 cols): FORM LAPORAN HASIL & >= 2 FOTO DOKUMENTASI */}
          <section className="surface-card rounded-2xl p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Form Laporan Hasil Lembur
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                  Data uraian kegiatan ini juga otomatis ditarik untuk penyusunan SPTPL.
                </p>
              </div>
              <Clock className="h-5 w-5 shrink-0" style={{ color: 'var(--ink-tertiary)' }} aria-hidden="true" />
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="kode-akun"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Program / Kegiatan / Output / Komponen / Kode Akun
                </label>
                <input
                  id="kode-akun"
                  type="text"
                  value={kodeAkun}
                  onChange={(e) => setKodeAkun(e.target.value)}
                  placeholder={BPS_INFO.defaultKodeAkun}
                  className="input-hig font-mono-tabular"
                />
              </div>

              {/* Mode Switcher: Rincian Per Jam vs Ringkasan Umum */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Uraian Kegiatan &amp; Output
                  </span>
                  <div
                    className="inline-flex rounded-xl p-0.5"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      border: '1px solid var(--separator)',
                    }}
                    role="tablist"
                    aria-label="Mode pengisian kegiatan lembur"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activityMode === 'per_jam'}
                      onClick={() => setActivityMode('per_jam')}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all"
                      style={{
                        backgroundColor:
                          activityMode === 'per_jam' ? 'var(--surface-solid)' : 'transparent',
                        color:
                          activityMode === 'per_jam' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                        boxShadow:
                          activityMode === 'per_jam'
                            ? '0 1px 4px rgba(18, 42, 76, 0.10)'
                            : 'none',
                      }}
                    >
                      <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rincian Per Jam</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activityMode === 'ringkas'}
                      onClick={() => setActivityMode('ringkas')}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all"
                      style={{
                        backgroundColor:
                          activityMode === 'ringkas' ? 'var(--surface-solid)' : 'transparent',
                        color:
                          activityMode === 'ringkas' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                        boxShadow:
                          activityMode === 'ringkas'
                            ? '0 1px 4px rgba(18, 42, 76, 0.10)'
                            : 'none',
                      }}
                    >
                      <span>Ringkasan Umum</span>
                    </button>
                  </div>
                </div>

                {activityMode === 'per_jam' ? (
                  <div
                    className="space-y-3 rounded-2xl p-3.5"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    {/* Action Bar: Auto-Split Hourly + Add Slot */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                        Atur jam dan deskripsi tiap kegiatan — otomatis menjadi baris tabel rapi di{' '}
                        <strong>Excel (.xlsx)</strong> &amp; <strong>PDF</strong>.
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleAutoSplitHourly}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.97]"
                          style={{
                            backgroundColor: 'var(--bps-blue-soft)',
                            color: 'var(--bps-blue)',
                            border: '1px solid rgba(45, 110, 196, 0.25)',
                          }}
                          title="Otomatis buat slot 1 jam per baris mengikuti Jam Datang & Jam Pulang"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Bagi Otomatis Per Jam</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddSlot}
                          className="btn-secondary !min-h-[34px] !rounded-xl !px-3 !py-1.5 !text-xs"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tambah Jam</span>
                        </button>
                      </div>
                    </div>

                    {/* Slot Cards List */}
                    <div className="space-y-2.5">
                      {kegiatanSlots.map((slot, idx) => {
                        const prevSlot = idx > 0 ? kegiatanSlots[idx - 1] : null
                        const prevEndMin = parseTimeToMinutes(prevSlot?.jam_selesai)
                        const curStartMin = parseTimeToMinutes(slot.jam_mulai)
                        const showIshomaDivider =
                          prevEndMin !== null &&
                          curStartMin !== null &&
                          prevEndMin <= BREAK_START_MINUTES &&
                          curStartMin >= BREAK_END_MINUTES

                        const effMin = calculateSlotEffectiveMinutes(
                          slot.jam_mulai,
                          slot.jam_selesai
                        )
                        const effHours = Math.round((effMin / 60) * 10) / 10

                        return (
                          <div key={slot.id} className="space-y-2.5">
                            {showIshomaDivider && (
                              <div
                                className="flex items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium italic"
                                style={{
                                  backgroundColor: 'var(--bps-orange-soft)',
                                  color: 'var(--bps-orange)',
                                }}
                              >
                                <Coffee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  12.00 – 13.00 • ISHOMA (otomatis tercetak di Excel &amp; PDF)
                                </span>
                              </div>
                            )}

                            <div className="pegawai-row-card space-y-3 rounded-2xl p-3.5">
                              {/* Top bar: Slot number, Time pickers, Duration badge, Delete */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-2 text-[11px] font-bold"
                                    style={{
                                      backgroundColor: 'var(--bps-blue-soft)',
                                      color: 'var(--bps-blue)',
                                    }}
                                  >
                                    #{idx + 1}
                                  </span>

                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="time"
                                      value={slot.jam_mulai}
                                      onChange={(e) =>
                                        handleUpdateSlot(slot.id, { jam_mulai: e.target.value })
                                      }
                                      aria-label={`Jam mulai kegiatan ${idx + 1}`}
                                      className="input-hig font-mono-tabular !min-h-[34px] !w-[104px] !rounded-xl !px-2.5 !py-1 !text-xs font-semibold"
                                    />
                                    <span
                                      className="text-xs font-semibold"
                                      style={{ color: 'var(--ink-tertiary)' }}
                                    >
                                      –
                                    </span>
                                    <input
                                      type="time"
                                      value={slot.jam_selesai}
                                      onChange={(e) =>
                                        handleUpdateSlot(slot.id, { jam_selesai: e.target.value })
                                      }
                                      aria-label={`Jam selesai kegiatan ${idx + 1}`}
                                      className="input-hig font-mono-tabular !min-h-[34px] !w-[104px] !rounded-xl !px-2.5 !py-1 !text-xs font-semibold"
                                    />
                                  </div>

                                  <span
                                    className="font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                    style={{
                                      backgroundColor:
                                        effMin > 0
                                          ? 'var(--bps-green-soft)'
                                          : 'var(--bps-red-soft)',
                                      color: effMin > 0 ? 'var(--bps-green)' : 'var(--bps-red)',
                                    }}
                                  >
                                    {effMin > 0 ? formatHoursExcelStyle(effHours) : 'Jam tidak valid'}
                                  </span>
                                </div>

                                {kegiatanSlots.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSlot(slot.id)}
                                    aria-label={`Hapus slot jam ${idx + 1}`}
                                    title="Hapus slot jam ini"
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

                              {/* Activity & Output Inputs for this Hour Slot */}
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={`slot-uraian-${slot.id}`}
                                    className="mb-1 block text-[11px] font-semibold"
                                    style={{ color: 'var(--ink-secondary)' }}
                                  >
                                    Uraian Kegiatan
                                  </label>
                                  <textarea
                                    id={`slot-uraian-${slot.id}`}
                                    rows={2}
                                    value={slot.uraian}
                                    onChange={(e) =>
                                      handleUpdateSlot(slot.id, { uraian: e.target.value })
                                    }
                                    placeholder="Contoh: Membuat FPB dan KAK kegiatan..."
                                    className="input-hig !min-h-[64px] resize-y !text-xs"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`slot-output-${slot.id}`}
                                    className="mb-1 block text-[11px] font-semibold"
                                    style={{ color: 'var(--ink-secondary)' }}
                                  >
                                    Output yang Dicapai
                                  </label>
                                  <textarea
                                    id={`slot-output-${slot.id}`}
                                    rows={2}
                                    value={slot.output}
                                    onChange={(e) =>
                                      handleUpdateSlot(slot.id, { output: e.target.value })
                                    }
                                    placeholder="Contoh: Terselesainya draft FPB dan KAK"
                                    className="input-hig !min-h-[64px] resize-y !text-xs"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={handleAddSlot}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--surface-hover)]"
                      style={{
                        borderColor: 'var(--separator-strong)',
                        color: 'var(--bps-blue)',
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tambah Slot Jam Berikutnya</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="uraian-kegiatan"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Uraian Kegiatan Lembur
                      </label>
                      <textarea
                        id="uraian-kegiatan"
                        rows={4}
                        value={uraianKegiatan}
                        onChange={(e) => setUraianKegiatan(e.target.value)}
                        placeholder="Contoh: Melakukan pengolahan, validasi anomali, dan penyusunan tabel publikasi Kabupaten Kuantan Singingi Dalam Angka."
                        className="input-hig min-h-[104px] resize-y"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="output-dicapai"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Output yang Dicapai
                      </label>
                      <textarea
                        id="output-dicapai"
                        rows={3}
                        value={outputDicapai}
                        onChange={(e) => setOutputDicapai(e.target.value)}
                        placeholder="Contoh: 12 bab tabel statistik tervalidasi 100% dan siap cetak/unggah."
                        className="input-hig min-h-[84px] resize-y"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Upload Minimal 2 Foto Dokumentasi */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="upload-dokumentasi"
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Foto Dokumentasi Lembur (Minimal {MIN_DOCUMENTATION_PHOTOS} Foto)
                  </label>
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
                    {fotoUrls.length} / {MIN_DOCUMENTATION_PHOTOS} foto minimal
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  id="upload-dokumentasi"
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
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors"
                  style={{
                    borderColor: 'var(--separator-strong)',
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-xl"
                    style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
                  >
                    {uploadingPhoto ? (
                      <Upload className="h-5 w-5 animate-pulse" aria-hidden="true" />
                    ) : (
                      <Camera className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      {uploadingPhoto
                        ? 'Mengunggah & mengompresi foto...'
                        : 'Pilih atau Ambil Foto Dokumentasi'}
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      Unggah minimal 2 foto kegiatan lembur (JPG, PNG, WEBP) ke bucket{' '}
                      <code className="font-mono-tabular">dokumentasi-lembur</code>
                    </p>
                  </div>
                </button>

                {/* Thumbnails Grid */}
                {fotoUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {fotoUrls.map((url, idx) => (
                      <div
                        key={`${url.slice(0, 24)}-${idx}`}
                        className="group relative overflow-hidden rounded-xl"
                        style={{ border: '1px solid var(--separator)' }}
                      >
                        <img
                          src={url}
                          alt={`Dokumentasi ${idx + 1}`}
                          className="h-32 w-full object-cover"
                        />
                        <div className="flex items-center justify-between px-2.5 py-1.5 text-xs">
                          <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                            Foto {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            aria-label={`Hapus foto ${idx + 1}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors"
                            style={{ color: 'var(--bps-red)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Validation checklist + Primary Submit */}
              <div
                className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between"
                style={{ borderTop: '1px solid var(--separator)' }}
              >
                <div className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {!calculation.isValid && '• Lengkapi Absen Datang dan Absen Pulang yang valid.'}
                  {calculation.isValid &&
                    !hasValidActivityContent &&
                    (activityMode === 'per_jam'
                      ? '• Lengkapi minimal 1 slot jam (jam valid, uraian kegiatan, dan output).'
                      : '• Lengkapi Uraian Kegiatan dan Output yang Dicapai.')}
                  {calculation.isValid &&
                    hasValidActivityContent &&
                    fotoUrls.length < MIN_DOCUMENTATION_PHOTOS &&
                    `• Unggah minimal ${MIN_DOCUMENTATION_PHOTOS - fotoUrls.length} foto dokumentasi lagi.`}
                  {canSubmitReport && (
                    <span className="font-medium" style={{ color: 'var(--bps-green)' }}>
                      Seluruh syarat laporan terpenuhi. Siap disimpan &amp; dicetak.
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canSubmitReport}
                    onClick={handleSubmitReport}
                    className="btn-prominent shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Laporan Lembur'}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* A4 Print Preview Modal */}
      <PrintModal
        open={printLaporan !== null}
        title="Laporan Hasil Lembur"
        subtitle={
          printLaporan
            ? `${printLaporan.nama_pegawai} • ${formatHariTanggalIndonesia(printLaporan.tanggal)}`
            : undefined
        }
        canEditContent={isAdmin}
        onClose={() => setPrintLaporan(null)}
      >
        {printLaporan && <LaporanLemburPrint laporan={printLaporan} kepalaBps={kepalaBps} />}
      </PrintModal>
    </div>
  )
}
