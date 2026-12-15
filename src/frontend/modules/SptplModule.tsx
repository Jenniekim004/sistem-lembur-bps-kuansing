'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  Calendar,
  FileDown,
  FileSpreadsheet,
  Printer,
  Save,
  Trash2,
  Users,
} from 'lucide-react'
import { BPS_INFO } from '@shared/constants'
import {
  adaptSptplNomorKategori,
  formatHariTanggalIndonesia,
  formatHoursLabel,
  formatTanggalIndonesia,
  formatUraianRingkasSptpl,
  getDefaultSptplNomor,
  getHariIndonesia,
  getRecentWeekendIsoDate,
  getTodayIsoDate,
  isWeekendDate,
  syncNomorSuratYear,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { downloadSptplWord, type SptplWordPayload } from '@backend/exporters/wordExport'
import { AdminAuthCard } from '@frontend/components/Common/AdminAuthCard'
import { ConfirmDialog } from '@frontend/components/Common/ConfirmDialog'
import { KepegawaianBadge } from '@frontend/components/Common/StatusBadge'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { SptplPrint } from '@frontend/components/PrintTemplates/SptplPrint'
import type {
  AdminUser,
  KepalaBpsInfo,
  LaporanLembur,
  SptplArsip,
  SptplPegawaiEntry,
  StatusKepegawaian,
} from '@shared/types'

interface SptplModuleProps {
  adminUser: AdminUser | null
  isLiveSupabase: boolean
  laporanList: LaporanLembur[]
  sptplList: SptplArsip[]
  kepalaBps: KepalaBpsInfo
  onAuthenticated: (user: AdminUser) => void
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

interface ActivePrintData {
  nomorSurat: string
  tanggalSurat: string
  tanggalLembur: string
  kategori: StatusKepegawaian
  daftarPegawai: SptplPegawaiEntry[]
}

export function SptplModule({
  adminUser,
  isLiveSupabase,
  laporanList,
  sptplList,
  kepalaBps,
  onAuthenticated,
  onRefresh,
  onNotify,
}: SptplModuleProps) {
  const availableDates = useMemo(() => {
    const unique = Array.from(new Set(laporanList.map((l) => l.tanggal)))
    return unique.sort((a, b) => b.localeCompare(a))
  }, [laporanList])

  const defaultDate = useMemo(() => {
    const weekendAvailable = availableDates.find((d) => isWeekendDate(d))
    return weekendAvailable ?? availableDates[0] ?? getRecentWeekendIsoDate()
  }, [availableDates])

  const [tanggalLembur, setTanggalLembur] = useState<string>(defaultDate)
  const hasUserPickedDate = useRef(false)
  const [kategori, setKategori] = useState<StatusKepegawaian>('PNS')

  useEffect(() => {
    if (!hasUserPickedDate.current && availableDates.length > 0 && !availableDates.includes(tanggalLembur)) {
      setTanggalLembur(defaultDate)
    }
  }, [availableDates, defaultDate, tanggalLembur])
  const [tanggalSurat, setTanggalSurat] = useState<string>(() => getTodayIsoDate())
  const [nomorSurat, setNomorSurat] = useState<string>(() =>
    getDefaultSptplNomor('PNS', getTodayIsoDate())
  )
  const [saving, setSaving] = useState(false)
  const [printData, setPrintData] = useState<ActivePrintData | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SptplArsip | null>(null)
  const [downloadingWordKey, setDownloadingWordKey] = useState<string | null>(null)

  // Automatically pull all matching employee reports on selected date + kategori (PNS vs PPPK)
  const pulledEntries: SptplPegawaiEntry[] = useMemo(() => {
    return laporanList
      .filter(
        (l) =>
          l.tanggal === tanggalLembur &&
          l.status_kepegawaian === kategori &&
          l.jumlah_jam > 0
      )
      .map((l) => ({
        pegawai_id: l.pegawai_id,
        laporan_id: l.id,
        nama: l.nama_pegawai,
        nip: l.nip_pegawai,
        golongan: l.golongan,
        jabatan: l.jabatan,
        jumlah_jam: Number(l.jumlah_jam),
        uraian_pekerjaan: formatUraianRingkasSptpl(l.uraian_kegiatan),
        jam_datang: l.jam_datang,
        jam_pulang: l.jam_pulang,
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  }, [laporanList, tanggalLembur, kategori])

  // Counts for both PNS and PPPK on the chosen date so admin sees availability immediately
  const dateCategoryCounts = useMemo(() => {
    const onDate = laporanList.filter((l) => l.tanggal === tanggalLembur && l.jumlah_jam > 0)
    return {
      PNS: onDate.filter((l) => l.status_kepegawaian === 'PNS').length,
      PPPK: onDate.filter((l) => l.status_kepegawaian === 'PPPK').length,
    }
  }, [laporanList, tanggalLembur])

  const totalJam = useMemo(
    () => pulledEntries.reduce((sum, e) => sum + Number(e.jumlah_jam || 0), 0),
    [pulledEntries]
  )

  if (!adminUser) {
    return (
      <AdminAuthCard
        title="Login Admin — Generator SPTPL"
        description="Masuk sebagai Admin untuk menarik data lembur PNS & PPPK otomatis, mengisi nomor surat, menyimpan ke arsip SPTPL, dan mencetak PDF/Word."
        isLiveSupabase={isLiveSupabase}
        onAuthenticated={onAuthenticated}
      />
    )
  }

  const handleDownloadSptplWord = async (payload: SptplWordPayload, key: string) => {
    setDownloadingWordKey(key)
    try {
      const fileName = await downloadSptplWord(payload, kepalaBps)
      onNotify(
        'success',
        `SPTPL ${payload.kategori} Word (.docx) Diunduh`,
        `${fileName} (Kop Surat, tabel 6 kolom, & Footer resmi) siap dibuka di Microsoft Word.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Membuat SPTPL Word',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengekspor SPTPL .docx.'
      )
    } finally {
      setDownloadingWordKey(null)
    }
  }

  const handleSaveAndPrint = async (openPrintAfter: boolean) => {
    if (pulledEntries.length === 0) {
      onNotify(
        'error',
        `Tidak Ada Data ${kategori}`,
        `Belum ada laporan lembur pegawai ${kategori} pada ${formatHariTanggalIndonesia(tanggalLembur)}.`
      )
      return
    }
    if (!nomorSurat.trim()) {
      onNotify(
        'error',
        'Nomor Surat Wajib Diisi',
        `Masukkan Nomor Surat SPTPL (contoh: ${getDefaultSptplNomor(kategori, tanggalSurat)}).`
      )
      return
    }

    setSaving(true)
    try {
      await repository.createSptplArsip({
        nomor_surat: nomorSurat.trim(),
        tanggal_surat: tanggalSurat,
        tanggal_lembur: tanggalLembur,
        kategori,
        daftar_pegawai: pulledEntries,
        total_pegawai: pulledEntries.length,
        total_jam: Math.round(totalJam * 100) / 100,
        created_by: adminUser.email,
      })
      await onRefresh()
      onNotify(
        'success',
        `SPTPL ${kategori} Tersimpan ke Arsip`,
        `Nomor ${nomorSurat.trim()} (${pulledEntries.length} pegawai, ${formatHoursLabel(totalJam)}).`
      )
      if (openPrintAfter) {
        setPrintData({
          nomorSurat: nomorSurat.trim(),
          tanggalSurat,
          tanggalLembur,
          kategori,
          daftarPegawai: pulledEntries,
        })
      }
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Arsip SPTPL',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan ke tabel sptpl_arsip.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await repository.deleteSptplArsip(target.id)
      await onRefresh()
      onNotify('info', 'Arsip SPTPL Dihapus', `Nomor ${target.nomor_surat} telah dihapus.`)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menghapus Arsip',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    }
  }

  // Helper to resolve employee entries for an archived SPTPL (hydrates from laporan_lembur when table stores metadata only)
  const resolveArsipEntries = (arsip: SptplArsip): SptplPegawaiEntry[] => {
    if (arsip.daftar_pegawai && arsip.daftar_pegawai.length > 0) {
      return arsip.daftar_pegawai
    }
    return laporanList
      .filter(
        (l) =>
          l.tanggal === arsip.tanggal_lembur &&
          l.status_kepegawaian === arsip.kategori &&
          l.jumlah_jam > 0
      )
      .map((l) => ({
        pegawai_id: l.pegawai_id,
        laporan_id: l.id,
        nama: l.nama_pegawai,
        nip: l.nip_pegawai,
        golongan: l.golongan,
        jabatan: l.jabatan,
        jumlah_jam: Number(l.jumlah_jam),
        uraian_pekerjaan: formatUraianRingkasSptpl(l.uraian_kegiatan),
        jam_datang: l.jam_datang,
        jam_pulang: l.jam_pulang,
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  }

  return (
    <div className="stagger-children space-y-6">
      {/* GENERATOR CONTROL PANEL */}
      <section className="surface-card rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Generator SPTPL Otomatis (Terpisah PNS &amp; PPPK)
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                Menarik seluruh pegawai dari <code className="font-mono-tabular">laporan_lembur</code>{' '}
                berdasarkan tanggal lembur dan status kepegawaian.
              </p>
            </div>
          </div>
        </div>

        {/* Step 1: Date & PNS/PPPK Category */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="sptpl-tanggal-lembur"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Tanggal Lembur (Utamakan Sabtu / Minggu)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1">
                <Calendar
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--ink-tertiary)' }}
                  aria-hidden="true"
                />
                <input
                  id="sptpl-tanggal-lembur"
                  type="date"
                  value={tanggalLembur}
                  onChange={(e) => {
                    hasUserPickedDate.current = true
                    setTanggalLembur(e.target.value)
                  }}
                  className="input-hig pl-9"
                />
              </div>
              <span
                className="rounded-lg px-2.5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: isWeekendDate(tanggalLembur)
                    ? 'var(--bps-green-soft)'
                    : 'var(--surface-secondary)',
                  color: isWeekendDate(tanggalLembur)
                    ? 'var(--bps-green)'
                    : 'var(--ink-secondary)',
                }}
              >
                {getHariIndonesia(tanggalLembur)}
                {isWeekendDate(tanggalLembur) ? ' • Akhir Pekan' : ''}
              </span>
            </div>

            {/* Quick pick dates that already have overtime reports */}
            {availableDates.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                  Tanggal dengan laporan:
                </span>
                {availableDates.slice(0, 6).map((d) => {
                  const selected = d === tanggalLembur
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        hasUserPickedDate.current = true
                        setTanggalLembur(d)
                      }}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors"
                      style={{
                        backgroundColor: selected
                          ? 'var(--bps-blue)'
                          : 'var(--surface-secondary)',
                        color: selected ? '#FFFFFF' : 'var(--ink-secondary)',
                      }}
                    >
                      {getHariIndonesia(d)}, {formatTanggalIndonesia(d)}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <span
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Kategori Dokumen SPTPL
            </span>
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Kategori SPTPL">
              {(['PNS', 'PPPK'] as const).map((cat) => {
                const active = kategori === cat
                const count = dateCategoryCounts[cat]
                return (
                  <button
                    key={cat}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setKategori(cat)
                      setNomorSurat((prev) => adaptSptplNomorKategori(prev, cat, tanggalSurat))
                    }}
                    className="flex min-h-[54px] flex-col items-start justify-center rounded-xl px-4 py-2.5 text-left transition-all"
                    style={{
                      backgroundColor: active
                        ? 'var(--surface-selected)'
                        : 'var(--surface-secondary)',
                      border: active
                        ? '1.5px solid var(--bps-blue)'
                        : '1px solid var(--separator)',
                    }}
                  >
                    <span
                      className="text-sm font-bold"
                      style={{ color: active ? 'var(--bps-blue)' : 'var(--ink-primary)' }}
                    >
                      SPTPL {cat}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      {count} pegawai tercatat
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Step 2: Manual Letter Number & Date */}
        <div
          className="mt-5 grid grid-cols-1 gap-4 pt-5 md:grid-cols-2"
          style={{ borderTop: '1px solid var(--separator)' }}
        >
          <div>
            <label
              htmlFor="sptpl-nomor"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Nomor Surat SPTPL (Input Manual Admin)
            </label>
            <input
              id="sptpl-nomor"
              type="text"
              value={nomorSurat}
              onChange={(e) => setNomorSurat(e.target.value)}
              placeholder={getDefaultSptplNomor(kategori, tanggalSurat)}
              className="input-hig font-mono-tabular"
            />
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
              Format resmi sudah terisi otomatis — cukup ubah nomor urutnya (mis. <code>057</code>{' '}
              &rarr; <code>058</code>).
            </p>
          </div>
          <div>
            <label
              htmlFor="sptpl-tanggal-surat"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Tanggal Surat (Teluk Kuantan, ...)
            </label>
            <input
              id="sptpl-tanggal-surat"
              type="date"
              value={tanggalSurat}
              onChange={(e) => {
                const nextDate = e.target.value
                setTanggalSurat(nextDate)
                setNomorSurat((prev) => syncNomorSuratYear(prev, nextDate))
              }}
              className="input-hig"
            />
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
              Tercetak sebagai: {BPS_INFO.kota}, {formatTanggalIndonesia(tanggalSurat)}
            </p>
          </div>
        </div>

        {/* Step 3: Live Auto-Pulled Employee Preview Table */}
        <div className="mt-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
              <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Data Pegawai Terkumpul Otomatis — SPTPL {kategori}
              </h3>
            </div>
            <span
              className="font-mono-tabular rounded-full px-2.5 py-1 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              {pulledEntries.length} Pegawai • Total {formatHoursLabel(totalJam)}
            </span>
          </div>

          {pulledEntries.length === 0 ? (
            <div
              className="rounded-xl p-6 text-center text-sm"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px dashed var(--separator-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              Belum ada laporan lembur kategori <strong>{kategori}</strong> pada{' '}
              <strong>{formatHariTanggalIndonesia(tanggalLembur)}</strong>. Pilih tanggal lain
              atau alihkan kategori ke {kategori === 'PNS' ? 'PPPK' : 'PNS'}.
            </div>
          ) : (
            <>
              {/* Mobile Cards View (Zero sideways scroll on HP) */}
              <div className="space-y-2.5 md:hidden">
                {pulledEntries.map((row, index) => (
                  <div
                    key={`mobile-${row.pegawai_id}-${row.laporan_id}`}
                    className="rounded-xl p-3.5"
                    style={{
                      backgroundColor: 'var(--surface-secondary)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className="font-mono-tabular mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md px-1 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--bps-blue-soft)',
                            color: 'var(--bps-blue)',
                          }}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-snug" style={{ color: 'var(--ink-primary)' }}>
                            {row.nama}
                          </p>
                          <p className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                            NIP. {row.nip} • Gol. {row.golongan}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                            {row.jabatan}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className="font-mono-tabular inline-block rounded-lg px-2 py-0.5 text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--bps-blue-soft)',
                            color: 'var(--bps-blue)',
                          }}
                        >
                          {formatHoursLabel(row.jumlah_jam)}
                        </span>
                        <p className="font-mono-tabular mt-0.5 text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                          {row.jam_datang}–{row.jam_pulang ?? '—'}
                        </p>
                      </div>
                    </div>
                    <p
                      className="mt-2 pt-2 text-xs leading-relaxed"
                      style={{
                        borderTop: '1px solid var(--separator)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {row.uraian_pekerjaan || '—'}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop / Tablet 6-Column Official Preview Table */}
              <div
                className="hidden overflow-x-auto rounded-xl md:block"
                style={{ border: '1px solid var(--separator)' }}
              >
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr
                      className="text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--surface-secondary)',
                        color: 'var(--ink-secondary)',
                        borderBottom: '1px solid var(--separator)',
                      }}
                    >
                      <th className="px-3 py-2.5 text-center">No.</th>
                      <th className="px-3 py-2.5">Nama / NIP</th>
                      <th className="px-3 py-2.5 text-center">Gol</th>
                      <th className="px-3 py-2.5">Jabatan</th>
                      <th className="px-3 py-2.5 text-center">Jumlah Jam</th>
                      <th className="px-3 py-2.5">Uraian Pekerjaan Lembur</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--separator)' }}>
                    {pulledEntries.map((row, index) => (
                      <tr key={`${row.pegawai_id}-${row.laporan_id}`}>
                        <td className="px-3 py-3 text-center font-mono-tabular">{index + 1}</td>
                        <td className="px-3 py-3">
                          <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                            {row.nama}
                          </div>
                          <div className="font-mono-tabular text-xs" style={{ color: 'var(--ink-secondary)' }}>
                            NIP. {row.nip}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center font-medium">
                          {row.golongan}
                        </td>
                        <td className="px-3 py-3" style={{ color: 'var(--ink-secondary)' }}>
                          {row.jabatan}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          <span
                            className="font-mono-tabular font-bold"
                            style={{ color: 'var(--bps-blue)' }}
                          >
                            {formatHoursLabel(row.jumlah_jam)}
                          </span>
                          <div className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                            {row.jam_datang}–{row.jam_pulang ?? '—'}
                          </div>
                        </td>
                        <td className="max-w-xs px-3 py-3 text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                          {row.uraian_pekerjaan || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Action Buttons */}
        <div
          className="mt-5 flex flex-col-reverse gap-2.5 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end"
          style={{ borderTop: '1px solid var(--separator)' }}
        >
          <button
            type="button"
            disabled={pulledEntries.length === 0 || downloadingWordKey === 'generator'}
            onClick={() =>
              handleDownloadSptplWord(
                {
                  nomorSurat:
                    nomorSurat.trim() || getDefaultSptplNomor(kategori, tanggalSurat),
                  tanggalSurat,
                  tanggalLembur,
                  kategori,
                  daftarPegawai: pulledEntries,
                },
                'generator'
              )
            }
            className="btn-secondary"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>
              {downloadingWordKey === 'generator' ? 'Menyiapkan...' : 'Unduh Word (.docx)'}
            </span>
          </button>

          <button
            type="button"
            disabled={pulledEntries.length === 0}
            onClick={() =>
              setPrintData({
                nomorSurat:
                  nomorSurat.trim() || getDefaultSptplNomor(kategori, tanggalSurat),
                tanggalSurat,
                tanggalLembur,
                kategori,
                daftarPegawai: pulledEntries,
              })
            }
            className="btn-secondary"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Pratinjau Cetak PDF</span>
          </button>

          <button
            type="button"
            disabled={saving || pulledEntries.length === 0}
            onClick={() => handleSaveAndPrint(false)}
            className="btn-secondary"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Arsip</span>
          </button>

          <button
            type="button"
            disabled={saving || pulledEntries.length === 0}
            onClick={() => handleSaveAndPrint(true)}
            className="btn-prominent"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan & Cetak SPTPL PDF'}</span>
          </button>
        </div>
      </section>

      {/* ARSIP SPTPL TERSIMPAN (`sptpl_arsip`) */}
      <section className="surface-card rounded-2xl p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Arsip SPTPL Tersimpan
              </h3>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                Rekaman dari tabel <code className="font-mono-tabular">sptpl_arsip</code> siap cetak ulang kapan saja.
              </p>
            </div>
          </div>
          <span
            className="rounded-full px-2.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: 'var(--surface-secondary)', color: 'var(--ink-secondary)' }}
          >
            {sptplList.length} Dokumen
          </span>
        </div>

        {sptplList.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
            Belum ada arsip SPTPL yang disimpan. Isi Nomor Surat di atas lalu klik Simpan &amp; Cetak SPTPL PDF.
          </p>
        ) : (
          <div className="space-y-3">
            {sptplList.map((arsip) => {
              const entries = resolveArsipEntries(arsip)
              const arsipTotalPegawai = arsip.total_pegawai || entries.length
              const arsipTotalJam =
                arsip.total_jam || entries.reduce((sum, e) => sum + Number(e.jumlah_jam || 0), 0)
              return (
                <article
                  key={arsip.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    border: '1px solid var(--separator)',
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                        {arsip.nomor_surat}
                      </span>
                      <KepegawaianBadge status={arsip.kategori} />
                    </div>
                    <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      Tanggal Lembur: <strong>{formatHariTanggalIndonesia(arsip.tanggal_lembur)}</strong> •
                      Tanggal Surat: {formatTanggalIndonesia(arsip.tanggal_surat)} •{' '}
                      {arsipTotalPegawai} Pegawai ({formatHoursLabel(arsipTotalJam)})
                    </p>
                  </div>

                  <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(arsip)}
                      aria-label={`Hapus arsip SPTPL ${arsip.nomor_surat}`}
                      className="btn-icon-danger flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: 'var(--surface-solid)',
                        color: 'var(--bps-red)',
                        border: '1px solid var(--separator-strong)',
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={downloadingWordKey === arsip.id}
                      onClick={() =>
                        handleDownloadSptplWord(
                          {
                            nomorSurat: arsip.nomor_surat,
                            tanggalSurat: arsip.tanggal_surat,
                            tanggalLembur: arsip.tanggal_lembur,
                            kategori: arsip.kategori,
                            daftarPegawai: entries,
                          },
                          arsip.id
                        )
                      }
                      className="btn-secondary min-h-[40px] flex-1 px-3 py-2 text-xs sm:flex-none sm:text-sm"
                    >
                      <FileDown className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {downloadingWordKey === arsip.id ? 'Menyiapkan...' : 'Word (.docx)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPrintData({
                          nomorSurat: arsip.nomor_surat,
                          tanggalSurat: arsip.tanggal_surat,
                          tanggalLembur: arsip.tanggal_lembur,
                          kategori: arsip.kategori,
                          daftarPegawai: entries,
                        })
                      }
                      className="btn-secondary min-h-[40px] flex-1 px-3 py-2 text-xs sm:flex-none sm:text-sm"
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      <span>Cetak PDF</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Arsip SPTPL?"
        description={
          deleteTarget
            ? `Dokumen SPTPL ${deleteTarget.kategori} nomor ${deleteTarget.nomor_surat} akan dihapus permanen dari arsip.`
            : ''
        }
        confirmLabel="Hapus Arsip"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <PrintModal
        open={printData !== null}
        title={printData ? `SPTPL ${printData.kategori} — ${printData.nomorSurat}` : 'SPTPL'}
        subtitle={
          printData
            ? `Tanggal Lembur: ${formatHariTanggalIndonesia(printData.tanggalLembur)} • ${printData.daftarPegawai.length} Pegawai`
            : undefined
        }
        canEditContent
        onClose={() => setPrintData(null)}
        onDownloadWord={
          printData ? () => handleDownloadSptplWord(printData, 'print-modal') : undefined
        }
        downloadingWord={downloadingWordKey === 'print-modal'}
        inlineEditor={
          printData ? (
            <>
              <label className="flex w-full flex-col gap-1 text-xs font-semibold sm:min-w-[240px] sm:flex-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                  Edit Nomor Surat:
                </span>
                <input
                  type="text"
                  value={printData.nomorSurat}
                  onChange={(e) => {
                    const next = e.target.value
                    setPrintData((prev) => (prev ? { ...prev, nomorSurat: next } : prev))
                    setNomorSurat(next)
                  }}
                  aria-label="Edit Nomor Surat SPTPL langsung sebelum cetak atau unduh Word"
                  className="input-hig font-mono-tabular min-h-[38px] py-1.5 text-sm sm:min-h-[36px] sm:text-xs"
                />
              </label>
              <label className="flex w-full items-center gap-2 text-xs font-semibold sm:w-auto">
                <span className="shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                  Tanggal:
                </span>
                <input
                  type="date"
                  value={printData.tanggalSurat}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setPrintData((prev) =>
                      prev
                        ? {
                            ...prev,
                            tanggalSurat: nextDate,
                            nomorSurat: syncNomorSuratYear(prev.nomorSurat, nextDate),
                          }
                        : prev
                    )
                    setTanggalSurat(nextDate)
                    setNomorSurat((prev) => syncNomorSuratYear(prev, nextDate))
                  }}
                  aria-label="Edit Tanggal Surat SPTPL"
                  className="input-hig min-h-[38px] flex-1 py-1.5 text-sm sm:min-h-[36px] sm:w-auto sm:flex-none sm:text-xs"
                />
              </label>
            </>
          ) : undefined
        }
      >
        {printData && (
          <SptplPrint
            nomorSurat={printData.nomorSurat}
            tanggalSurat={printData.tanggalSurat}
            tanggalLembur={printData.tanggalLembur}
            kategori={printData.kategori}
            daftarPegawai={printData.daftarPegawai}
            kepalaBps={kepalaBps}
          />
        )}
      </PrintModal>
    </div>
  )
}
