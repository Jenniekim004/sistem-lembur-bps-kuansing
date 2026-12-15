'use client'

import { useMemo, useState } from 'react'
import {
  ArrowUpDown,
  Calendar,
  Check,
  Clock,
  FileSpreadsheet,
  ImageIcon,
  Layers,
  Minus,
  Pencil,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { downloadLaporanLemburExcel } from '@backend/exporters/excelExport'
import {
  formatHariTanggalIndonesia,
  formatHoursLabel,
  formatUraianRingkasSptpl,
  normalizeNip,
  parseTimeToMinutes,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { ConfirmDialog } from '@frontend/components/Common/ConfirmDialog'
import { EditLaporanModal } from '@frontend/components/Common/EditLaporanModal'
import { GlassSelect, type GlassSelectOption } from '@frontend/components/Common/GlassSelect'
import { KepegawaianBadge, LaporanStatusBadge } from '@frontend/components/Common/StatusBadge'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { LaporanLemburPrint } from '@frontend/components/PrintTemplates/LaporanLemburPrint'
import type { KepalaBpsInfo, LaporanLembur, Pegawai, StatusKepegawaian } from '@shared/types'

type ArchiveSortKey =
  | 'created_desc'
  | 'tanggal_desc'
  | 'tanggal_asc'
  | 'jam_asc'
  | 'jam_desc'
  | 'durasi_desc'
  | 'durasi_asc'
  | 'nama_asc'

const SORT_OPTIONS: GlassSelectOption[] = [
  {
    value: 'created_desc',
    label: 'Terbaru Dikirim',
    subtitle: 'Laporan paling baru masuk tampil paling atas',
    badge: 'Terbaru',
    badgeTone: 'violet',
  },
  {
    value: 'tanggal_desc',
    label: 'Tanggal Lembur (Terbaru)',
    subtitle: 'Urut dari tanggal lembur terbaru ke lama',
  },
  {
    value: 'tanggal_asc',
    label: 'Tanggal Lembur (Terlama)',
    subtitle: 'Urut dari tanggal lembur lama ke terbaru',
  },
  {
    value: 'jam_asc',
    label: 'Jam Mulai (Pagi → Malam)',
    subtitle: 'Urut dari jam datang paling awal (00:00–23:59)',
    badge: 'Jam ↑',
    badgeTone: 'green',
  },
  {
    value: 'jam_desc',
    label: 'Jam Mulai (Malam → Pagi)',
    subtitle: 'Urut dari jam datang paling malam (23:59–00:00)',
    badge: 'Jam ↓',
    badgeTone: 'amber',
  },
  {
    value: 'durasi_desc',
    label: 'Durasi Jam (Terbanyak)',
    subtitle: 'Urut dari total jam lembur tertinggi',
  },
  {
    value: 'durasi_asc',
    label: 'Durasi Jam (Tersedikit)',
    subtitle: 'Urut dari total jam lembur terendah',
  },
  {
    value: 'nama_asc',
    label: 'Nama Pegawai (A → Z)',
    subtitle: 'Urut alfabetis nama pegawai',
  },
]

function formatSubmittedTimestamp(iso: string | undefined): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  try {
    const datePart = dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })
    const timePart = dt.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    return `${datePart}, ${timePart.replace('.', ':')} WIB`
  } catch {
    return ''
  }
}

interface ArchiveModuleProps {
  laporanList: LaporanLembur[]
  kepalaBps: KepalaBpsInfo
  loading: boolean
  loggedInPegawai?: Pegawai | null
  isLiveSupabase?: boolean
  isAdmin?: boolean
  onRefresh?: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

export function ArchiveModule({
  laporanList,
  kepalaBps,
  loading,
  loggedInPegawai = null,
  isLiveSupabase = true,
  isAdmin = false,
  onRefresh,
  onNotify,
}: ArchiveModuleProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterDate, setFilterDate] = useState('')
  const [filterKategori, setFilterKategori] = useState<'ALL' | StatusKepegawaian>('ALL')
  const [sortBy, setSortBy] = useState<ArchiveSortKey>('created_desc')
  const [embedPhotosInExcel, setEmbedPhotosInExcel] = useState(true)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [exportingKey, setExportingKey] = useState<string | null>(null)
  const [printBatch, setPrintBatch] = useState<LaporanLembur[] | null>(null)
  const [editTarget, setEditTarget] = useState<LaporanLembur | null>(null)
  const [deleteTargets, setDeleteTargets] = useState<LaporanLembur[] | null>(null)
  const [deleting, setDeleting] = useState(false)

  const canEditLaporan = (item: LaporanLembur): boolean => {
    if (isAdmin) return true
    if (!loggedInPegawai) return false
    return (
      item.pegawai_id === loggedInPegawai.id ||
      normalizeNip(item.nip_pegawai) === normalizeNip(loggedInPegawai.nip)
    )
  }

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = laporanList.filter((item) => {
      if (filterKategori !== 'ALL' && item.status_kepegawaian !== filterKategori) return false
      if (filterDate && item.tanggal !== filterDate) return false
      if (!q) return true
      return (
        item.nama_pegawai.toLowerCase().includes(q) ||
        item.nip_pegawai.toLowerCase().includes(q) ||
        item.uraian_kegiatan.toLowerCase().includes(q) ||
        item.output_dicapai.toLowerCase().includes(q) ||
        item.kode_akun.toLowerCase().includes(q)
      )
    })

    const getCreatedMs = (l: LaporanLembur) => {
      const ts = new Date(l.updated_at || l.created_at || 0).getTime()
      return Number.isNaN(ts) ? 0 : ts
    }

    const getStartMin = (l: LaporanLembur) => parseTimeToMinutes(l.jam_datang) ?? -1

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'created_desc': {
          const diff = getCreatedMs(b) - getCreatedMs(a)
          if (diff !== 0) return diff
          const dateCmp = b.tanggal.localeCompare(a.tanggal)
          return dateCmp !== 0 ? dateCmp : getStartMin(b) - getStartMin(a)
        }
        case 'tanggal_desc': {
          const dateCmp = b.tanggal.localeCompare(a.tanggal)
          if (dateCmp !== 0) return dateCmp
          const jamDiff = getStartMin(b) - getStartMin(a)
          return jamDiff !== 0 ? jamDiff : getCreatedMs(b) - getCreatedMs(a)
        }
        case 'tanggal_asc': {
          const dateCmp = a.tanggal.localeCompare(b.tanggal)
          if (dateCmp !== 0) return dateCmp
          const jamDiff = getStartMin(a) - getStartMin(b)
          return jamDiff !== 0 ? jamDiff : getCreatedMs(a) - getCreatedMs(b)
        }
        case 'jam_asc': {
          const jamDiff = getStartMin(a) - getStartMin(b)
          if (jamDiff !== 0) return jamDiff
          return b.tanggal.localeCompare(a.tanggal)
        }
        case 'jam_desc': {
          const jamDiff = getStartMin(b) - getStartMin(a)
          if (jamDiff !== 0) return jamDiff
          return b.tanggal.localeCompare(a.tanggal)
        }
        case 'durasi_desc': {
          const durDiff = Number(b.jumlah_jam || 0) - Number(a.jumlah_jam || 0)
          if (durDiff !== 0) return durDiff
          return getCreatedMs(b) - getCreatedMs(a)
        }
        case 'durasi_asc': {
          const durDiff = Number(a.jumlah_jam || 0) - Number(b.jumlah_jam || 0)
          if (durDiff !== 0) return durDiff
          return getCreatedMs(b) - getCreatedMs(a)
        }
        case 'nama_asc': {
          const nameCmp = a.nama_pegawai.localeCompare(b.nama_pegawai, 'id')
          return nameCmp !== 0 ? nameCmp : b.tanggal.localeCompare(a.tanggal)
        }
        default:
          return 0
      }
    })
  }, [laporanList, searchQuery, filterDate, filterKategori, sortBy])

  const filteredIds = useMemo(() => filteredReports.map((r) => r.id), [filteredReports])

  const allFilteredSelected = useMemo(
    () => filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id)),
    [filteredIds, selectedIds]
  )

  const someFilteredSelected = useMemo(
    () => filteredIds.some((id) => selectedIds.includes(id)) && !allFilteredSelected,
    [filteredIds, selectedIds, allFilteredSelected]
  )

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds)
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])))
    }
  }

  const selectedItems = useMemo(
    () => laporanList.filter((l) => selectedIds.includes(l.id)),
    [laporanList, selectedIds]
  )

  const selectedSingleEmployee = useMemo(() => {
    if (selectedItems.length === 0) return true
    const firstNip = selectedItems[0].nip_pegawai
    return selectedItems.every((i) => i.nip_pegawai === firstNip)
  }, [selectedItems])

  const totalJamFiltered = useMemo(
    () => filteredReports.reduce((sum, r) => sum + Number(r.jumlah_jam || 0), 0),
    [filteredReports]
  )

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExportExcel = async (items: LaporanLembur[], key: string) => {
    setExportingKey(key)
    try {
      const fileName = await downloadLaporanLemburExcel(items, {
        embedUploadedPhotos: embedPhotosInExcel,
        kepalaBps,
      })
      onNotify(
        'success',
        'File Excel Laporan Lembur Diunduh',
        `${fileName} (${embedPhotosInExcel ? 'termasuk foto & spasi baris Foto 1–4' : 'dengan spasi baris kosong Foto 1–4 siap tempel manual'})`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mengekspor Excel',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyusun berkas .xlsx.'
      )
    } finally {
      setExportingKey(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTargets || deleteTargets.length === 0) return
    const itemsToDelete = deleteTargets
    setDeleteTargets(null)
    setDeleting(true)
    try {
      let totalPhotos = 0
      for (const item of itemsToDelete) {
        totalPhotos += await repository.deleteLaporanLembur(item.id, item.foto_urls)
      }
      const deletedSet = new Set(itemsToDelete.map((i) => i.id))
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)))
      await onRefresh?.()
      onNotify(
        'success',
        itemsToDelete.length === 1
          ? 'Laporan Lembur Dihapus'
          : `${itemsToDelete.length} Laporan Lembur Dihapus`,
        totalPhotos > 0
          ? `${totalPhotos} foto dokumentasi ikut dibersihkan dari Supabase Storage.`
          : 'Data berhasil dihapus dari database.'
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menghapus Laporan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus laporan.'
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="stagger-children space-y-5">
      {/* Filter & Excel Settings Card */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--ink-tertiary)' }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pegawai, NIP, uraian kegiatan, atau kode akun..."
              aria-label="Cari arsip laporan lembur"
              className="input-hig pl-10"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative flex w-full items-center sm:w-auto">
              <Calendar
                className="pointer-events-none absolute left-3 h-4 w-4"
                style={{ color: 'var(--ink-tertiary)' }}
                aria-hidden="true"
              />
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                aria-label="Filter tanggal lembur"
                className="input-hig w-full pl-9 pr-3 sm:w-auto"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  aria-label="Hapus filter tanggal"
                  className="ml-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="w-full sm:w-[228px]">
              <GlassSelect
                value={sortBy}
                options={SORT_OPTIONS}
                compact
                ariaLabel="Urutkan arsip laporan"
                placeholder="Urutkan..."
                onChange={(val) => setSortBy(val as ArchiveSortKey)}
              />
            </div>

            <div
              className="grid w-full grid-cols-3 rounded-xl p-1 sm:inline-flex sm:w-auto"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
              }}
              role="group"
              aria-label="Filter status kepegawaian"
            >
              {(['ALL', 'PNS', 'PPPK'] as const).map((opt) => {
                const active = filterKategori === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFilterKategori(opt)}
                    className="pill-btn min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold"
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
          </div>
        </div>

        {/* Quick Sort Pills (Terbaru & Jam) + Admin Select All + Excel Preference */}
        <div
          className="mt-4 flex flex-col gap-3 pt-3 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
          style={{ borderTop: '1px solid var(--separator)', color: 'var(--ink-secondary)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && filteredReports.length > 0 && (
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="pill-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: allFilteredSelected
                    ? 'var(--bps-blue)'
                    : someFilteredSelected
                      ? 'var(--bps-blue-soft)'
                      : 'var(--surface-secondary)',
                  color: allFilteredSelected
                    ? '#FFFFFF'
                    : someFilteredSelected
                      ? 'var(--bps-blue)'
                      : 'var(--ink-primary)',
                  border: `1px solid ${
                    allFilteredSelected || someFilteredSelected
                      ? 'var(--bps-blue)'
                      : 'var(--separator-strong)'
                  }`,
                }}
              >
                <span
                  className="flex h-4 w-4 items-center justify-center rounded border"
                  style={{
                    backgroundColor: allFilteredSelected
                      ? '#FFFFFF'
                      : someFilteredSelected
                        ? 'var(--bps-blue)'
                        : 'transparent',
                    borderColor: allFilteredSelected
                      ? '#FFFFFF'
                      : someFilteredSelected
                        ? 'var(--bps-blue)'
                        : 'var(--separator-strong)',
                    color: allFilteredSelected ? 'var(--bps-blue)' : '#FFFFFF',
                  }}
                >
                  {allFilteredSelected ? (
                    <Check className="h-3 w-3" strokeWidth={3} />
                  ) : someFilteredSelected ? (
                    <Minus className="h-3 w-3" strokeWidth={3} />
                  ) : null}
                </span>
                <span>
                  {allFilteredSelected
                    ? `Batal Pilih Semua (${filteredReports.length})`
                    : `Pilih Semua (${filteredReports.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setSortBy((prev) => (prev === 'jam_asc' ? 'jam_desc' : 'jam_asc'))
              }
              className="pill-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor:
                  sortBy === 'jam_asc' || sortBy === 'jam_desc'
                    ? 'var(--bps-blue-soft)'
                    : 'var(--surface-secondary)',
                color:
                  sortBy === 'jam_asc' || sortBy === 'jam_desc'
                    ? 'var(--bps-blue)'
                    : 'var(--ink-secondary)',
                border:
                  sortBy === 'jam_asc' || sortBy === 'jam_desc'
                    ? '1px solid var(--bps-blue)'
                    : '1px solid var(--separator)',
              }}
              title="Urutkan berdasarkan jam datang (Pagi ↔ Malam)"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {sortBy === 'jam_asc'
                  ? 'Jam: Pagi → Malam'
                  : sortBy === 'jam_desc'
                    ? 'Jam: Malam → Pagi'
                    : 'Urutkan Jam'}
              </span>
            </button>

            <span className="px-1">
              <strong style={{ color: 'var(--ink-primary)' }}>{filteredReports.length}</strong>{' '}
              laporan •{' '}
              <strong className="font-mono-tabular" style={{ color: 'var(--bps-blue)' }}>
                {formatHoursLabel(totalJamFiltered)}
              </strong>
            </span>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 font-medium" style={{ color: 'var(--ink-primary)' }}>
            <input
              type="checkbox"
              checked={embedPhotosInExcel}
              onChange={(e) => setEmbedPhotosInExcel(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--bps-blue)]"
            />
            <span>Sertakan foto di Excel (spasi baris Foto 1–4 tetap disediakan)</span>
          </label>
        </div>
      </section>

      {/* Multi-date Combined Export Floating Bar (when 2+ reports checked) */}
      {selectedItems.length > 0 && (
        <div className="liquid-glass-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Layers className="h-4 w-4 shrink-0" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
            <div>
              <strong style={{ color: 'var(--ink-primary)' }}>
                {selectedItems.length} laporan dipilih
              </strong>
              {!selectedSingleEmployee && (
                <span className="ml-2 font-medium" style={{ color: 'var(--bps-orange)' }}>
                  {isAdmin
                    ? '(Siap hapus massal • Untuk Excel/PDF gabungan, pilih dari 1 pegawai yang sama)'
                    : '(Pilih laporan dari 1 pegawai yang sama untuk digabung dalam 1 lembar laporan)'}
                </span>
              )}
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
            >
              Batal Pilih
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTargets(selectedItems)}
                className="btn-icon-danger inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:text-sm"
                style={{
                  backgroundColor: 'var(--bps-red-soft)',
                  color: 'var(--bps-red)',
                  border: '1px solid var(--bps-red)',
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{deleting ? 'Menghapus...' : `Hapus (${selectedItems.length})`}</span>
              </button>
            )}
            <button
              type="button"
              disabled={!selectedSingleEmployee || exportingKey === 'batch'}
              onClick={() => handleExportExcel(selectedItems, 'batch')}
              className="btn-secondary col-span-2 min-h-[40px] px-3 py-2 text-xs sm:col-span-1 sm:text-sm"
              style={{ color: 'var(--bps-green)' }}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>
                {exportingKey === 'batch' ? 'Menyiapkan...' : 'Excel Gabungan (.xlsx)'}
              </span>
            </button>
            <button
              type="button"
              disabled={!selectedSingleEmployee}
              onClick={() => setPrintBatch(selectedItems)}
              className="btn-prominent col-span-2 min-h-[40px] px-3 py-2 text-xs sm:col-span-1 sm:text-sm"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Cetak PDF Gabungan</span>
            </button>
          </div>
        </div>
      )}

      {/* Report List / Table */}
      {loading ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
          Memuat arsip laporan lembur...
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
            Belum ada laporan lembur yang cocok
          </p>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            Ubah kata kunci pencarian atau isi laporan lembur baru melalui menu Absensi &amp; Laporan.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="surface-card hidden overflow-hidden rounded-2xl lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr
                    className="text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      color: 'var(--ink-secondary)',
                      borderBottom: '1px solid var(--separator)',
                    }}
                  >
                    <th className="w-12 px-3 py-3 text-center">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={handleToggleSelectAll}
                          aria-label={
                            allFilteredSelected
                              ? 'Batal pilih semua laporan'
                              : 'Pilih semua laporan untuk dihapus'
                          }
                          title={
                            allFilteredSelected
                              ? 'Batal pilih semua'
                              : `Pilih semua (${filteredReports.length} laporan)`
                          }
                          className="mx-auto flex h-5 w-5 items-center justify-center rounded-md border transition-transform active:scale-90"
                          style={{
                            backgroundColor:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--bps-blue)'
                                : 'var(--surface-solid)',
                            borderColor:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--bps-blue)'
                                : 'var(--separator-strong)',
                            color: '#FFFFFF',
                          }}
                        >
                          {allFilteredSelected ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : someFilteredSelected ? (
                            <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : null}
                        </button>
                      ) : (
                        'Pilih'
                      )}
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSortBy('nama_asc')}
                        className="inline-flex items-center gap-1 transition-colors hover:text-[var(--bps-blue)]"
                        title="Urutkan berdasarkan nama pegawai (A–Z)"
                      >
                        <span>Pegawai</span>
                        <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSortBy((prev) =>
                            prev === 'created_desc'
                              ? 'tanggal_desc'
                              : prev === 'tanggal_desc'
                                ? 'jam_asc'
                                : prev === 'jam_asc'
                                  ? 'jam_desc'
                                  : 'created_desc'
                          )
                        }
                        className="inline-flex items-center gap-1 transition-colors hover:text-[var(--bps-blue)]"
                        title="Klik untuk berganti urutan: Terbaru Dikirim → Tanggal → Jam Pagi/Malam"
                      >
                        <span>Tanggal &amp; Waktu</span>
                        <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Uraian &amp; Output</th>
                    <th className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setSortBy((prev) =>
                            prev === 'durasi_desc' ? 'durasi_asc' : 'durasi_desc'
                          )
                        }
                        className="inline-flex items-center gap-1 transition-colors hover:text-[var(--bps-blue)]"
                        title="Urutkan berdasarkan durasi jam lembur"
                      >
                        <span>Durasi</span>
                        <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Cetak / Ekspor</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--separator)' }}>
                  {filteredReports.map((item) => {
                    const checked = selectedIds.includes(item.id)
                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-[var(--surface-hover)]"
                        style={{
                          backgroundColor: checked ? 'var(--surface-selected)' : 'transparent',
                        }}
                      >
                        <td className="px-3 py-3.5 text-center align-top">
                          <button
                            type="button"
                            onClick={() => toggleSelect(item.id)}
                            aria-label={`Pilih laporan ${item.nama_pegawai} tanggal ${item.tanggal}`}
                            aria-pressed={checked}
                            className="mx-auto mt-0.5 flex h-5 w-5 items-center justify-center rounded-md border"
                            style={{
                              backgroundColor: checked
                                ? 'var(--bps-blue)'
                                : 'var(--surface-solid)',
                              borderColor: checked
                                ? 'var(--bps-blue)'
                                : 'var(--separator-strong)',
                              color: '#FFFFFF',
                            }}
                          >
                            {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                              {item.nama_pegawai}
                            </span>
                            <KepegawaianBadge status={item.status_kepegawaian} />
                          </div>
                          <div className="font-mono-tabular mt-0.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                            NIP. {item.nip_pegawai} • Gol. {item.golongan}
                          </div>
                          <div className="mt-0.5 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
                            {item.jabatan}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 align-top">
                          <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                            {formatHariTanggalIndonesia(item.tanggal)}
                          </div>
                          <div className="font-mono-tabular mt-0.5 text-xs font-semibold" style={{ color: 'var(--bps-blue)' }}>
                            {item.jam_datang} – {item.jam_pulang ?? '...'} WIB
                          </div>
                          {formatSubmittedTimestamp(item.updated_at || item.created_at) && (
                            <div className="font-mono-tabular mt-0.5 text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                              Masuk: {formatSubmittedTimestamp(item.updated_at || item.created_at)}
                            </div>
                          )}
                          <div className="mt-1.5 flex items-center gap-2">
                            <LaporanStatusBadge status={item.status} />
                            <span
                              className="inline-flex items-center gap-1 text-xs"
                              style={{ color: 'var(--ink-tertiary)' }}
                            >
                              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              {item.foto_urls.length}
                            </span>
                          </div>
                        </td>
                        <td className="max-w-md px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="line-clamp-2 text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                              {formatUraianRingkasSptpl(item.uraian_kegiatan) || '—'}
                            </p>
                          </div>
                          {item.rincian_kegiatan && item.rincian_kegiatan.length > 0 && (
                            <span
                              className="mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                              style={{
                                backgroundColor: 'var(--bps-blue-soft)',
                                color: 'var(--bps-blue)',
                              }}
                            >
                              {item.rincian_kegiatan.length} Rincian Slot Jam
                            </span>
                          )}
                          {item.output_dicapai && (
                            <p className="mt-1 line-clamp-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                              <strong>Output:</strong> {formatUraianRingkasSptpl(item.output_dicapai)}
                            </p>
                          )}
                          <p className="font-mono-tabular mt-1 text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                            Akun: {item.kode_akun}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center align-top">
                          <span
                            className="font-mono-tabular inline-block rounded-lg px-2.5 py-1 text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--bps-blue-soft)',
                              color: 'var(--bps-blue)',
                            }}
                          >
                            {formatHoursLabel(item.jumlah_jam)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditLaporan(item) && (
                              <button
                                type="button"
                                onClick={() => setEditTarget(item)}
                                className="btn-secondary"
                                style={{ color: 'var(--bps-blue)' }}
                                title="Edit isi laporan (otomatis memperbarui Excel, PDF & SPTPL)"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={exportingKey === item.id}
                              onClick={() => handleExportExcel([item], item.id)}
                              className="btn-secondary"
                              style={{ color: 'var(--bps-green)' }}
                              title="Unduh format Excel Laporan Lembur BPS (.xlsx) beserta spasi foto"
                            >
                              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                              <span>{exportingKey === item.id ? '...' : 'Excel'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintBatch([item])}
                              className="btn-secondary"
                            >
                              <Printer className="h-4 w-4" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setDeleteTargets([item])}
                                aria-label={`Hapus laporan ${item.nama_pegawai} tanggal ${item.tanggal}`}
                                title="Hapus laporan beserta foto di Storage"
                                className="btn-icon-danger flex h-10 w-10 items-center justify-center rounded-xl"
                                style={{
                                  backgroundColor: 'var(--surface-solid)',
                                  color: 'var(--bps-red)',
                                  border: '1px solid var(--separator-strong)',
                                }}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 lg:hidden">
            {filteredReports.map((item) => {
              const checked = selectedIds.includes(item.id)
              return (
                <article
                  key={item.id}
                  className="surface-card rounded-2xl p-4"
                  style={checked ? { borderColor: 'var(--bps-blue)' } : undefined}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        aria-label={`Pilih laporan ${item.nama_pegawai}`}
                        aria-pressed={checked}
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                        style={{
                          backgroundColor: checked ? 'var(--bps-blue)' : 'var(--surface-solid)',
                          borderColor: checked ? 'var(--bps-blue)' : 'var(--separator-strong)',
                          color: '#FFFFFF',
                        }}
                      >
                        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                            {item.nama_pegawai}
                          </h3>
                          <KepegawaianBadge status={item.status_kepegawaian} />
                        </div>
                        <p className="font-mono-tabular mt-0.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                          NIP. {item.nip_pegawai} • Gol. {item.golongan}
                        </p>
                      </div>
                    </div>
                    <span
                      className="font-mono-tabular shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--bps-blue-soft)',
                        color: 'var(--bps-blue)',
                      }}
                    >
                      {formatHoursLabel(item.jumlah_jam)}
                    </span>
                  </div>

                  <div
                    className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    <span>{formatHariTanggalIndonesia(item.tanggal)}</span>
                    <span className="font-mono-tabular font-semibold" style={{ color: 'var(--bps-blue)' }}>
                      {item.jam_datang} – {item.jam_pulang ?? '...'} WIB
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.foto_urls.length} Foto
                    </span>
                    {formatSubmittedTimestamp(item.updated_at || item.created_at) && (
                      <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                        Masuk: {formatSubmittedTimestamp(item.updated_at || item.created_at)}
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                    {formatUraianRingkasSptpl(item.uraian_kegiatan) || 'Belum ada uraian kegiatan.'}
                  </p>
                  {item.rincian_kegiatan && item.rincian_kegiatan.length > 0 && (
                    <span
                      className="mt-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bps-blue-soft)',
                        color: 'var(--bps-blue)',
                      }}
                    >
                      {item.rincian_kegiatan.length} Rincian Slot Jam
                    </span>
                  )}

                  <div
                    className="mt-3 flex flex-col gap-2.5 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                    style={{ borderTop: '1px solid var(--separator)' }}
                  >
                    <LaporanStatusBadge status={item.status} />
                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      {canEditLaporan(item) && (
                        <button
                          type="button"
                          onClick={() => setEditTarget(item)}
                          className="btn-secondary min-h-[40px] flex-1 px-2.5 py-2 text-xs sm:flex-none sm:text-sm"
                          style={{ color: 'var(--bps-blue)' }}
                          title="Edit laporan ini lalu unduh Excel/PDF terbaru"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={exportingKey === item.id}
                        onClick={() => handleExportExcel([item], item.id)}
                        className="btn-secondary min-h-[40px] flex-1 px-2.5 py-2 text-xs sm:flex-none sm:text-sm"
                        style={{ color: 'var(--bps-green)' }}
                      >
                        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                        <span>{exportingKey === item.id ? '...' : 'Excel'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintBatch([item])}
                        className="btn-secondary min-h-[40px] flex-1 px-3 py-2 text-xs sm:flex-none sm:text-sm"
                      >
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setDeleteTargets([item])}
                          aria-label={`Hapus laporan ${item.nama_pegawai}`}
                          className="btn-icon-danger flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: 'var(--surface-solid)',
                            color: 'var(--bps-red)',
                            border: '1px solid var(--separator-strong)',
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteTargets !== null && deleteTargets.length > 0}
        title={
          deleteTargets && deleteTargets.length > 1
            ? `Hapus ${deleteTargets.length} Laporan Lembur?`
            : 'Hapus Laporan Lembur?'
        }
        description={
          deleteTargets && deleteTargets.length === 1
            ? `Laporan lembur ${deleteTargets[0].nama_pegawai} (${formatHariTanggalIndonesia(deleteTargets[0].tanggal)}) beserta ${deleteTargets[0].foto_urls.length} foto dokumentasinya di Supabase Storage akan dihapus permanen agar database & penyimpanan tetap lega.`
            : deleteTargets
              ? `${deleteTargets.length} laporan lembur terpilih beserta seluruh foto dokumentasinya di Supabase Storage akan dihapus permanen.`
              : ''
        }
        confirmLabel="Hapus Permanen"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargets(null)}
      />

      <EditLaporanModal
        laporan={editTarget}
        kepalaBps={kepalaBps}
        isLiveSupabase={isLiveSupabase}
        onClose={() => setEditTarget(null)}
        onSaved={async () => {
          await onRefresh?.()
        }}
        onNotify={onNotify}
      />

      <PrintModal
        open={printBatch !== null && printBatch.length > 0}
        title="Laporan Hasil Lembur"
        subtitle={
          printBatch && printBatch.length > 0
            ? `${printBatch[0].nama_pegawai} • ${printBatch.length} Hari Lembur`
            : undefined
        }
        canEditContent={isAdmin}
        onClose={() => setPrintBatch(null)}
      >
        {printBatch && <LaporanLemburPrint laporanList={printBatch} kepalaBps={kepalaBps} />}
      </PrintModal>
    </div>
  )
}
