'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  CalendarPlus,
  Camera,
  CheckCircle2,
  Coffee,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  SlidersHorizontal,
  Sparkles,
  X,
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
  formatMultipleDatesExcel,
  generateHourlySlotsFromRange,
  getCurrentTimeHHMM,
  getCurrentTimeHHMMSS,
  getTodayIsoDate,
  isWeekendDate,
  minutesToHHMM,
  normalizeNip,
  parseIsoDateLocal,
  parseTimeToMinutes,
  serializeKegiatanSlots,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { KepegawaianBadge, LaporanStatusBadge } from '@frontend/components/Common/StatusBadge'
import { EditLaporanModal } from '@frontend/components/Common/EditLaporanModal'
import { GlassSelect, type GlassSelectOption } from '@frontend/components/Common/GlassSelect'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { TimePicker24 } from '@frontend/components/Common/TimePicker24'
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
  const [extraDates, setExtraDates] = useState<string[]>([])
  const [showExtraDateInput, setShowExtraDateInput] = useState(false)
  const [draftExtraDate, setDraftExtraDate] = useState('')
  const [activeLaporanId, setActiveLaporanId] = useState<string | null>(null)
  const [jamDatang, setJamDatang] = useState<string>('')
  const [jamPulang, setJamPulang] = useState<string>('')
  const [showManualTime, setShowManualTime] = useState(false)
  const [kodeAkun, setKodeAkun] = useState<string>(BPS_INFO.defaultKodeAkun)
  const [kegiatanSlots, setKegiatanSlots] = useState<LaporanKegiatanSlot[]>([
    { id: 'slot-init-1', jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
  ])
  const [fotoUrls, setFotoUrls] = useState<string[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastSavedBatch, setLastSavedBatch] = useState<LaporanLembur[]>([])
  const [printBatch, setPrintBatch] = useState<LaporanLembur[] | null>(null)
  const [editLaporan, setEditLaporan] = useState<LaporanLembur | null>(null)

  const allSelectedDates = useMemo(
    () => Array.from(new Set([tanggal, ...extraDates].filter(Boolean))).sort(),
    [tanggal, extraDates]
  )

  const addNextConsecutiveDate = () => {
    const latestIso = allSelectedDates[allSelectedDates.length - 1] || tanggal
    const dt = parseIsoDateLocal(latestIso) ?? new Date()
    dt.setDate(dt.getDate() + 1)
    const nextIso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    if (!allSelectedDates.includes(nextIso)) {
      setExtraDates((prev) => Array.from(new Set([...prev, nextIso])).sort())
    }
  }

  const handleAddCustomExtraDate = (iso: string) => {
    if (!iso) return
    if (iso === tanggal || extraDates.includes(iso)) {
      setDraftExtraDate('')
      setShowExtraDateInput(false)
      return
    }
    setExtraDates((prev) => Array.from(new Set([...prev, iso])).sort())
    setDraftExtraDate('')
    setShowExtraDateInput(false)
  }

  const handleRemoveExtraDate = (iso: string) => {
    setExtraDates((prev) => prev.filter((d) => d !== iso))
  }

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

  const handleExportExcelBatch = async (items: LaporanLembur[], key: string) => {
    if (items.length === 0) return
    setExportingExcelId(key)
    try {
      const fileName = await downloadLaporanLemburExcel(items, {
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
        setKegiatanSlots(existing.rincian_kegiatan)
      } else if (existing.uraian_kegiatan || existing.output_dicapai) {
        setKegiatanSlots([
          {
            id: `slot-loaded-${existing.id}`,
            jam_mulai: existing.jam_datang || '09:00',
            jam_selesai: existing.jam_pulang || '10:00',
            uraian: existing.uraian_kegiatan || '',
            output: existing.output_dicapai || '',
          },
        ])
      }
      setFotoUrls(existing.foto_urls || [])
    } else if (activeLaporanId) {
      // Switching dates when no open record exists for that date
      const activeRec = laporanList.find((l) => l.id === activeLaporanId)
      if (activeRec && activeRec.tanggal !== tanggal) {
        setActiveLaporanId(null)
        setJamDatang('')
        setJamPulang('')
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
    setKegiatanSlots([
      { id: 'slot-switch-1', jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
    ])
    setFotoUrls([])
    setExtraDates([])
    setLastSavedBatch([])
    sessionStorage.removeItem(VERIFIED_PEGAWAI_KEY)
  }

  const handleAbsenDatang = async () => {
    if (!verifiedPegawai) return
    const nowHHMM = getCurrentTimeHHMM()
    setJamDatang(nowHHMM)
    // Jika slot kegiatan masih 1 slot kosong default, sesuaikan jam mulai dengan jam absen datang
    setKegiatanSlots((prev) => {
      if (prev.length === 1 && !prev[0].uraian.trim() && !prev[0].output.trim()) {
        const startMin = parseTimeToMinutes(nowHHMM) ?? 9 * 60
        let endMin = Math.min(23 * 60 + 59, startMin + 60)
        if (startMin < BREAK_START_MINUTES && endMin > BREAK_START_MINUTES) {
          endMin = BREAK_START_MINUTES
        }
        return [
          {
            ...prev[0],
            jam_mulai: nowHHMM,
            jam_selesai: minutesToHHMM(Math.max(startMin + 30, endMin)),
          },
        ]
      }
      return prev
    })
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
        const serialized = validFilledSlots.length > 0 ? serializeKegiatanSlots(validFilledSlots) : null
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
          uraian_kegiatan: serialized ? serialized.uraian_kegiatan : '',
          output_dicapai: serialized ? serialized.output_dicapai : '',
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

  const hasValidActivityContent = validFilledSlots.length > 0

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
      const serialized = serializeKegiatanSlots(validFilledSlots)
      const targetDates = allSelectedDates.length > 0 ? allSelectedDates : [tanggal]
      const savedRecords: LaporanLembur[] = []

      for (const dateIso of targetDates) {
        const payload = {
          pegawai_id: verifiedPegawai.id,
          nama_pegawai: verifiedPegawai.nama,
          nip_pegawai: verifiedPegawai.nip,
          golongan: verifiedPegawai.golongan,
          jabatan: verifiedPegawai.jabatan,
          status_kepegawaian: verifiedPegawai.status_kepegawaian,
          tanggal: dateIso,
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
          status: 'selesai' as const,
        }

        const saved =
          dateIso === tanggal && activeLaporanId
            ? await repository.updateLaporanLembur(activeLaporanId, payload)
            : await repository.createLaporanLembur(payload)
        savedRecords.push(saved)
      }

      setLastSavedBatch(savedRecords)
      setActiveLaporanId(null)
      setExtraDates([])
      setShowExtraDateInput(false)
      setDraftExtraDate('')
      setJamDatang('')
      setJamPulang('')
      setKegiatanSlots([
        { id: `slot-new-${Date.now()}`, jam_mulai: '09:00', jam_selesai: '10:00', uraian: '', output: '' },
      ])
      setFotoUrls([])
      setShowManualTime(false)
      await onRefresh()

      onNotify(
        'success',
        savedRecords.length > 1
          ? `${savedRecords.length} Hari Laporan Lembur Tersimpan`
          : 'Laporan Hasil Lembur Tersimpan',
        savedRecords.length > 1
          ? `Tanggal ${formatMultipleDatesExcel(targetDates)} (${calculation.formattedDuration}/hari) siap diekspor ke Excel, PDF, & Rekap Ceklis.`
          : `Durasi ${calculation.formattedDuration} (${validFilledSlots.length} slot kegiatan) siap diekspor ke Excel & PDF.`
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
      {verifiedPegawai ? (
        <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--bps-green-soft)',
                color: 'var(--bps-green)',
              }}
            >
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                  {verifiedPegawai.nama}
                </span>
                <KepegawaianBadge status={verifiedPegawai.status_kepegawaian} />
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--separator)',
                  }}
                >
                  Gol. {verifiedPegawai.golongan}
                </span>
              </div>
              <p className="font-mono-tabular truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
                NIP. {verifiedPegawai.nip} &nbsp;•&nbsp; {verifiedPegawai.jabatan}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeLaporanId && <LaporanStatusBadge status="berlangsung" />}
            {!loggedInPegawai && (
              <button type="button" onClick={handleSwitchPegawai} className="btn-secondary">
                Ganti Pegawai
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="surface-card rounded-2xl p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--bps-blue-soft)',
                color: 'var(--bps-blue)',
              }}
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Pilih Pegawai &amp; Verifikasi NIP
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                Pilih nama dari daftar master pegawai lalu masukkan NIP Anda
              </p>
            </div>
          </div>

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
        </section>
      )}

      {/* Banner Cetak Instan setelah laporan baru saja disimpan (mendukung 1 hari & multi-hari) */}
      {lastSavedBatch.length > 0 && (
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
                {lastSavedBatch.length > 1
                  ? `${lastSavedBatch.length} Hari Laporan Lembur Berhasil Disimpan`
                  : 'Laporan Hasil Lembur Berhasil Disimpan'}
              </p>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {lastSavedBatch.length > 1
                  ? `${formatMultipleDatesExcel(lastSavedBatch.map((l) => l.tanggal))} • ${lastSavedBatch[0].jam_datang}–${lastSavedBatch[0].jam_pulang} WIB (${lastSavedBatch[0].jumlah_jam} Jam/hari)`
                  : `${formatHariTanggalIndonesia(lastSavedBatch[0].tanggal)} • ${lastSavedBatch[0].jam_datang}–${lastSavedBatch[0].jam_pulang} WIB (${lastSavedBatch[0].jumlah_jam} Jam)`}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {lastSavedBatch.length === 1 && (
              <button
                type="button"
                onClick={() => setEditLaporan(lastSavedBatch[0])}
                className="btn-secondary flex-1 sm:flex-none"
                style={{ color: 'var(--bps-blue)' }}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              disabled={exportingExcelId === 'last-saved-batch'}
              onClick={() => handleExportExcelBatch(lastSavedBatch, 'last-saved-batch')}
              className="btn-secondary flex-1 sm:flex-none"
              style={{ color: 'var(--bps-green)' }}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>
                {exportingExcelId === 'last-saved-batch'
                  ? 'Menyiapkan...'
                  : lastSavedBatch.length > 1
                    ? `Excel Gabungan (${lastSavedBatch.length} Hr)`
                    : 'Excel (.xlsx)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPrintBatch(lastSavedBatch)}
              className="btn-prominent w-full sm:w-auto"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>
                {lastSavedBatch.length > 1 ? 'Cetak PDF Gabungan' : 'Cetak Laporan PDF'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* MAIN WORKFLOW: CHRONOMETER + REPORT FORM (Active once employee is verified) */}
      {verifiedPegawai && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT COLUMN (5 cols): SIGNATURE CHRONOMETER & AUTO-CALCULATOR */}
          <div className="space-y-4 sm:space-y-5 lg:col-span-5">
            <section className="surface-card rounded-2xl p-4 sm:p-5">
              {/* Live Institutional Chronometer Header */}
              <div className="flex flex-col gap-3 min-[390px]:flex-row min-[390px]:items-start min-[390px]:justify-between">
                <div>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    Waktu Saat Ini (WIB)
                  </span>
                  <div
                    className="font-mono-tabular mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {nowClock}
                  </div>
                </div>
                <div className="min-[390px]:text-right">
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
                    onChange={(e) => {
                      const next = e.target.value
                      setTanggal(next)
                      setExtraDates((prev) => prev.filter((d) => d !== next))
                    }}
                    className="input-hig mt-1 w-full min-[390px]:max-w-[168px] sm:text-xs"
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
                    Akhir Pekan
                  </span>
                )}
                {allSelectedDates.length > 1 && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--bps-blue-soft)',
                      color: 'var(--bps-blue)',
                    }}
                  >
                    {allSelectedDates.length} Hari Lembur
                  </span>
                )}
              </div>

              {/* Multi-Date Overtime Extension (Untuk Lembur > 1 Hari dengan Kegiatan Sama) */}
              <div
                className="mt-3 rounded-xl p-2.5"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  border: '1px solid var(--separator)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Lembur lebih dari 1 hari?
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={addNextConsecutiveDate}
                      className="pill-btn inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bps-blue-soft)',
                        color: 'var(--bps-blue)',
                      }}
                      title="Tambahkan otomatis hari berikutnya (+1 hari)"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>+ Hari Berikutnya</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowExtraDateInput((prev) => !prev)}
                      className="pill-btn inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--surface-solid)',
                        color: 'var(--ink-primary)',
                        border: '1px solid var(--separator-strong)',
                      }}
                      title="Pilih tanggal tambahan bebas dari kalender"
                    >
                      <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                      <span>Pilih Tanggal</span>
                    </button>
                  </div>
                </div>

                {showExtraDateInput && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="date"
                      value={draftExtraDate}
                      onChange={(e) => setDraftExtraDate(e.target.value)}
                      aria-label="Pilih tanggal lembur tambahan"
                      className="input-hig min-h-[36px] flex-1 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!draftExtraDate}
                      onClick={() => handleAddCustomExtraDate(draftExtraDate)}
                      className="btn-prominent min-h-[36px] px-3 py-1 text-xs"
                    >
                      Tambah
                    </button>
                  </div>
                )}

                {extraDates.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-lg px-2 py-1 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--surface-solid)',
                        color: 'var(--ink-secondary)',
                        border: '1px solid var(--separator)',
                      }}
                    >
                      Utama: {formatHariTanggalIndonesia(tanggal)}
                    </span>
                    {extraDates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bps-blue-soft)',
                          color: 'var(--bps-blue)',
                        }}
                      >
                        <span>{formatHariTanggalIndonesia(d)}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraDate(d)}
                          aria-label={`Hapus tanggal tambahan ${d}`}
                          className="rounded-full p-0.5 hover:bg-black/10"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Absen Datang & Absen Pulang Action Buttons */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAbsenDatang}
                  className="action-tile-btn flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 font-semibold"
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
                  className="action-tile-btn flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-45"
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
                          Jam Datang (24 Jam)
                        </label>
                        <TimePicker24
                          id="manual-datang"
                          value={jamDatang}
                          onChange={setJamDatang}
                          ariaLabel="Jam datang (format 24 jam WIB)"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manual-pulang"
                          className="mb-1 block text-xs font-medium"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Jam Pulang (24 Jam)
                        </label>
                        <TimePicker24
                          id="manual-pulang"
                          value={jamPulang}
                          onChange={setJamPulang}
                          ariaLabel="Jam pulang (format 24 jam WIB)"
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

              {/* Single-line quiet rule footnote */}
              <p
                className="mt-3 text-center text-[11px] leading-relaxed"
                style={{ color: 'var(--ink-tertiary)' }}
              >
                Maks. <strong>8 jam/hari</strong> &bull; Istirahat 12:00–13:00 otomatis dipotong bila
                lembur pagi–sore.
              </p>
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
                              onClick={() => setEditLaporan(item)}
                              className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-lg"
                              style={{
                                backgroundColor: 'var(--bps-blue-soft)',
                                color: 'var(--bps-blue)',
                              }}
                              aria-label={`Edit laporan tanggal ${item.tanggal}`}
                              title="Edit Laporan & Excel"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={exportingExcelId === item.id}
                              onClick={() => handleExportExcelBatch([item], item.id)}
                              className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-lg"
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
                              onClick={() => setPrintBatch([item])}
                              className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-lg"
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
            <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
              Form Laporan Hasil Lembur
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="kode-akun"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Kode Akun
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

              {/* Rincian Kegiatan & Output Per Jam (Langsung Rapi ke Excel & PDF) */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Rincian Kegiatan Per Jam ({kegiatanSlots.length})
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
                    title="Bagi otomatis slot 1 jam mengikuti Jam Datang & Jam Pulang"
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
                  {kegiatanSlots.map((slot, idx) => {
                    const prevSlot = idx > 0 ? kegiatanSlots[idx - 1] : null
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

                        <div className="pegawai-row-card space-y-2.5 rounded-2xl p-3.5">
                          {/* Time Row: Spacious non-clipping time pickers + Duration pill + Delete */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="inline-flex h-6 items-center justify-center rounded-lg px-2 text-[11px] font-bold"
                                style={{
                                  backgroundColor: 'var(--bps-blue-soft)',
                                  color: 'var(--bps-blue)',
                                }}
                              >
                                {idx + 1}
                              </span>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <TimePicker24
                                  compact
                                  value={slot.jam_mulai}
                                  onChange={(val) =>
                                    handleUpdateSlot(slot.id, { jam_mulai: val })
                                  }
                                  ariaLabel={`Jam mulai kegiatan ${idx + 1} (format 24 jam)`}
                                />
                                <span
                                  className="text-xs font-semibold"
                                  style={{ color: 'var(--ink-tertiary)' }}
                                >
                                  –
                                </span>
                                <TimePicker24
                                  compact
                                  value={slot.jam_selesai}
                                  onChange={(val) =>
                                    handleUpdateSlot(slot.id, { jam_selesai: val })
                                  }
                                  ariaLabel={`Jam selesai kegiatan ${idx + 1} (format 24 jam)`}
                                />
                              </div>

                              <span
                                className="font-mono-tabular rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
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

                          {/* Uraian & Output for this time range */}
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
                                placeholder="Kegiatan yang dikerjakan..."
                                className="input-hig min-h-[60px] resize-y text-xs"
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
                                placeholder="Hasil / output yang dicapai..."
                                className="input-hig min-h-[60px] resize-y text-xs"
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

              {/* Upload Minimal 2 Foto Dokumentasi */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="upload-dokumentasi"
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Foto Dokumentasi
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
                    {fotoUrls.length} / {MIN_DOCUMENTATION_PHOTOS} foto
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
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors"
                  style={{
                    borderColor: 'var(--separator-strong)',
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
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
                      Minimal {MIN_DOCUMENTATION_PHOTOS} foto kegiatan lembur (JPG, PNG, WEBP)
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
                    '• Lengkapi minimal 1 slot jam (jam valid, uraian kegiatan, dan output).'}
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

                <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
                  <button
                    type="button"
                    disabled={!canSubmitReport}
                    onClick={handleSubmitReport}
                    className="btn-prominent w-full shrink-0 sm:w-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving
                        ? 'Menyimpan...'
                        : allSelectedDates.length > 1
                          ? `Simpan Laporan (${allSelectedDates.length} Hari)`
                          : 'Simpan Laporan Lembur'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Edit Laporan Modal (Pegawai PNS/PPPK & Admin) */}
      <EditLaporanModal
        laporan={editLaporan}
        kepalaBps={kepalaBps}
        isLiveSupabase={isLiveSupabase}
        onClose={() => setEditLaporan(null)}
        onSaved={async (updated) => {
          setLastSavedBatch((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          )
          await onRefresh()
        }}
        onNotify={onNotify}
      />

      {/* A4 Print Preview Modal (1 Hari & Gabungan Multi-Hari) */}
      <PrintModal
        open={printBatch !== null && printBatch.length > 0}
        title="Laporan Hasil Lembur"
        subtitle={
          printBatch && printBatch.length > 0
            ? printBatch.length > 1
              ? `${printBatch[0].nama_pegawai} • ${formatMultipleDatesExcel(printBatch.map((l) => l.tanggal))}`
              : `${printBatch[0].nama_pegawai} • ${formatHariTanggalIndonesia(printBatch[0].tanggal)}`
            : undefined
        }
        canEditContent={isAdmin}
        onClose={() => setPrintBatch(null)}
      >
        {printBatch && printBatch.length > 0 && (
          <LaporanLemburPrint laporanList={printBatch} kepalaBps={kepalaBps} />
        )}
      </PrintModal>
    </div>
  )
}
