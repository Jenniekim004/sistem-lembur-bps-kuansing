'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  Lock,
  Pencil,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { BPS_INFO, MAX_OVERTIME_HOURS } from '@shared/constants'
import {
  buildRekapRowsForMonth,
  downloadRekapCeklisMonthExcel,
  downloadRekapCeklisYearExcel,
  type RekapPegawaiRow,
} from '@backend/exporters/rekapCeklisExport'
import {
  DEFAULT_INDONESIA_HOLIDAYS,
  formatRekapHours,
  getMonthCalendarDays,
  loadCustomHolidayOverrides,
  MONTH_NAMES_ID,
  saveCustomHolidayOverrides,
  type CalendarDayInfo,
  type CustomHolidayOverrides,
} from '@backend/services/holidays'
import { formatHariTanggalIndonesia, minutesToHHMM, normalizeNip } from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { KepegawaianBadge } from '@frontend/components/Common/StatusBadge'
import { RekapCeklisPrint } from '@frontend/components/PrintTemplates/RekapCeklisPrint'
import type { LaporanLembur, Pegawai, StatusKepegawaian } from '@shared/types'

interface RekapCeklisModuleProps {
  pegawaiList: Pegawai[]
  laporanList: LaporanLembur[]
  loggedInPegawai: Pegawai | null
  isAdmin: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

interface CellEditTarget {
  row: RekapPegawaiRow
  day: CalendarDayInfo
  currentHours: number
}

interface HolidayEditTarget {
  day: CalendarDayInfo
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

const QUICK_HOURS = [2, 3, 4, 5, 6, 7, 8]

export function RekapCeklisModule({
  pegawaiList,
  laporanList,
  loggedInPegawai,
  isAdmin,
  onRefresh,
  onNotify,
}: RekapCeklisModuleProps) {
  const now = useMemo(() => new Date(), [])
  const [year, setYear] = useState(() => now.getFullYear())
  const [monthIndex, setMonthIndex] = useState(() => now.getMonth())
  const [searchQuery, setSearchQuery] = useState('')
  const [filterKategori, setFilterKategori] = useState<'ALL' | StatusKepegawaian>('ALL')
  const [showAllPegawai, setShowAllPegawai] = useState(false)
  const [holidayOverrides, setHolidayOverrides] = useState<CustomHolidayOverrides>({
    added: {},
    removed: [],
  })

  // Admin cell editor & holiday editor state
  const [cellEdit, setCellEdit] = useState<CellEditTarget | null>(null)
  const [editHoursInput, setEditHoursInput] = useState('')
  const [editUraianInput, setEditUraianInput] = useState('')
  const [savingCell, setSavingCell] = useState(false)

  const [holidayEdit, setHolidayEdit] = useState<HolidayEditTarget | null>(null)
  const [holidayLabelInput, setHolidayLabelInput] = useState('')

  const [exportingMode, setExportingMode] = useState<'month' | 'year' | null>(null)
  const [showPrint, setShowPrint] = useState(false)

  useEffect(() => {
    setHolidayOverrides(loadCustomHolidayOverrides())
  }, [])

  const calendarDays = useMemo(
    () => getMonthCalendarDays(year, monthIndex, holidayOverrides),
    [year, monthIndex, holidayOverrides]
  )

  const allMonthRows = useMemo(
    () =>
      buildRekapRowsForMonth({
        year,
        monthIndex,
        pegawaiList,
        laporanList,
        includeAllPegawai: showAllPegawai,
        filterKategori,
      }),
    [year, monthIndex, pegawaiList, laporanList, showAllPegawai, filterKategori]
  )

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return allMonthRows
    return allMonthRows.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.nip.toLowerCase().includes(q) ||
        r.jabatan.toLowerCase().includes(q)
    )
  }, [allMonthRows, searchQuery])

  // Monthly activity badge per month (for 12-month strip indicator)
  const monthActivityCounts = useMemo(() => {
    const counts = Array(12).fill(0) as number[]
    const prefix = `${year}-`
    for (const l of laporanList) {
      if (l.tanggal.startsWith(prefix) && Number(l.jumlah_jam || 0) > 0) {
        const m = Number(l.tanggal.slice(5, 7)) - 1
        if (m >= 0 && m < 12) counts[m] += 1
      }
    }
    return counts
  }, [laporanList, year])

  const grandTotalHours = useMemo(
    () => Math.round(visibleRows.reduce((sum, r) => sum + r.totalHours, 0) * 100) / 100,
    [visibleRows]
  )

  const activeEmployeeCount = useMemo(
    () => visibleRows.filter((r) => r.totalHours > 0).length,
    [visibleRows]
  )

  const monthHolidays = useMemo(
    () => calendarDays.filter((d) => d.isHoliday && d.holidayName),
    [calendarDays]
  )

  const isOwnRow = (row: RekapPegawaiRow): boolean => {
    if (!loggedInPegawai) return false
    return (
      row.pegawaiId === loggedInPegawai.id ||
      normalizeNip(row.nip) === normalizeNip(loggedInPegawai.nip)
    )
  }

  const openCellEditor = (row: RekapPegawaiRow, day: CalendarDayInfo) => {
    if (!isAdmin) return
    const current = row.hoursByIso[day.iso] ?? 0
    const existingReports = row.reportsByIso[day.iso] ?? []
    setCellEdit({ row, day, currentHours: current })
    setEditHoursInput(current > 0 ? String(current) : '8')
    setEditUraianInput(
      existingReports[0]?.uraian_kegiatan || 'Pelaksanaan lembur (diinput melalui Rekap Ceklis Admin)'
    )
  }

  const handleSaveCellHours = async (overrideHours?: number) => {
    if (!cellEdit || !isAdmin) return
    const rawNum =
      overrideHours !== undefined
        ? overrideHours
        : Number(editHoursInput.replace(',', '.').trim())

    if (Number.isNaN(rawNum) || rawNum < 0 || rawNum > MAX_OVERTIME_HOURS) {
      onNotify(
        'error',
        'Jam Tidak Valid',
        `Masukkan angka antara 0 sampai ${MAX_OVERTIME_HOURS} jam.`
      )
      return
    }

    const roundedHours = Math.round(rawNum * 100) / 100
    const { row, day } = cellEdit
    const existingReports = row.reportsByIso[day.iso] ?? []

    setSavingCell(true)
    try {
      if (roundedHours === 0) {
        if (existingReports.length > 0) {
          for (const rep of existingReports) {
            await repository.deleteLaporanLembur(rep.id, rep.foto_urls)
          }
          await onRefresh()
          onNotify(
            'info',
            'Jam Lembur Dihapus',
            `${row.nama} pada ${formatHariTanggalIndonesia(day.iso)} dikosongkan.`
          )
        }
        setCellEdit(null)
        return
      }

      const durasiMenit = Math.round(roundedHours * 60)
      const startMinutes = 8 * 60 // 08:00
      const needsBreak = roundedHours > 4
      const endMinutes = startMinutes + durasiMenit + (needsBreak ? 60 : 0)
      const jamDatang = '08:00'
      const jamPulang = minutesToHHMM(Math.min(23 * 60 + 59, endMinutes))

      if (existingReports.length > 0) {
        // Update primary report; if multiple entries existed on same date, remove duplicates so total matches exact edited value
        const primary = existingReports[0]
        await repository.updateLaporanLembur(primary.id, {
          jumlah_jam: roundedHours,
          durasi_menit: durasiMenit,
          uraian_kegiatan: editUraianInput.trim() || primary.uraian_kegiatan,
          status: 'selesai',
        })
        for (let i = 1; i < existingReports.length; i++) {
          await repository.deleteLaporanLembur(existingReports[i].id, existingReports[i].foto_urls)
        }
      } else {
        await repository.createLaporanLembur({
          pegawai_id: row.pegawaiId,
          nama_pegawai: row.nama,
          nip_pegawai: row.nip,
          golongan: row.golongan,
          jabatan: row.jabatan,
          status_kepegawaian: row.status_kepegawaian,
          tanggal: day.iso,
          jam_datang: jamDatang,
          jam_pulang: jamPulang,
          potongan_istirahat_menit: needsBreak ? 60 : 0,
          durasi_menit: durasiMenit,
          jumlah_jam: roundedHours,
          kode_akun: BPS_INFO.defaultKodeAkun,
          uraian_kegiatan:
            editUraianInput.trim() || 'Pelaksanaan lembur (diinput melalui Rekap Ceklis Admin)',
          output_dicapai: 'Terselesaikannya target pekerjaan lembur',
          foto_urls: [],
          status: 'selesai',
        })
      }

      await onRefresh()
      onNotify(
        'success',
        'Rekap Ceklis Diperbarui',
        `${row.nama} • ${formatHariTanggalIndonesia(day.iso)}: ${formatRekapHours(roundedHours)} Jam.`
      )
      setCellEdit(null)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Jam Rekap',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memperbarui Supabase.'
      )
    } finally {
      setSavingCell(false)
    }
  }

  const openHolidayEditor = (day: CalendarDayInfo) => {
    if (!isAdmin) return
    setHolidayEdit({ day })
    setHolidayLabelInput(day.holidayName || 'Hari Libur Nasional / Cuti Bersama')
  }

  const handleSaveHolidayToggle = (markAsHoliday: boolean) => {
    if (!holidayEdit || !isAdmin) return
    const iso = holidayEdit.day.iso
    const isDefaultHoliday = Boolean(DEFAULT_INDONESIA_HOLIDAYS[iso])

    const nextAdded = { ...holidayOverrides.added }
    let nextRemoved = [...holidayOverrides.removed]

    if (markAsHoliday) {
      nextRemoved = nextRemoved.filter((d) => d !== iso)
      nextAdded[iso] = holidayLabelInput.trim() || 'Hari Libur / Cuti Bersama'
    } else {
      delete nextAdded[iso]
      if (isDefaultHoliday && !nextRemoved.includes(iso)) {
        nextRemoved.push(iso)
      }
    }

    const next: CustomHolidayOverrides = { added: nextAdded, removed: nextRemoved }
    setHolidayOverrides(next)
    saveCustomHolidayOverrides(next)
    onNotify(
      'success',
      markAsHoliday ? 'Tanggal Merah Ditambahkan' : 'Tanggal Merah Dihapus',
      `${formatHariTanggalIndonesia(iso)}${markAsHoliday ? ` (${nextAdded[iso]})` : ''}`
    )
    setHolidayEdit(null)
  }

  const handleDownloadMonthExcel = async () => {
    setExportingMode('month')
    try {
      const fileName = await downloadRekapCeklisMonthExcel({
        year,
        monthIndex,
        rows: visibleRows,
        overrides: holidayOverrides,
      })
      onNotify('success', 'Excel Rekap Ceklis Diunduh', fileName)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengekspor Excel',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyusun Excel.'
      )
    } finally {
      setExportingMode(null)
    }
  }

  const handleDownloadYearExcel = async () => {
    setExportingMode('year')
    try {
      const fileName = await downloadRekapCeklisYearExcel({
        year,
        pegawaiList,
        laporanList,
        includeAllPegawai: showAllPegawai,
        filterKategori,
        overrides: holidayOverrides,
      })
      onNotify(
        'success',
        `Excel Rekap 12 Bulan (${year}) Diunduh`,
        `${fileName} — lengkap sheet 01_${year} s.d. 12_${year}.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengekspor Excel Tahunan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyusun Excel 12 bulan.'
      )
    } finally {
      setExportingMode(null)
    }
  }

  return (
    <div className="stagger-children space-y-5">
      {/* HEADER & FILTER CONTROL PANEL */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
                  Rekap Ceklis Hari &amp; Jam Lembur {year}
                </h2>
                {isAdmin ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--bps-green-soft)',
                      color: 'var(--bps-green)',
                    }}
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Akses Edit Admin
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      color: 'var(--ink-secondary)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Mode Lihat (Pegawai)
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {isAdmin
                  ? 'Klik sel tanggal untuk tambah/edit jam lembur, atau klik angka tanggal di header untuk atur Hari Libur Nasional/Cuti Bersama.'
                  : 'Rekap otomatis hari & jam lembur pegawai sesuai kalender hari libur. Hanya Admin yang dapat mengedit atau mengunduh rekap.'}
              </p>
            </div>
          </div>

          {/* Year Switcher */}
          <div className="flex shrink-0 items-center gap-2 self-start lg:self-center">
            <div
              className="inline-flex items-center gap-1 rounded-xl p-1"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
              }}
            >
              <button
                type="button"
                onClick={() => setYear((y) => y - 1)}
                aria-label="Tahun sebelumnya"
                className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: 'var(--surface-solid)', color: 'var(--ink-primary)' }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                className="font-mono-tabular min-w-[60px] text-center text-sm font-bold"
                style={{ color: 'var(--ink-primary)' }}
              >
                {year}
              </span>
              <button
                type="button"
                onClick={() => setYear((y) => y + 1)}
                aria-label="Tahun berikutnya"
                className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: 'var(--surface-solid)', color: 'var(--ink-primary)' }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 12-Month Sheet Switcher Strip (01_YYYY .. 12_YYYY) */}
        <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
          {MONTH_SHORT.map((label, idx) => {
            const active = idx === monthIndex
            const hasData = monthActivityCounts[idx] > 0
            return (
              <button
                key={label}
                type="button"
                onClick={() => setMonthIndex(idx)}
                className="pill-btn relative flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: active ? 'var(--accent-gradient)' : 'var(--surface-secondary)',
                  color: active ? '#FFFFFF' : 'var(--ink-primary)',
                  border: active ? '1px solid transparent' : '1px solid var(--separator)',
                }}
              >
                <span>{label}</span>
                {hasData && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: active ? '#FFFFFF' : '#84C441',
                    }}
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Search, Filter Kategori, Show All Toggle & Admin Export Buttons */}
        <div
          className="mt-4 flex flex-col gap-3 pt-4 lg:flex-row lg:items-center lg:justify-between"
          style={{ borderTop: '1px solid var(--separator)' }}
        >
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--ink-tertiary)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pegawai..."
                aria-label="Cari pegawai pada rekap ceklis"
                className="input-hig pl-10"
              />
            </div>

            <div
              className="grid w-full grid-cols-3 rounded-xl p-1 sm:inline-flex sm:w-auto"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
              }}
              role="group"
              aria-label="Filter PNS atau PPPK"
            >
              {(['ALL', 'PNS', 'PPPK'] as const).map((opt) => {
                const active = filterKategori === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFilterKategori(opt)}
                    className="pill-btn min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: active ? 'var(--surface-solid)' : 'transparent',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {opt === 'ALL' ? 'Semua' : opt}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowAllPegawai((prev) => !prev)}
              className="pill-btn inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: showAllPegawai
                  ? 'var(--bps-blue-soft)'
                  : 'var(--surface-secondary)',
                color: showAllPegawai ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                border: `1px solid ${showAllPegawai ? 'var(--bps-blue)' : 'var(--separator)'}`,
              }}
              title="Tampilkan seluruh master pegawai (memudahkan Admin mengisi pegawai yang belum lembur bulan ini)"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showAllPegawai
                  ? `Semua Pegawai (${pegawaiList.length})`
                  : `Hanya yang Lembur (${activeEmployeeCount})`}
              </span>
            </button>
          </div>

          {/* Export & Print Buttons — KHUSUS ADMIN */}
          {isAdmin ? (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                type="button"
                disabled={exportingMode !== null}
                onClick={handleDownloadMonthExcel}
                className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                style={{ color: 'var(--bps-green)' }}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>
                  {exportingMode === 'month' ? 'Menyiapkan...' : `Excel ${MONTH_SHORT[monthIndex]}`}
                </span>
              </button>
              <button
                type="button"
                disabled={exportingMode !== null}
                onClick={handleDownloadYearExcel}
                className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                style={{ color: 'var(--bps-blue)' }}
                title="Unduh 1 workbook Excel lengkap berisi 12 sheet (01 s.d. 12)"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{exportingMode === 'year' ? 'Menyiapkan...' : `Excel 12 Bln`}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrint(true)}
                className="btn-prominent col-span-2 min-h-[40px] px-3.5 py-2 text-xs sm:col-span-1 sm:text-sm"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Cetak PDF</span>
              </button>
            </div>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                color: 'var(--ink-tertiary)',
                border: '1px solid var(--separator)',
              }}
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Edit &amp; Ekspor Excel khusus Admin</span>
            </div>
          )}
        </div>
      </section>

      {/* INTERACTIVE CALENDAR MATRIX (Identik 01 Ceklist Hari Lembur + Jam Lembur Total Rapi) */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
          style={{ borderBottom: '1px solid var(--separator)' }}
        >
          <div>
            <h3 className="text-sm font-bold sm:text-base" style={{ color: 'var(--ink-primary)' }}>
              Bulan {MONTH_NAMES_ID[monthIndex]} {year}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
              Geser tabel ke samping untuk melihat tanggal 1–{calendarDays.length} • Total{' '}
              <strong style={{ color: 'var(--bps-blue)' }}>
                {formatRekapHours(grandTotalHours) || '0'} Jam
              </strong>{' '}
              ({activeEmployeeCount} pegawai aktif lembur)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-secondary)' }}>
              <span
                className="inline-block h-3.5 w-3.5 rounded-sm border border-black/20"
                style={{ backgroundColor: '#84C441' }}
              />
              Ada Lembur
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-red-600">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
              Sabtu / Minggu / Libur
            </span>
          </div>
        </div>

        <div className="glass-scroll overflow-x-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead>
              {/* Row 1: No | Nama | Tanggal (colSpan) | Jam Lembur Total */}
              <tr style={{ backgroundColor: 'rgba(251, 229, 214, 0.85)', color: '#182538' }}>
                <th
                  rowSpan={3}
                  className="sticky left-0 z-20 w-10 border border-black/20 px-2 py-2 text-center font-bold"
                  style={{ backgroundColor: '#FBE5D6' }}
                >
                  No
                </th>
                <th
                  rowSpan={3}
                  className="sticky left-10 z-20 min-w-[175px] max-w-[230px] border border-black/20 px-3 py-2 text-left font-bold shadow-[2px_0_6px_rgba(0,0,0,0.06)] sm:min-w-[215px]"
                  style={{ backgroundColor: '#FBE5D6' }}
                >
                  Nama Pegawai
                </th>
                <th
                  colSpan={calendarDays.length}
                  className="border border-black/20 px-2 py-1.5 text-center font-bold tracking-wide"
                  style={{ backgroundColor: '#FBE5D6' }}
                >
                  Tanggal ({MONTH_NAMES_ID[monthIndex]} {year})
                </th>
                <th
                  rowSpan={3}
                  className="sticky right-0 z-20 w-[76px] border border-black/25 px-2 py-2 text-center text-[11px] font-extrabold leading-tight shadow-[-2px_0_6px_rgba(0,0,0,0.06)]"
                  style={{ backgroundColor: '#F4D6C1', color: '#182538' }}
                >
                  Jam
                  <br />
                  Lembur
                  <br />
                  Total
                </th>
              </tr>

              {/* Row 2: Day Numbers 1..31 (clickable by Admin to toggle Hari Libur) */}
              <tr style={{ backgroundColor: '#FBE5D6' }}>
                {calendarDays.map((d) => (
                  <th
                    key={`num-${d.iso}`}
                    className="w-8 min-w-[32px] border border-black/20 p-0 text-center"
                  >
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => openHolidayEditor(d)}
                        title={
                          d.holidayName
                            ? `${d.day} ${MONTH_NAMES_ID[monthIndex]}: ${d.holidayName} (Klik untuk ubah)`
                            : `${d.dayName}, ${d.day} ${MONTH_NAMES_ID[monthIndex]} (Klik untuk tandai Hari Libur)`
                        }
                        className="flex h-7 w-full items-center justify-center text-[11px] font-bold transition-colors hover:bg-black/10"
                        style={{ color: d.isRed ? '#DC2626' : '#182538' }}
                      >
                        {d.day}
                      </button>
                    ) : (
                      <div
                        title={d.holidayName ?? `${d.dayName}, ${d.day} ${MONTH_NAMES_ID[monthIndex]}`}
                        className="flex h-7 w-full items-center justify-center text-[11px] font-bold"
                        style={{ color: d.isRed ? '#DC2626' : '#182538' }}
                      >
                        {d.day}
                      </div>
                    )}
                  </th>
                ))}
              </tr>

              {/* Row 3: Vertical Rotated Day Names (Senin..Minggu, Red for Weekend/Holiday) */}
              <tr style={{ backgroundColor: '#FBE5D6' }}>
                {calendarDays.map((d) => (
                  <th
                    key={`day-${d.iso}`}
                    title={d.holidayName ?? d.dayName}
                    className="h-[58px] w-8 min-w-[32px] border border-black/20 px-0 py-1 align-middle"
                  >
                    <div
                      className="mx-auto select-none whitespace-nowrap text-[10px]"
                      style={{
                        writingMode: 'vertical-rl',
                        transform: 'rotate(180deg)',
                        fontWeight: d.isRed ? 700 : 500,
                        color: d.isRed ? '#DC2626' : '#182538',
                      }}
                    >
                      {d.dayName}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={calendarDays.length + 3}
                    className="px-6 py-10 text-center text-sm"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Belum ada catatan lembur pada bulan{' '}
                    <strong>
                      {MONTH_NAMES_ID[monthIndex]} {year}
                    </strong>
                    .
                    {isAdmin && !showAllPegawai && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setShowAllPegawai(true)}
                          className="btn-secondary text-xs"
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tampilkan Semua Pegawai untuk Input Manual</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => {
                  const highlightOwn = isOwnRow(row)
                  const rowBg = highlightOwn ? 'var(--surface-selected)' : 'var(--surface-solid)'
                  return (
                    <tr
                      key={row.pegawaiId}
                      className="transition-colors hover:bg-[var(--surface-hover)]"
                      style={{ backgroundColor: rowBg }}
                    >
                      <td
                        className="font-mono-tabular sticky left-0 z-10 border px-2 py-2 text-center font-medium"
                        style={{
                          backgroundColor: rowBg,
                          borderColor: 'var(--separator-strong)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {idx + 1}
                      </td>
                      <td
                        className="sticky left-10 z-10 border px-3 py-2 shadow-[2px_0_6px_rgba(0,0,0,0.05)]"
                        style={{
                          backgroundColor: rowBg,
                          borderColor: 'var(--separator-strong)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="truncate text-xs font-semibold"
                            style={{ color: 'var(--ink-primary)' }}
                            title={`${row.nama} • NIP. ${row.nip}`}
                          >
                            {row.nama}
                          </span>
                          <KepegawaianBadge status={row.status_kepegawaian} />
                        </div>
                      </td>

                      {calendarDays.map((d) => {
                        const hrs = row.hoursByIso[d.iso] ?? 0
                        const filled = hrs > 0
                        return (
                          <td
                            key={`${row.pegawaiId}-${d.iso}`}
                            className="border p-0 text-center"
                            style={{
                              borderColor: 'var(--separator-strong)',
                              backgroundColor: filled
                                ? '#84C441'
                                : d.isRed
                                  ? 'rgba(220, 38, 38, 0.045)'
                                  : 'transparent',
                            }}
                          >
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => openCellEditor(row, d)}
                                title={`${row.nama} • ${d.dayName}, ${d.day} ${MONTH_NAMES_ID[monthIndex]} ${year}: ${
                                  filled ? `${formatRekapHours(hrs)} jam` : 'Kosong'
                                } (Klik untuk edit)`}
                                className="font-mono-tabular flex h-9 w-full items-center justify-center text-xs font-bold transition-transform hover:scale-105 active:scale-95"
                                style={{
                                  color: filled ? '#0F172A' : 'transparent',
                                }}
                              >
                                {filled ? formatRekapHours(hrs) : '+'}
                              </button>
                            ) : (
                              <div
                                title={
                                  filled
                                    ? `${row.nama} • ${d.day} ${MONTH_NAMES_ID[monthIndex]}: ${formatRekapHours(hrs)} jam`
                                    : undefined
                                }
                                className="font-mono-tabular flex h-9 w-full items-center justify-center text-xs font-bold"
                                style={{ color: filled ? '#0F172A' : 'transparent' }}
                              >
                                {filled ? formatRekapHours(hrs) : ''}
                              </div>
                            )}
                          </td>
                        )
                      })}

                      {/* Sticky Jam Lembur Total Column — Rapi & Menonjol */}
                      <td
                        className="font-mono-tabular sticky right-0 z-10 border px-2 py-2 text-center text-xs font-extrabold shadow-[-2px_0_6px_rgba(0,0,0,0.05)]"
                        style={{
                          backgroundColor:
                            row.totalHours > 0 ? 'var(--bps-blue-soft)' : 'var(--surface-secondary)',
                          borderColor: 'var(--separator-strong)',
                          color: row.totalHours > 0 ? 'var(--bps-blue)' : 'var(--ink-tertiary)',
                        }}
                      >
                        {formatRekapHours(row.totalHours) || '0'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>

            {/* Grand Total Row */}
            <tfoot>
              <tr>
                <td
                  colSpan={calendarDays.length + 2}
                  className="border px-4 py-2.5 text-right text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    borderColor: 'var(--separator-strong)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  Total Jam Lembur Bulan {MONTH_NAMES_ID[monthIndex]} {year}
                </td>
                <td
                  className="font-mono-tabular sticky right-0 z-10 border px-2 py-2.5 text-center text-sm font-extrabold shadow-[-2px_0_6px_rgba(0,0,0,0.06)]"
                  style={{
                    backgroundColor: 'var(--bps-blue)',
                    borderColor: 'var(--bps-blue)',
                    color: '#FFFFFF',
                  }}
                >
                  {formatRekapHours(grandTotalHours) || '0'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Month Holidays Legend Footer */}
        {monthHolidays.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2 px-4 py-3 text-xs sm:px-5"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              borderTop: '1px solid var(--separator)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 font-bold text-red-600">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Hari Libur / Cuti Bersama:
            </span>
            {monthHolidays.map((h) => (
              <span
                key={h.iso}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--bps-red-soft)',
                  color: 'var(--bps-red)',
                }}
              >
                {h.day} {MONTH_SHORT[monthIndex]} — {h.holidayName}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* ADMIN CELL EDITOR MODAL */}
      {isAdmin &&
        cellEdit &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4"
            style={{ backgroundColor: 'rgba(12, 18, 29, 0.50)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Edit jam lembur pada rekap ceklis"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !savingCell) setCellEdit(null)
            }}
          >
            <div className="liquid-glass-elevated animate-modal-in w-full max-w-md rounded-3xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                    {cellEdit.row.nama}
                  </p>
                  <p
                    className="text-xs font-medium"
                    style={{ color: cellEdit.day.isRed ? 'var(--bps-red)' : 'var(--ink-secondary)' }}
                  >
                    {formatHariTanggalIndonesia(cellEdit.day.iso)}
                    {cellEdit.day.holidayName ? ` • ${cellEdit.day.holidayName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingCell}
                  onClick={() => setCellEdit(null)}
                  className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <span
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Pilih Cepat Jam Lembur (Maks. 8 Jam)
                  </span>
                  <div className="grid grid-cols-7 gap-1.5">
                    {QUICK_HOURS.map((h) => {
                      const active = Number(editHoursInput.replace(',', '.')) === h
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setEditHoursInput(String(h))}
                          className="pill-btn font-mono-tabular flex h-9 items-center justify-center rounded-xl text-xs font-bold"
                          style={{
                            backgroundColor: active ? '#84C441' : 'var(--surface-secondary)',
                            color: active ? '#0F172A' : 'var(--ink-primary)',
                            border: active
                              ? '1.5px solid #4D7C0F'
                              : '1px solid var(--separator)',
                          }}
                        >
                          {h}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="rekap-cell-hours"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Jumlah Jam (0 – 8, bisa desimal mis. 4.5)
                  </label>
                  <input
                    id="rekap-cell-hours"
                    type="number"
                    step="0.5"
                    min="0"
                    max={MAX_OVERTIME_HOURS}
                    value={editHoursInput}
                    onChange={(e) => setEditHoursInput(e.target.value)}
                    className="input-hig font-mono-tabular"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rekap-cell-uraian"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Uraian Singkat Kegiatan
                  </label>
                  <input
                    id="rekap-cell-uraian"
                    type="text"
                    value={editUraianInput}
                    onChange={(e) => setEditUraianInput(e.target.value)}
                    className="input-hig"
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                {cellEdit.currentHours > 0 ? (
                  <button
                    type="button"
                    disabled={savingCell}
                    onClick={() => void handleSaveCellHours(0)}
                    className="btn-icon-danger inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--bps-red-soft)',
                      color: 'var(--bps-red)',
                      border: '1px solid var(--bps-red)',
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Kosongkan</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingCell}
                    onClick={() => setCellEdit(null)}
                    className="btn-secondary flex-1 sm:flex-none"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={savingCell}
                    onClick={() => void handleSaveCellHours()}
                    className="btn-prominent flex-1 sm:flex-none"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>{savingCell ? 'Menyimpan...' : 'Simpan'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ADMIN HOLIDAY TOGGLE MODAL */}
      {isAdmin &&
        holidayEdit &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4"
            style={{ backgroundColor: 'rgba(12, 18, 29, 0.50)' }}
            role="dialog"
            aria-modal="true"
            aria-label="Atur status hari libur tanggal"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setHolidayEdit(null)
            }}
          >
            <div className="liquid-glass-elevated animate-modal-in w-full max-w-sm rounded-3xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                    Atur Tanggal Merah / Hari Libur
                  </p>
                  <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    {formatHariTanggalIndonesia(holidayEdit.day.iso)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHolidayEdit(null)}
                  className="btn-icon-accent flex h-8 w-8 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4">
                <label
                  htmlFor="holiday-label-input"
                  className="mb-1 block text-xs font-semibold"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Keterangan Hari Libur / Cuti Bersama
                </label>
                <input
                  id="holiday-label-input"
                  type="text"
                  value={holidayLabelInput}
                  onChange={(e) => setHolidayLabelInput(e.target.value)}
                  placeholder="Contoh: Cuti Bersama Natal"
                  className="input-hig"
                />
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                {holidayEdit.day.isHoliday && (
                  <button
                    type="button"
                    onClick={() => handleSaveHolidayToggle(false)}
                    className="btn-secondary w-full sm:w-auto"
                    style={{ color: 'var(--bps-red)' }}
                  >
                    Hapus Libur
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSaveHolidayToggle(true)}
                  className="btn-prominent w-full sm:w-auto"
                >
                  Tandai Tanggal Merah
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* A4 LANDSCAPE PRINT PREVIEW (ADMIN) */}
      <PrintModal
        open={showPrint}
        title={`Rekap Hari Lembur ${MONTH_NAMES_ID[monthIndex]} ${year}`}
        subtitle={`A4 Landscape • ${activeEmployeeCount} Pegawai • Total ${formatRekapHours(grandTotalHours) || '0'} Jam`}
        canEditContent={isAdmin}
        landscape
        onClose={() => setShowPrint(false)}
      >
        <RekapCeklisPrint
          year={year}
          monthIndex={monthIndex}
          rows={visibleRows}
          overrides={holidayOverrides}
        />
      </PrintModal>
    </div>
  )
}
