'use client'

import { useMemo, useState, type FormEvent } from 'react'
import {
  Check,
  FileDown,
  FilePlus2,
  Printer,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { BPS_INFO } from '@shared/constants'
import {
  formatPermintaanDatesWord,
  formatTanggalIndonesia,
  getTodayIsoDate,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { downloadPermintaanLemburWord } from '@backend/exporters/wordExport'
import { ConfirmDialog } from '@frontend/components/Common/ConfirmDialog'
import { KepegawaianBadge, PermintaanStatusBadge } from '@frontend/components/Common/StatusBadge'
import { GlassSelect, type GlassSelectOption } from '@frontend/components/Common/GlassSelect'
import { MultiDatePicker } from '@frontend/components/Common/MultiDatePicker'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { PermintaanLemburPrint } from '@frontend/components/PrintTemplates/PermintaanLemburPrint'
import type { KepalaBpsInfo, Pegawai, PegawaiSnapshot, PermintaanLembur } from '@shared/types'

const DARI_PRESETS = [
  'Kasubbag Umum',
  'Ketua Tim Statistik Sosial',
  'Ketua Tim Statistik Produksi',
  'Ketua Tim Statistik Distribusi',
  'Ketua Tim Nerwilis',
  'Ketua Tim IPDS',
]

interface RequestModuleProps {
  pegawaiList: Pegawai[]
  permintaanList: PermintaanLembur[]
  kepalaBps: KepalaBpsInfo
  isAdmin?: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

export function RequestModule({
  pegawaiList,
  permintaanList,
  kepalaBps,
  isAdmin = false,
  onRefresh,
  onNotify,
}: RequestModuleProps) {
  const today = getTodayIsoDate()

  const [dari, setDari] = useState<string>(BPS_INFO.defaultPengaju.dari)
  const [penandatanganNama, setPenandatanganNama] = useState<string>(BPS_INFO.defaultPengaju.nama)
  const [penandatanganNip, setPenandatanganNip] = useState<string>(BPS_INFO.defaultPengaju.nip)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [pegawaiSearch, setPegawaiSearch] = useState('')
  const [selectedDates, setSelectedDates] = useState<string[]>([today])
  const [tanggalForm, setTanggalForm] = useState(today)
  const [kodeAkun, setKodeAkun] = useState<string>(BPS_INFO.defaultKodeAkun)
  const [kegiatan, setKegiatan] = useState('')
  const [alasan, setAlasan] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [printTarget, setPrintTarget] = useState<PermintaanLembur | null>(null)
  const [quickSignerId, setQuickSignerId] = useState('')
  const [downloadingWordId, setDownloadingWordId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PermintaanLembur | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    setDeletingId(target.id)
    try {
      await repository.deletePermintaanLembur(target.id)
      await onRefresh()
      onNotify(
        'success',
        'Permintaan Lembur Dihapus',
        `Pengajuan dari ${target.dari} telah dihapus permanen dari database.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menghapus Permintaan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus data.'
      )
    } finally {
      setDeletingId(null)
    }
  }

  const handleDownloadWord = async (item: PermintaanLembur) => {
    setDownloadingWordId(item.id)
    try {
      const fileName = await downloadPermintaanLemburWord(item, kepalaBps)
      onNotify(
        'success',
        'File Word (.docx) Diunduh',
        `${fileName} siap dibuka dan diedit langsung di Microsoft Word.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Membuat File Word',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengekspor .docx.'
      )
    } finally {
      setDownloadingWordId(null)
    }
  }

  const signerOptions: GlassSelectOption[] = useMemo(
    () =>
      pegawaiList.map((p) => ({
        value: p.id,
        label: p.nama,
        subtitle: p.jabatan,
        badge: p.status_kepegawaian,
        badgeTone: p.status_kepegawaian === 'PNS' ? 'violet' : 'amber',
        searchText: `${p.nama} ${p.nip} ${p.jabatan}`,
      })),
    [pegawaiList]
  )

  const filteredPegawai = useMemo(() => {
    const q = pegawaiSearch.trim().toLowerCase()
    if (!q) return pegawaiList
    return pegawaiList.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q)
    )
  }, [pegawaiList, pegawaiSearch])

  const selectedPegawaiSnapshots: PegawaiSnapshot[] = useMemo(() => {
    return pegawaiList
      .filter((p) => selectedIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        nama: p.nama,
        nip: p.nip,
        golongan: p.golongan,
        jabatan: p.jabatan,
        status_kepegawaian: p.status_kepegawaian,
      }))
  }, [pegawaiList, selectedIds])

  const togglePegawai = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSelectSignerFromMaster = (pegawaiId: string) => {
    const found = pegawaiList.find((p) => p.id === pegawaiId)
    if (!found) return
    setPenandatanganNama(found.nama)
    setPenandatanganNip(found.nip)
  }

  const sortedDates = useMemo(
    () => Array.from(new Set(selectedDates.filter(Boolean))).sort(),
    [selectedDates]
  )
  const tanggalMulai = sortedDates[0] ?? today
  const tanggalSelesai = sortedDates[sortedDates.length - 1] ?? tanggalMulai
  const dateRangeValid = sortedDates.length > 0

  const canSubmit =
    dari.trim().length > 0 &&
    penandatanganNama.trim().length > 0 &&
    penandatanganNip.trim().length > 0 &&
    selectedPegawaiSnapshots.length > 0 &&
    dateRangeValid &&
    kegiatan.trim().length > 0 &&
    alasan.trim().length > 0 &&
    !submitting

  const buildDraftPermintaan = (): PermintaanLembur => ({
    id: 'draft-preview',
    dari: dari.trim(),
    penandatangan_nama: penandatanganNama.trim(),
    penandatangan_nip: penandatanganNip.trim(),
    pegawai_list: selectedPegawaiSnapshots,
    tanggal_mulai: tanggalMulai,
    tanggal_selesai: tanggalSelesai,
    tanggal_list: sortedDates,
    kegiatan: kegiatan.trim(),
    alasan: alasan.trim(),
    tanggal_form: tanggalForm,
    kode_akun: kodeAkun.trim() || BPS_INFO.defaultKodeAkun,
    status: 'menunggu',
    created_at: new Date().toISOString(),
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)
    try {
      const created = await repository.createPermintaanLembur({
        dari: dari.trim(),
        penandatangan_nama: penandatanganNama.trim(),
        penandatangan_nip: penandatanganNip.trim(),
        pegawai_list: selectedPegawaiSnapshots,
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: tanggalSelesai,
        tanggal_list: sortedDates,
        kegiatan: kegiatan.trim(),
        alasan: alasan.trim(),
        tanggal_form: tanggalForm,
        kode_akun: kodeAkun.trim() || BPS_INFO.defaultKodeAkun,
      })
      await onRefresh()
      setSelectedIds([])
      setKegiatan('')
      setAlasan('')
      setPrintTarget(created)
      onNotify(
        'success',
        'Permintaan Lembur Terkirim',
        'Pengajuan berhasil disimpan dan siap dicetak serta diproses Admin untuk SPKL.'
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Permintaan Lembur',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim pengajuan.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="stagger-children space-y-6">
      {/* FORM PERMINTAAN LEMBUR */}
      <form onSubmit={handleSubmit} className="surface-card rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              <FilePlus2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Buat Form Permintaan Lembur
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                Diajukan oleh Pegawai, Ketua Tim, atau Kasubbag Umum kepada Kepala BPS Kabupaten
                Kuantan Singingi.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Form Fields */}
          <div className="space-y-4 lg:col-span-7">
            {/* Dari */}
            <div>
              <label
                htmlFor="req-dari"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Dari (Unit / Jabatan Pengaju)
              </label>
              <input
                id="req-dari"
                type="text"
                value={dari}
                onChange={(e) => setDari(e.target.value)}
                placeholder="Contoh: Kasubbag Umum / Ketua Tim IPDS"
                className="input-hig"
                required
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DARI_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDari(preset)}
                    className="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor:
                        dari === preset ? 'var(--bps-blue-soft)' : 'var(--surface-secondary)',
                      color: dari === preset ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Penandatangan Pengaju */}
            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
              }}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
                  Penandatangan Pengaju (Dapat Diubah)
                </span>
                <div className="w-full sm:w-64">
                  <GlassSelect
                    value={quickSignerId}
                    options={signerOptions}
                    searchable
                    compact
                    showInitials
                    placeholder="Isi cepat dari master pegawai..."
                    searchPlaceholder="Cari penandatangan..."
                    ariaLabel="Pilih penandatangan dari daftar pegawai"
                    onChange={(id) => {
                      setQuickSignerId(id)
                      handleSelectSignerFromMaster(id)
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="req-signer-nama"
                    className="mb-1 block text-xs font-medium"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Nama Penandatangan
                  </label>
                  <input
                    id="req-signer-nama"
                    type="text"
                    value={penandatanganNama}
                    onChange={(e) => setPenandatanganNama(e.target.value)}
                    className="input-hig"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-signer-nip"
                    className="mb-1 block text-xs font-medium"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    NIP Penandatangan
                  </label>
                  <input
                    id="req-signer-nip"
                    type="text"
                    value={penandatanganNip}
                    onChange={(e) => setPenandatanganNip(e.target.value)}
                    className="input-hig font-mono-tabular"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Pilih Banyak Tanggal Lembur (1, 2, atau lebih — klik langsung di kalender) */}
            <MultiDatePicker selectedDates={selectedDates} onChange={setSelectedDates} />

            {/* Tanggal Form & Kode Akun */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-tanggal-form"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Tanggal Form (Teluk Kuantan, ...)
                </label>
                <input
                  id="req-tanggal-form"
                  type="date"
                  value={tanggalForm}
                  onChange={(e) => setTanggalForm(e.target.value)}
                  className="input-hig"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="req-akun"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Kode Akun Pembebanan
                </label>
                <input
                  id="req-akun"
                  type="text"
                  value={kodeAkun}
                  onChange={(e) => setKodeAkun(e.target.value)}
                  className="input-hig font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="req-kegiatan"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Kegiatan
              </label>
              <textarea
                id="req-kegiatan"
                rows={3}
                value={kegiatan}
                onChange={(e) => setKegiatan(e.target.value)}
                placeholder="Contoh: Pengolahan data Susenas, verifikasi tabel publikasi, dan rekonsiliasi keuangan bulanan."
                className="input-hig min-h-[82px] resize-y"
                required
              />
            </div>

            <div>
              <label
                htmlFor="req-alasan"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Alasan Lembur
              </label>
              <textarea
                id="req-alasan"
                rows={3}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Tenggat rilis/pengiriman data ke BPS Provinsi Riau tidak dapat diselesaikan pada jam kerja reguler."
                className="input-hig min-h-[82px] resize-y"
                required
              />
            </div>
          </div>

          {/* Right Column: Multi-Select Pegawai Picker */}
          <div className="flex flex-col lg:col-span-5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Pilih Pegawai Lembur
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor:
                    selectedIds.length > 0 ? 'var(--bps-blue-soft)' : 'var(--surface-secondary)',
                  color: selectedIds.length > 0 ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                }}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {selectedIds.length} Dipilih
              </span>
            </div>

            {/* Selected Pills */}
            {selectedPegawaiSnapshots.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {selectedPegawaiSnapshots.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bps-blue-soft)',
                      color: 'var(--bps-blue)',
                    }}
                  >
                    <span>{p.nama}</span>
                    <button
                      type="button"
                      onClick={() => togglePegawai(p.id)}
                      aria-label={`Hapus ${p.nama}`}
                      className="rounded-full p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative mb-2.5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--ink-tertiary)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={pegawaiSearch}
                onChange={(e) => setPegawaiSearch(e.target.value)}
                placeholder="Cari pegawai..."
                aria-label="Cari pegawai untuk dipilih"
                className="input-hig pl-9"
              />
            </div>

            <div
              className="max-h-[420px] flex-1 overflow-y-auto rounded-xl divide-y"
              style={{
                backgroundColor: 'var(--surface-secondary)',
                border: '1px solid var(--separator)',
                borderColor: 'var(--separator)',
              }}
            >
              {filteredPegawai.map((p) => {
                const checked = selectedIds.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePegawai(p.id)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: checked ? 'var(--surface-selected)' : 'transparent',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {p.nama}
                        </span>
                        <KepegawaianBadge status={p.status_kepegawaian} />
                      </div>
                      <p className="truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
                        Gol. {p.golongan} • {p.jabatan}
                      </p>
                    </div>
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: checked ? 'var(--bps-blue)' : 'var(--surface-primary)',
                        borderColor: checked ? 'var(--bps-blue)' : 'var(--separator-strong)',
                        color: '#FFFFFF',
                      }}
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div
          className="mt-6 flex flex-col-reverse gap-2.5 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end"
          style={{ borderTop: '1px solid var(--separator)' }}
        >
          <button
            type="button"
            disabled={
              selectedPegawaiSnapshots.length === 0 ||
              !kegiatan.trim() ||
              downloadingWordId === 'draft-preview'
            }
            onClick={() => handleDownloadWord(buildDraftPermintaan())}
            className="btn-secondary"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>
              {downloadingWordId === 'draft-preview' ? 'Menyiapkan...' : 'Unduh Draft Word (.docx)'}
            </span>
          </button>
          <button
            type="button"
            disabled={selectedPegawaiSnapshots.length === 0 || !kegiatan.trim()}
            onClick={() => setPrintTarget(buildDraftPermintaan())}
            className="btn-secondary"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Pratinjau &amp; Cetak Draft</span>
          </button>
          <button type="submit" disabled={!canSubmit} className="btn-prominent">
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Mengirim Pengajuan...' : 'Ajukan Permintaan Lembur'}</span>
          </button>
        </div>
      </form>

      {/* RIWAYAT PERMINTAAN LEMBUR */}
      <section className="surface-card rounded-2xl p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
              Daftar Pengajuan Permintaan Lembur
            </h3>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Cetak ulang Form Permintaan Lembur berkotak kapan saja untuk arsip fisik atau paraf.
            </p>
          </div>
          <span
            className="rounded-full px-2.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: 'var(--surface-secondary)', color: 'var(--ink-secondary)' }}
          >
            {permintaanList.length} Pengajuan
          </span>
        </div>

        {permintaanList.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
            Belum ada permintaan lembur yang diajukan.
          </p>
        ) : (
          <div className="space-y-3">
            {permintaanList.map((item) => (
              <article
                key={item.id}
                className="rounded-xl p-4"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  border: '1px solid var(--separator)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
                        {item.dari}
                      </span>
                      <PermintaanStatusBadge status={item.status} />
                      {item.nomor_spkl && (
                        <span
                          className="font-mono-tabular rounded-md px-2 py-0.5 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--surface-primary)',
                            color: 'var(--bps-blue)',
                            border: '1px solid var(--separator)',
                          }}
                        >
                          SPKL: {item.nomor_spkl}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {item.kegiatan}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      Jadwal:{' '}
                      {formatPermintaanDatesWord(
                        item.tanggal_list,
                        item.tanggal_mulai,
                        item.tanggal_selesai
                      )}{' '}
                      • Tanggal Form: {formatTanggalIndonesia(item.tanggal_form)} • Pengaju:{' '}
                      {item.penandatangan_nama}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.pegawai_list.map((p) => (
                        <span
                          key={p.id}
                          className="rounded-md px-2 py-0.5 text-xs"
                          style={{
                            backgroundColor: 'var(--surface-primary)',
                            color: 'var(--ink-secondary)',
                            border: '1px solid var(--separator)',
                          }}
                        >
                          {p.nama}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:flex-wrap">
                    <button
                      type="button"
                      disabled={downloadingWordId === item.id}
                      onClick={() => handleDownloadWord(item)}
                      className="btn-secondary min-h-[40px] flex-1 px-3 py-2 text-xs sm:flex-none sm:text-sm"
                    >
                      <FileDown className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {downloadingWordId === item.id ? 'Menyiapkan...' : 'Word (.docx)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintTarget(item)}
                      className="btn-secondary min-h-[40px] flex-1 px-3 py-2 text-xs sm:flex-none sm:text-sm"
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      <span>Cetak PDF</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Hapus permintaan lembur ${item.dari}`}
                        title="Hapus permintaan lembur dari database"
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
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Form Permintaan Lembur?"
        description={
          deleteTarget
            ? `Permintaan lembur dari ${deleteTarget.dari} (${formatPermintaanDatesWord(deleteTarget.tanggal_list, deleteTarget.tanggal_mulai, deleteTarget.tanggal_selesai)}) akan dihapus permanen dari database.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <PrintModal
        open={printTarget !== null}
        title="Form Permintaan Lembur"
        subtitle={
          printTarget
            ? `${printTarget.dari} • ${formatPermintaanDatesWord(printTarget.tanggal_list, printTarget.tanggal_mulai, printTarget.tanggal_selesai)}`
            : undefined
        }
        canEditContent={isAdmin}
        onClose={() => setPrintTarget(null)}
        onDownloadWord={printTarget ? () => handleDownloadWord(printTarget) : undefined}
        downloadingWord={printTarget !== null && downloadingWordId === printTarget.id}
      >
        {printTarget && <PermintaanLemburPrint permintaan={printTarget} kepalaBps={kepalaBps} />}
      </PrintModal>
    </div>
  )
}
