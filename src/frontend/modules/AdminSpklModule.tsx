'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Crown,
  FileDown,
  FileText,
  KeyRound,
  Pencil,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { BPS_INFO } from '@shared/constants'
import {
  formatPermintaanDatesWord,
  formatTanggalIndonesia,
  getDefaultSpklNomor,
  getTodayIsoDate,
  syncNomorSuratYear,
} from '@backend/services/overtime'
import { repository } from '@backend/services/repository'
import { downloadSpklWord } from '@backend/exporters/wordExport'
import { AdminAuthCard } from '@frontend/components/Common/AdminAuthCard'
import { ConfirmDialog } from '@frontend/components/Common/ConfirmDialog'
import { GlassSelect } from '@frontend/components/Common/GlassSelect'
import { KepegawaianBadge, PermintaanStatusBadge } from '@frontend/components/Common/StatusBadge'
import { PrintModal } from '@frontend/components/Common/PrintModal'
import { SpklPrint } from '@frontend/components/PrintTemplates/SpklPrint'
import type {
  AdminAccountMfaInfo,
  AdminUser,
  KepalaBpsInfo,
  Pegawai,
  PegawaiMfaStatus,
  PermintaanLembur,
  PermintaanStatus,
  StatusKepegawaian,
} from '@shared/types'

interface AdminSpklModuleProps {
  adminUser: AdminUser | null
  isLiveSupabase: boolean
  pegawaiList: Pegawai[]
  permintaanList: PermintaanLembur[]
  kepalaBps: KepalaBpsInfo
  onAuthenticated: (user: AdminUser) => void
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void
}

interface SpklDraftFields {
  nomor_spkl: string
  tanggal_spkl: string
  catatan_admin: string
}

interface EditPegawaiForm {
  id: string
  nama: string
  nip: string
  golongan: string
  pangkat: string
  jabatan: string
  status_kepegawaian: StatusKepegawaian
  is_pimpinan: boolean
}

function getPegawaiInitials(nama: string): string {
  const clean = nama.split(',')[0]?.trim() || nama.trim()
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'PG'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function AdminSpklModule({
  adminUser,
  isLiveSupabase,
  pegawaiList,
  permintaanList,
  kepalaBps,
  onAuthenticated,
  onRefresh,
  onNotify,
}: AdminSpklModuleProps) {
  const [subView, setSubView] = useState<'spkl' | 'pegawai' | 'superadmin'>('spkl')
  const [statusFilter, setStatusFilter] = useState<'ALL' | PermintaanStatus>('ALL')
  const [drafts, setDrafts] = useState<Record<string, SpklDraftFields>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<PermintaanLembur | null>(null)
  const [deletePermintaanTarget, setDeletePermintaanTarget] = useState<PermintaanLembur | null>(null)
  const [deletePegawaiTarget, setDeletePegawaiTarget] = useState<Pegawai | null>(null)
  const [resetMfaTarget, setResetMfaTarget] = useState<Pegawai | null>(null)
  const [confirmResetAdminMfa, setConfirmResetAdminMfa] = useState(false)
  const [mfaStatusMap, setMfaStatusMap] = useState<Record<string, PegawaiMfaStatus>>({})
  const [busyResetMfaId, setBusyResetMfaId] = useState<string | null>(null)

  // Super Admin MFA Recovery state
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountMfaInfo[]>([])
  const [loadingAdminAccounts, setLoadingAdminAccounts] = useState(false)
  const [adminAccountsError, setAdminAccountsError] = useState<string | null>(null)
  const [resetAdminAccountTarget, setResetAdminAccountTarget] = useState<AdminAccountMfaInfo | null>(
    null
  )
  const [confirmResetAllPegawaiMfa, setConfirmResetAllPegawaiMfa] = useState(false)
  const [busySuperAdminAction, setBusySuperAdminAction] = useState(false)
  const [superAdminSearch, setSuperAdminSearch] = useState('')
  const [printSpkl, setPrintSpkl] = useState<PermintaanLembur | null>(null)
  const [includeSpklLampiran, setIncludeSpklLampiran] = useState(false)
  const [downloadingWordId, setDownloadingWordId] = useState<string | null>(null)

  // Master Pegawai search, filter & edit modal states
  const [pegawaiSearch, setPegawaiSearch] = useState('')
  const [pegawaiFilter, setPegawaiFilter] = useState<'ALL' | 'PNS' | 'PPPK' | 'MFA_ACTIVE'>('ALL')
  const [editForm, setEditForm] = useState<EditPegawaiForm | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  // Add Pegawai form state
  const [newNama, setNewNama] = useState('')
  const [newNip, setNewNip] = useState('')
  const [newGol, setNewGol] = useState('')
  const [newPangkat, setNewPangkat] = useState('')
  const [newJabatan, setNewJabatan] = useState('')
  const [newStatusKepegawaian, setNewStatusKepegawaian] = useState<StatusKepegawaian>('PNS')
  const [addingPegawai, setAddingPegawai] = useState(false)

  const refreshMfaStatuses = useCallback(async () => {
    if (!adminUser) return
    try {
      const map = await repository.listPegawaiMfaStatus()
      setMfaStatusMap(map)
    } catch {
      // Ignore quietly if SQL migration not yet run
    }
  }, [adminUser])

  const refreshAdminAccounts = useCallback(async () => {
    if (!adminUser?.isSuperAdmin) return
    setLoadingAdminAccounts(true)
    setAdminAccountsError(null)
    try {
      const list = await repository.listAdminAccountsMfa()
      setAdminAccounts(list)
    } catch (err) {
      setAdminAccountsError(
        err instanceof Error ? err.message : 'Gagal memuat daftar akun Admin.'
      )
    } finally {
      setLoadingAdminAccounts(false)
    }
  }, [adminUser])

  useEffect(() => {
    if (!adminUser) return
    if (subView === 'pegawai' || subView === 'superadmin') {
      void refreshMfaStatuses()
    }
    if (subView === 'superadmin' && adminUser.isSuperAdmin) {
      void refreshAdminAccounts()
    }
  }, [adminUser, subView, refreshMfaStatuses, refreshAdminAccounts])

  const filteredSuperAdminPegawai = useMemo(() => {
    const q = superAdminSearch.trim().toLowerCase()
    const base = [...pegawaiList].sort((a, b) => {
      const aActive = mfaStatusMap[a.id]?.enabled ? 1 : 0
      const bActive = mfaStatusMap[b.id]?.enabled ? 1 : 0
      if (aActive !== bActive) return bActive - aActive
      return a.nama.localeCompare(b.nama, 'id')
    })
    if (!q) return base
    return base.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q)
    )
  }, [pegawaiList, mfaStatusMap, superAdminSearch])

  // Close edit modal on Escape
  useEffect(() => {
    if (!editForm) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit) setEditForm(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editForm, savingEdit])

  const counts = useMemo(() => {
    return {
      menunggu: permintaanList.filter((r) => r.status === 'menunggu').length,
      disetujui: permintaanList.filter((r) => r.status === 'disetujui').length,
      ditolak: permintaanList.filter((r) => r.status === 'ditolak').length,
    }
  }, [permintaanList])

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return permintaanList
    return permintaanList.filter((r) => r.status === statusFilter)
  }, [permintaanList, statusFilter])

  const activeKepalaPegawai = useMemo(() => {
    if (kepalaBps.id) {
      return pegawaiList.find((p) => p.id === kepalaBps.id) ?? null
    }
    return (
      pegawaiList.find((p) => p.is_pimpinan) ??
      pegawaiList.find((p) => p.jabatan.toLowerCase().includes('kepala bps')) ??
      null
    )
  }, [pegawaiList, kepalaBps.id])

  const filteredPegawai = useMemo(() => {
    const q = pegawaiSearch.trim().toLowerCase()
    const base = [...pegawaiList]
      .filter((p) => {
        if (pegawaiFilter === 'PNS') return p.status_kepegawaian === 'PNS'
        if (pegawaiFilter === 'PPPK') return p.status_kepegawaian === 'PPPK'
        if (pegawaiFilter === 'MFA_ACTIVE') return Boolean(mfaStatusMap[p.id]?.enabled)
        return true
      })
      .sort((a, b) => {
        if (a.is_pimpinan && !b.is_pimpinan) return -1
        if (!a.is_pimpinan && b.is_pimpinan) return 1
        return a.nama.localeCompare(b.nama, 'id')
      })
    if (!q) return base
    return base.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        p.golongan.toLowerCase().includes(q) ||
        p.status_kepegawaian.toLowerCase().includes(q)
    )
  }, [pegawaiList, pegawaiSearch, pegawaiFilter, mfaStatusMap])

  if (!adminUser) {
    return (
      <AdminAuthCard
        title="Login Admin & Cetak SPKL"
        description="Masuk sebagai Admin / Kasubbag Umum (Ibu Fitri) BPS Kabupaten Kuantan Singingi untuk menyetujui permintaan lembur, mengelola Master Pegawai & Kepala BPS, serta menerbitkan SPKL resmi."
        isLiveSupabase={isLiveSupabase}
        onAuthenticated={onAuthenticated}
      />
    )
  }

  const getDraft = (item: PermintaanLembur): SpklDraftFields => {
    const activeDate = item.tanggal_spkl ?? getTodayIsoDate()
    return (
      drafts[item.id] ?? {
        nomor_spkl: item.nomor_spkl ?? getDefaultSpklNomor(activeDate),
        tanggal_spkl: activeDate,
        catatan_admin: item.catatan_admin ?? '',
      }
    )
  }

  const updateDraft = (id: string, item: PermintaanLembur, patch: Partial<SpklDraftFields>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...getDraft(item),
        ...patch,
      },
    }))
  }

  const handleApproveAndSave = async (item: PermintaanLembur, openPrintAfter = false) => {
    const draft = getDraft(item)
    setBusyId(item.id)
    try {
      const updated = await repository.updatePermintaanLembur(item.id, {
        status: 'disetujui',
        nomor_spkl: draft.nomor_spkl.trim() || null,
        tanggal_spkl: draft.tanggal_spkl || getTodayIsoDate(),
        catatan_admin: draft.catatan_admin.trim() || null,
      })
      await onRefresh()
      onNotify(
        'success',
        'Permintaan Lembur Disetujui',
        updated.nomor_spkl
          ? `Nomor SPKL ${updated.nomor_spkl} tersimpan.`
          : 'Permintaan disetujui. Anda dapat melengkapi Nomor SPKL kapan saja.'
      )
      if (openPrintAfter) {
        setPrintSpkl(updated)
      }
    } catch (err) {
      onNotify(
        'error',
        'Gagal Memperbarui Permintaan',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleDownloadSpklWord = async (item: PermintaanLembur, mergeDraft = true) => {
    const draft = mergeDraft ? getDraft(item) : null
    const activeTanggal = draft?.tanggal_spkl || item.tanggal_spkl || getTodayIsoDate()
    const payload: PermintaanLembur = draft
      ? {
          ...item,
          nomor_spkl: draft.nomor_spkl.trim() || item.nomor_spkl || getDefaultSpklNomor(activeTanggal),
          tanggal_spkl: activeTanggal,
        }
      : {
          ...item,
          tanggal_spkl: activeTanggal,
          nomor_spkl: item.nomor_spkl?.trim() || getDefaultSpklNomor(activeTanggal),
        }

    setDownloadingWordId(item.id)
    try {
      const fileName = await downloadSpklWord(payload, kepalaBps, includeSpklLampiran)
      onNotify(
        'success',
        'File SPKL Word (.docx) Diunduh',
        `${fileName} (lengkap Kop Surat & Footer BPS) siap dibuka di Microsoft Word.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Membuat SPKL Word',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengekspor SPKL .docx.'
      )
    } finally {
      setDownloadingWordId(null)
    }
  }

  const handleConfirmReject = async () => {
    if (!rejectTarget) return
    const item = rejectTarget
    const draft = getDraft(item)
    setRejectTarget(null)
    setBusyId(item.id)
    try {
      await repository.updatePermintaanLembur(item.id, {
        status: 'ditolak',
        catatan_admin: draft.catatan_admin.trim() || 'Ditolak oleh Admin.',
      })
      await onRefresh()
      onNotify('info', 'Permintaan Lembur Ditolak', `Pengajuan dari ${item.dari} ditandai ditolak.`)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menolak Permintaan',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmDeletePermintaan = async () => {
    if (!deletePermintaanTarget) return
    const target = deletePermintaanTarget
    setDeletePermintaanTarget(null)
    setBusyId(target.id)
    try {
      await repository.deletePermintaanLembur(target.id)
      await onRefresh()
      onNotify(
        'success',
        'Permintaan & SPKL Dihapus',
        `Pengajuan dari ${target.dari} telah dihapus permanen dari database.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menghapus Permintaan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmResetPegawaiMfa = async () => {
    if (!resetMfaTarget) return
    const target = resetMfaTarget
    setResetMfaTarget(null)
    setBusyResetMfaId(target.id)
    try {
      await repository.resetPegawaiTotp(target.id)
      await refreshMfaStatuses()
      onNotify(
        'success',
        'Google Authenticator Direset',
        `${target.nama} dapat scan QR Code baru di Google Authenticator saat login berikutnya.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mereset Google Authenticator',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mereset 2FA.'
      )
    } finally {
      setBusyResetMfaId(null)
    }
  }

  const handleConfirmResetOwnAdminMfa = async () => {
    setConfirmResetAdminMfa(false)
    try {
      await repository.resetOwnAdminTotp()
      onNotify(
        'info',
        'Google Authenticator Admin Direset',
        'Silakan masuk kembali untuk scan QR Code baru di HP Anda.'
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mereset Authenticator Admin',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    }
  }

  const handleConfirmResetTargetAdminMfa = async () => {
    if (!resetAdminAccountTarget) return
    const target = resetAdminAccountTarget
    setResetAdminAccountTarget(null)
    setBusySuperAdminAction(true)
    try {
      await repository.resetAdminAccountMfa(target.user_id)
      await refreshAdminAccounts()
      onNotify(
        'success',
        'Google Authenticator Admin Direset',
        `Akun ${target.email} telah direset dan dapat scan QR Code baru di HP saat login berikutnya.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mereset 2FA Admin',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    } finally {
      setBusySuperAdminAction(false)
    }
  }

  const handleConfirmResetAllPegawaiMfa = async () => {
    setConfirmResetAllPegawaiMfa(false)
    setBusySuperAdminAction(true)
    try {
      const cleared = await repository.resetAllPegawaiTotp()
      await refreshMfaStatuses()
      onNotify(
        'success',
        'Reset Massal 2FA Pegawai Selesai',
        `${cleared} data Google Authenticator pegawai dihapus. Semua pegawai akan diminta scan QR baru saat login.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Mereset Massal 2FA',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      )
    } finally {
      setBusySuperAdminAction(false)
    }
  }

  const handleConfirmDeletePegawai = async () => {
    if (!deletePegawaiTarget) return
    const target = deletePegawaiTarget
    setDeletePegawaiTarget(null)
    if (target.is_pimpinan) {
      onNotify(
        'error',
        'Tidak Dapat Menghapus Kepala BPS Aktif',
        'Tetapkan Kepala BPS pengganti terlebih dahulu sebelum menghapus data ini.'
      )
      return
    }
    try {
      await repository.deletePegawai(target.id)
      await onRefresh()
      onNotify('success', 'Data Pegawai Dihapus', `${target.nama} berhasil dihapus dari Master Pegawai.`)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menghapus Pegawai',
        err instanceof Error ? err.message : 'Pegawai mungkin masih memiliki riwayat laporan/permintaan aktif.'
      )
    }
  }

  const openEditModal = (peg: Pegawai) => {
    setEditForm({
      id: peg.id,
      nama: peg.nama,
      nip: peg.nip,
      golongan: peg.golongan,
      pangkat: peg.pangkat ?? (peg.status_kepegawaian === 'PPPK' ? 'PPPK' : ''),
      jabatan: peg.jabatan,
      status_kepegawaian: peg.status_kepegawaian,
      is_pimpinan: Boolean(peg.is_pimpinan),
    })
  }

  const handleSaveEditPegawai = async (e: FormEvent) => {
    e.preventDefault()
    if (!editForm) return
    if (!editForm.nama.trim() || !editForm.nip.trim() || !editForm.golongan.trim() || !editForm.jabatan.trim()) {
      return
    }
    setSavingEdit(true)
    try {
      const updated = await repository.updatePegawai(editForm.id, {
        nama: editForm.nama.trim(),
        nip: editForm.nip.trim(),
        golongan: editForm.golongan.trim(),
        pangkat: editForm.pangkat.trim() || (editForm.status_kepegawaian === 'PPPK' ? 'PPPK' : '-'),
        jabatan: editForm.jabatan.trim(),
        status_kepegawaian: editForm.status_kepegawaian,
        is_pimpinan: editForm.is_pimpinan,
      })
      await onRefresh()
      setEditForm(null)
      onNotify(
        'success',
        updated.is_pimpinan ? 'Data Kepala BPS Diperbarui' : 'Data Pegawai Diperbarui',
        updated.is_pimpinan
          ? `${updated.nama} (NIP. ${updated.nip}) kini otomatis berlaku pada seluruh surat (Laporan PDF/Excel, Permintaan, SPKL & SPTPL).`
          : `Perubahan data ${updated.nama} berhasil disimpan.`
      )
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menyimpan Perubahan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memperbarui data pegawai.'
      )
    } finally {
      setSavingEdit(false)
    }
  }

  const handleAddPegawai = async (e: FormEvent) => {
    e.preventDefault()
    if (!newNama.trim() || !newNip.trim() || !newGol.trim() || !newJabatan.trim()) return
    setAddingPegawai(true)
    try {
      await repository.createPegawai({
        nama: newNama.trim(),
        nip: newNip.trim(),
        golongan: newGol.trim(),
        pangkat: newPangkat.trim() || (newStatusKepegawaian === 'PPPK' ? 'PPPK' : '-'),
        jabatan: newJabatan.trim(),
        status_kepegawaian: newStatusKepegawaian,
        is_pimpinan: false,
      })
      setNewNama('')
      setNewNip('')
      setNewGol('')
      setNewPangkat('')
      setNewJabatan('')
      await onRefresh()
      onNotify('success', 'Pegawai Ditambahkan', `${newNama.trim()} berhasil masuk ke daftar master pegawai.`)
    } catch (err) {
      onNotify(
        'error',
        'Gagal Menambah Pegawai',
        err instanceof Error ? err.message : 'Periksa apakah NIP sudah terdaftar.'
      )
    } finally {
      setAddingPegawai(false)
    }
  }

  return (
    <div className="stagger-children space-y-5">
      {/* Admin Header Strip + Segmented Sub-view Switcher */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Masuk sebagai {adminUser.isSuperAdmin ? 'Super Admin' : 'Admin'}:{' '}
                <strong style={{ color: 'var(--ink-primary)' }}>{adminUser.email}</strong>
              </p>
              {adminUser.isSuperAdmin && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--bps-orange-soft)', color: 'var(--bps-orange)' }}
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  Super Admin
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span
                className="rounded-full px-2.5 py-1 font-semibold"
                style={{ backgroundColor: 'var(--bps-orange-soft)', color: 'var(--bps-orange)' }}
              >
                {counts.menunggu} Menunggu
              </span>
              <span
                className="rounded-full px-2.5 py-1 font-semibold"
                style={{ backgroundColor: 'var(--bps-green-soft)', color: 'var(--bps-green)' }}
              >
                {counts.disetujui} Disetujui
              </span>
              <span
                className="rounded-full px-2.5 py-1 font-semibold"
                style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
              >
                {counts.ditolak} Ditolak
              </span>
              <span
                className="rounded-full px-2.5 py-1 font-semibold"
                style={{ backgroundColor: 'var(--surface-secondary)', color: 'var(--ink-secondary)' }}
              >
                {pegawaiList.length} Pegawai Master
              </span>
            </div>
          </div>

          <div
            className="no-scrollbar flex w-full self-start overflow-x-auto rounded-xl p-1 sm:inline-flex sm:w-auto"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              border: '1px solid var(--separator)',
            }}
            role="tablist"
            aria-label="Bagian administrasi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'spkl'}
              onClick={() => setSubView('spkl')}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5"
              style={{
                backgroundColor: subView === 'spkl' ? 'var(--surface-solid)' : 'transparent',
                color: subView === 'spkl' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                boxShadow: subView === 'spkl' ? '0 1px 4px rgba(18, 42, 76, 0.10)' : 'none',
              }}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Persetujuan &amp; SPKL</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'pegawai'}
              onClick={() => setSubView('pegawai')}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5"
              style={{
                backgroundColor: subView === 'pegawai' ? 'var(--surface-solid)' : 'transparent',
                color: subView === 'pegawai' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                boxShadow: subView === 'pegawai' ? '0 1px 4px rgba(18, 42, 76, 0.10)' : 'none',
              }}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Master Pegawai</span>
            </button>
            {adminUser.isSuperAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={subView === 'superadmin'}
                onClick={() => setSubView('superadmin')}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5"
                style={{
                  backgroundColor:
                    subView === 'superadmin' ? 'var(--surface-solid)' : 'transparent',
                  color: subView === 'superadmin' ? 'var(--bps-orange)' : 'var(--ink-secondary)',
                  boxShadow:
                    subView === 'superadmin' ? '0 1px 4px rgba(18, 42, 76, 0.10)' : 'none',
                }}
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset 2FA</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {subView === 'spkl' ? (
        <>
          {/* Filter Pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap">
            {(
              [
                { id: 'ALL', label: 'Semua Permintaan' },
                { id: 'menunggu', label: `Menunggu (${counts.menunggu})` },
                { id: 'disetujui', label: `Disetujui (${counts.disetujui})` },
                { id: 'ditolak', label: `Ditolak (${counts.ditolak})` },
              ] as const
            ).map((f) => {
              const active = statusFilter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'var(--surface-primary)',
                    color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                    border: active ? '1px solid transparent' : '1px solid var(--separator)',
                  }}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          {/* Requests List */}
          {filteredRequests.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Tidak ada permintaan lembur pada kategori ini.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((item) => {
                const draft = getDraft(item)
                const isBusy = busyId === item.id
                return (
                  <article key={item.id} className="surface-card rounded-2xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
                            {item.dari}
                          </h3>
                          <PermintaanStatusBadge status={item.status} />
                        </div>
                        <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                          Pengaju: <strong>{item.penandatangan_nama}</strong> (NIP.{' '}
                          <span className="font-mono-tabular">{item.penandatangan_nip}</span>) •
                          Form: {formatTanggalIndonesia(item.tanggal_form)}
                        </p>
                      </div>
                      <span
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--surface-secondary)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {formatPermintaanDatesWord(
                          item.tanggal_list,
                          item.tanggal_mulai,
                          item.tanggal_selesai
                        )}
                      </span>
                    </div>

                    <div
                      className="mt-4 grid grid-cols-1 gap-3 rounded-xl p-3.5 text-xs md:grid-cols-2"
                      style={{
                        backgroundColor: 'var(--surface-secondary)',
                        border: '1px solid var(--separator)',
                      }}
                    >
                      <div>
                        <span className="font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-tertiary)' }}>
                          Kegiatan
                        </span>
                        <p className="mt-1 leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                          {item.kegiatan}
                        </p>
                      </div>
                      <div>
                        <span className="font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-tertiary)' }}>
                          Alasan
                        </span>
                        <p className="mt-1 leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                          {item.alasan}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.pegawai_list.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs"
                          style={{
                            backgroundColor: 'var(--surface-secondary)',
                            color: 'var(--ink-primary)',
                            border: '1px solid var(--separator)',
                          }}
                        >
                          <span className="font-medium">{p.nama}</span>
                          <span style={{ color: 'var(--ink-tertiary)' }}>({p.golongan})</span>
                        </span>
                      ))}
                    </div>

                    <div
                      className="mt-4 grid grid-cols-1 gap-3 pt-4 md:grid-cols-12"
                      style={{ borderTop: '1px solid var(--separator)' }}
                    >
                      <div className="md:col-span-5">
                        <label
                          htmlFor={`spkl-no-${item.id}`}
                          className="mb-1 block text-xs font-semibold"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Nomor Surat SPKL (Manual)
                        </label>
                        <input
                          id={`spkl-no-${item.id}`}
                          type="text"
                          value={draft.nomor_spkl}
                          onChange={(e) =>
                            updateDraft(item.id, item, { nomor_spkl: e.target.value })
                          }
                          placeholder={getDefaultSpklNomor(draft.tanggal_spkl)}
                          className="input-hig font-mono-tabular"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label
                          htmlFor={`spkl-tgl-${item.id}`}
                          className="mb-1 block text-xs font-semibold"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Tanggal Surat SPKL
                        </label>
                        <input
                          id={`spkl-tgl-${item.id}`}
                          type="date"
                          value={draft.tanggal_spkl}
                          onChange={(e) => {
                            const nextDate = e.target.value
                            updateDraft(item.id, item, {
                              tanggal_spkl: nextDate,
                              nomor_spkl: syncNomorSuratYear(draft.nomor_spkl, nextDate),
                            })
                          }}
                          className="input-hig"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label
                          htmlFor={`spkl-note-${item.id}`}
                          className="mb-1 block text-xs font-semibold"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Catatan Admin (Opsional)
                        </label>
                        <input
                          id={`spkl-note-${item.id}`}
                          type="text"
                          value={draft.catatan_admin}
                          onChange={(e) =>
                            updateDraft(item.id, item, { catatan_admin: e.target.value })
                          }
                          placeholder="Catatan persetujuan / alasan penolakan"
                          className="input-hig"
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={includeSpklLampiran}
                          onChange={(e) => setIncludeSpklLampiran(e.target.checked)}
                          className="h-4 w-4 rounded accent-[var(--bps-blue)]"
                        />
                        <span>Sertakan Halaman 2 (Lampiran Daftar Pegawai) saat cetak SPKL</span>
                      </label>

                      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeletePermintaanTarget(item)}
                          aria-label={`Hapus permintaan lembur ${item.dari}`}
                          title="Hapus permanen dari database"
                          className="btn-icon-danger flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold sm:h-10 sm:w-10 sm:px-0"
                          style={{
                            backgroundColor: 'var(--surface-solid)',
                            color: 'var(--bps-red)',
                            border: '1px solid var(--separator-strong)',
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span className="sm:hidden">Hapus</span>
                        </button>

                        {item.status !== 'ditolak' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setRejectTarget(item)}
                            className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                            style={{ color: 'var(--bps-red)' }}
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Tolak</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApproveAndSave(item, false)}
                          className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                          style={{ color: 'var(--bps-green)' }}
                        >
                          {item.status === 'disetujui' ? (
                            <Save className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {item.status === 'disetujui'
                              ? 'Simpan SPKL'
                              : 'Setujui'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || downloadingWordId === item.id}
                          onClick={() => handleDownloadSpklWord(item, true)}
                          className="btn-secondary min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                        >
                          <FileDown className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {downloadingWordId === item.id ? 'Menyiapkan...' : 'Word (.docx)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApproveAndSave(item, true)}
                          className="btn-prominent col-span-2 min-h-[42px] text-xs sm:col-span-1 sm:text-sm"
                        >
                          <Printer className="h-4 w-4" aria-hidden="true" />
                          <span>Cetak SPKL</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      ) : subView === 'pegawai' ? (
        /* MASTER PEGAWAI & KEPALA BPS SUB-VIEW (KHUSUS ADMIN) */
        <div className="space-y-5">
          {/* KARTU KEPALA BPS AKTIF (PENANDATANGAN GLOBAL SEMUA SURAT & EXCEL) */}
          <section
            className="surface-card rounded-2xl p-5 sm:p-6"
            style={{ borderColor: 'var(--bps-blue)' }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: 'var(--bps-blue-soft)',
                    color: 'var(--bps-blue)',
                  }}
                >
                  <Crown className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                      style={{
                        backgroundColor: 'var(--bps-blue-soft)',
                        color: 'var(--bps-blue)',
                      }}
                    >
                      Kepala BPS Aktif
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--surface-secondary)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Khusus Edit Admin
                    </span>
                  </div>
                  <h3 className="text-lg font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
                    {kepalaBps.nama}
                  </h3>
                  <p className="font-mono-tabular text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                    NIP. {kepalaBps.nip} &nbsp;&bull;&nbsp; Gol. {kepalaBps.golongan}
                    {kepalaBps.pangkat ? ` (${kepalaBps.pangkat})` : ''}
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
                    Otomatis berlaku pada seluruh tanda tangan resmi: <strong>Laporan Lembur (PDF &amp; Excel)</strong>,{' '}
                    <strong>Form Permintaan</strong>, <strong>SPKL</strong>, dan <strong>SPTPL</strong> (KPA:{' '}
                    <span className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      {kepalaBps.namaSptpl}
                    </span>
                    ).
                  </p>
                </div>
              </div>

              {activeKepalaPegawai && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(activeKepalaPegawai)}
                    className="btn-prominent"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit Data Kepala BPS</span>
                  </button>
                  {!adminUser.isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirmResetAdminMfa(true)}
                      className="btn-secondary"
                      title="Reset Google Authenticator akun Admin jika ganti HP"
                    >
                      <Smartphone className="h-4 w-4" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
                      <span>Reset 2FA Admin</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* FORM TAMBAH PEGAWAI BARU */}
            <form
              onSubmit={handleAddPegawai}
              className="surface-card h-fit rounded-2xl p-5 lg:col-span-5"
            >
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
                <h3 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Tambah Master Pegawai
                </h3>
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                Pegawai baru otomatis tersedia di Login, Absensi, Permintaan, dan SPTPL.
              </p>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="pgw-nama"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    id="pgw-nama"
                    type="text"
                    value={newNama}
                    onChange={(e) => setNewNama(e.target.value)}
                    placeholder="Contoh: Budi Santoso, SST"
                    className="input-hig"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="pgw-nip"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    NIP (18 Digit)
                  </label>
                  <input
                    id="pgw-nip"
                    type="text"
                    value={newNip}
                    onChange={(e) => setNewNip(e.target.value)}
                    placeholder="19950101 202012 1 001"
                    className="input-hig font-mono-tabular"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pgw-gol"
                      className="mb-1 block text-xs font-semibold"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Golongan
                    </label>
                    <input
                      id="pgw-gol"
                      type="text"
                      value={newGol}
                      onChange={(e) => setNewGol(e.target.value)}
                      placeholder="III.b atau IX"
                      className="input-hig"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pgw-status"
                      className="mb-1 block text-xs font-semibold"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Status Kepegawaian
                    </label>
                    <GlassSelect
                      id="pgw-status"
                      value={newStatusKepegawaian}
                      options={[
                        {
                          value: 'PNS',
                          label: 'PNS',
                          subtitle: 'Pegawai Negeri Sipil',
                          badge: 'PNS',
                          badgeTone: 'violet',
                        },
                        {
                          value: 'PPPK',
                          label: 'PPPK',
                          subtitle: 'Pegawai Pemerintah dengan Perjanjian Kerja',
                          badge: 'PPPK',
                          badgeTone: 'amber',
                        },
                      ]}
                      ariaLabel="Status Kepegawaian"
                      onChange={(val) => setNewStatusKepegawaian(val as StatusKepegawaian)}
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="pgw-pangkat"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Pangkat (Opsional)
                  </label>
                  <input
                    id="pgw-pangkat"
                    type="text"
                    value={newPangkat}
                    onChange={(e) => setNewPangkat(e.target.value)}
                    placeholder="Contoh: Penata Muda Tingkat I / PPPK"
                    className="input-hig"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pgw-jabatan"
                    className="mb-1 block text-xs font-semibold"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Jabatan
                  </label>
                  <input
                    id="pgw-jabatan"
                    type="text"
                    value={newJabatan}
                    onChange={(e) => setNewJabatan(e.target.value)}
                    placeholder="Statistisi Ahli Pertama"
                    className="input-hig"
                    required
                  />
                </div>
                <button type="submit" disabled={addingPegawai} className="btn-prominent w-full">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{addingPegawai ? 'Menyimpan...' : 'Simpan Pegawai Baru'}</span>
                </button>
              </div>
            </form>

            {/* DAFTAR MASTER PEGAWAI + EDIT PER BARIS */}
            <section className="surface-card overflow-hidden rounded-2xl lg:col-span-7">
              <div
                className="space-y-3 px-5 py-4"
                style={{ borderBottom: '1px solid var(--separator)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                        Daftar Master Pegawai
                      </h3>
                      <p className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                        Menampilkan {filteredPegawai.length} dari {pegawaiList.length} pegawai
                      </p>
                    </div>
                  </div>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-tertiary)' }}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={pegawaiSearch}
                    onChange={(e) => setPegawaiSearch(e.target.value)}
                    placeholder="Cari nama pegawai, NIP, golongan, atau jabatan..."
                    aria-label="Cari di master pegawai"
                    className="input-hig pl-10"
                  />
                </div>

                {/* Smooth Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter daftar pegawai">
                  {(
                    [
                      { id: 'ALL', label: `Semua (${pegawaiList.length})`, tone: 'blue' },
                      {
                        id: 'PNS',
                        label: `PNS (${pegawaiList.filter((p) => p.status_kepegawaian === 'PNS').length})`,
                        tone: 'blue',
                      },
                      {
                        id: 'PPPK',
                        label: `PPPK (${pegawaiList.filter((p) => p.status_kepegawaian === 'PPPK').length})`,
                        tone: 'orange',
                      },
                      {
                        id: 'MFA_ACTIVE',
                        label: `2FA Aktif (${Object.values(mfaStatusMap).filter((m) => m.enabled).length})`,
                        tone: 'green',
                      },
                    ] as const
                  ).map((pill) => {
                    const active = pegawaiFilter === pill.id
                    const activeBg =
                      pill.tone === 'green'
                        ? 'var(--bps-green-soft)'
                        : pill.tone === 'orange'
                          ? 'var(--bps-orange-soft)'
                          : 'var(--bps-blue-soft)'
                    const activeColor =
                      pill.tone === 'green'
                        ? 'var(--bps-green)'
                        : pill.tone === 'orange'
                          ? 'var(--bps-orange)'
                          : 'var(--bps-blue)'
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPegawaiFilter(pill.id)}
                        className="rounded-full px-3 py-1 text-xs font-semibold transition-all duration-200 hover:scale-[1.03] active:scale-[0.97]"
                        style={{
                          backgroundColor: active ? activeBg : 'var(--surface-secondary)',
                          color: active ? activeColor : 'var(--ink-secondary)',
                          border: active
                            ? `1px solid ${activeColor}`
                            : '1px solid var(--separator)',
                        }}
                      >
                        {pill.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Inset Rounded Cards List — Ultra Clean Soft Hairline Design */}
              <div
                className="max-h-[580px] space-y-2 overflow-y-auto p-3.5 glass-scroll"
                style={{ backgroundColor: 'var(--surface-secondary)' }}
              >
                {filteredPegawai.length === 0 ? (
                  <div
                    className="rounded-2xl px-6 py-10 text-center"
                    style={{
                      backgroundColor: 'var(--surface-solid)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <p className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      Pegawai tidak ditemukan
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
                      Coba ubah kata kunci pencarian atau pilih filter &ldquo;Semua&rdquo;.
                    </p>
                  </div>
                ) : (
                  filteredPegawai.map((p, idx) => {
                    const isMfaActive = Boolean(mfaStatusMap[p.id]?.enabled)
                    return (
                      <div
                        key={p.id}
                        style={{ animationDelay: `${Math.min(idx * 24, 220)}ms` }}
                        className="pegawai-row-card flex flex-col gap-3 rounded-2xl px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          {/* Crisp Initials Avatar Squircle */}
                          <div className="relative shrink-0">
                            <div
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold tracking-tight"
                              style={{
                                background: p.is_pimpinan
                                  ? 'var(--accent-gradient)'
                                  : p.status_kepegawaian === 'PPPK'
                                    ? 'var(--bps-orange-soft)'
                                    : 'var(--bps-blue-soft)',
                                color: p.is_pimpinan
                                  ? '#FFFFFF'
                                  : p.status_kepegawaian === 'PPPK'
                                    ? 'var(--bps-orange)'
                                    : 'var(--bps-blue)',
                              }}
                              aria-hidden="true"
                            >
                              {p.is_pimpinan ? (
                                <Crown className="h-4 w-4" />
                              ) : (
                                getPegawaiInitials(p.nama)
                              )}
                            </div>
                            {isMfaActive && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[var(--surface-solid)]"
                                style={{ backgroundColor: 'var(--bps-green)' }}
                                title="Google Authenticator aktif"
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-sm font-semibold leading-snug"
                                style={{ color: 'var(--ink-primary)' }}
                              >
                                {p.nama}
                              </span>
                              <KepegawaianBadge status={p.status_kepegawaian} />
                              {p.is_pimpinan && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                                  style={{
                                    backgroundColor: 'var(--bps-blue-soft)',
                                    color: 'var(--bps-blue)',
                                  }}
                                >
                                  <Crown className="h-3 w-3" aria-hidden="true" />
                                  Kepala BPS
                                </span>
                              )}
                              {isMfaActive ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                                  style={{
                                    backgroundColor: 'var(--bps-green-soft)',
                                    color: 'var(--bps-green)',
                                  }}
                                  title="Google Authenticator aktif untuk pegawai ini"
                                >
                                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                  2FA Aktif
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                                  style={{
                                    backgroundColor: 'var(--surface-secondary)',
                                    color: 'var(--ink-tertiary)',
                                  }}
                                  title="Akan otomatis diminta scan QR saat login pertama kali"
                                >
                                  Belum 2FA
                                </span>
                              )}
                            </div>

                            <p
                              className="font-mono-tabular mt-1 text-xs leading-snug"
                              style={{ color: 'var(--ink-secondary)' }}
                            >
                              NIP. {p.nip} &bull; Gol. {p.golongan}
                              {p.pangkat && p.pangkat !== '-' ? ` (${p.pangkat})` : ''}
                            </p>
                            <p
                              className="mt-0.5 truncate text-xs"
                              style={{ color: 'var(--ink-tertiary)' }}
                            >
                              {p.jabatan}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:pl-2">
                          {mfaStatusMap[p.id] && (
                            <button
                              type="button"
                              disabled={busyResetMfaId === p.id}
                              onClick={() => setResetMfaTarget(p)}
                              title="Reset Google Authenticator pegawai (jika ganti / hilang HP)"
                              className="btn-secondary !min-h-[36px] !rounded-xl !px-2.5 !py-1.5 !text-xs"
                            >
                              <RotateCcw
                                className="h-3.5 w-3.5"
                                style={{ color: 'var(--bps-orange)' }}
                                aria-hidden="true"
                              />
                              <span className="hidden sm:inline">
                                {busyResetMfaId === p.id ? 'Mereset...' : 'Reset 2FA'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="btn-secondary !min-h-[36px] !rounded-xl !px-3 !py-1.5 !text-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          {!p.is_pimpinan && (
                            <button
                              type="button"
                              onClick={() => setDeletePegawaiTarget(p)}
                              aria-label={`Hapus pegawai ${p.nama}`}
                              title="Hapus dari Master Pegawai"
                              className="btn-icon-danger flex h-9 w-9 items-center justify-center rounded-xl"
                              style={{
                                backgroundColor: 'var(--surface-solid)',
                                color: 'var(--bps-red)',
                                border: '1px solid var(--separator-strong)',
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* SUB-VIEW 3: PANEL SUPER ADMIN — PEMULIHAN & RESET GOOGLE AUTHENTICATOR */
        <div className="space-y-5">
          {/* Header Banner Super Admin */}
          <section
            className="surface-card rounded-2xl p-5"
            style={{
              background:
                'linear-gradient(135deg, var(--surface-primary) 0%, var(--bps-orange-soft) 100%)',
              borderColor: 'var(--bps-orange)',
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: 'var(--bps-orange-soft)', color: 'var(--bps-orange)' }}
                >
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
                    Panel Super Admin — Pemulihan Google Authenticator
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    Reset Google Authenticator milik <strong>Admin</strong> maupun{' '}
                    <strong>seluruh Pegawai</strong> yang HP-nya hilang, diganti, atau aplikasinya
                    terhapus agar bisa langsung scan QR Code baru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingAdminAccounts || busySuperAdminAction}
                onClick={() => {
                  void refreshAdminAccounts()
                  void refreshMfaStatuses()
                }}
                className="btn-secondary shrink-0"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingAdminAccounts ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Muat Ulang Status</span>
              </button>
            </div>
          </section>

          {/* KARTU 1: RESET GOOGLE AUTHENTICATOR AKUN ADMIN */}
          <section className="surface-card overflow-hidden rounded-2xl">
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"
              style={{ borderBottom: '1px solid var(--separator)' }}
            >
              <div>
                <h3 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Akun Admin ({adminAccounts.length})
                </h3>
                <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Reset 2FA Admin (termasuk akun Bu Fitri) akan langsung memunculkan QR Code baru
                  saat Admin masuk kembali.
                </p>
              </div>
            </div>

            {adminAccountsError ? (
              <div className="p-5">
                <div
                  className="rounded-xl p-4 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bps-red-soft)',
                    color: 'var(--bps-red)',
                  }}
                >
                  {adminAccountsError}
                </div>
              </div>
            ) : loadingAdminAccounts && adminAccounts.length === 0 ? (
              <div className="p-6 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
                Memuat daftar akun Admin...
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--separator)' }}>
                {adminAccounts.map((acc) => (
                  <div
                    key={acc.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {acc.email}
                        </span>
                        {acc.is_super_admin ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: 'var(--bps-orange-soft)',
                              color: 'var(--bps-orange)',
                            }}
                          >
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            Super Admin (Bebas Kunci 2FA)
                          </span>
                        ) : acc.totp_enabled ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'var(--bps-green-soft)',
                              color: 'var(--bps-green)',
                            }}
                          >
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            2FA Aktif
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              backgroundColor: 'var(--surface-secondary)',
                              color: 'var(--ink-tertiary)',
                            }}
                          >
                            Belum 2FA (Siap Scan QR Baru)
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
                        Login terakhir:{' '}
                        {acc.last_sign_in_at
                          ? new Date(acc.last_sign_in_at).toLocaleString('id-ID')
                          : 'Belum pernah login'}
                      </p>
                    </div>

                    {!acc.is_super_admin && (
                      <button
                        type="button"
                        disabled={busySuperAdminAction || acc.totp_count === 0}
                        onClick={() => setResetAdminAccountTarget(acc)}
                        className="btn-secondary !min-h-[38px] !px-3.5 !py-1.5 !text-xs"
                      >
                        <RotateCcw
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--bps-orange)' }}
                          aria-hidden="true"
                        />
                        <span>
                          {acc.totp_count > 0 ? 'Reset 2FA Admin Ini' : 'Sudah Direset'}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* KARTU 2: RESET GOOGLE AUTHENTICATOR SELURUH PEGAWAI */}
          <section className="surface-card overflow-hidden rounded-2xl">
            <div
              className="space-y-3 px-5 py-4"
              style={{ borderBottom: '1px solid var(--separator)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    Google Authenticator Pegawai ({Object.values(mfaStatusMap).filter((m) => m.enabled).length}{' '}
                    / {pegawaiList.length} Aktif)
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    Reset satu per satu atau reset massal seluruh pegawai sekaligus.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={
                    busySuperAdminAction || Object.keys(mfaStatusMap).length === 0
                  }
                  onClick={() => setConfirmResetAllPegawaiMfa(true)}
                  className="btn-icon-danger inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bps-red-soft)',
                    color: 'var(--bps-red)',
                    border: '1px solid var(--bps-red)',
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset 2FA Semua Pegawai</span>
                </button>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--ink-tertiary)' }}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={superAdminSearch}
                  onChange={(e) => setSuperAdminSearch(e.target.value)}
                  placeholder="Cari nama pegawai atau NIP untuk mereset 2FA..."
                  aria-label="Cari pegawai untuk reset 2FA"
                  className="input-hig pl-10"
                />
              </div>
            </div>

            <div
              className="max-h-[460px] space-y-2 overflow-y-auto p-3.5 glass-scroll"
              style={{ backgroundColor: 'var(--surface-secondary)' }}
            >
              {filteredSuperAdminPegawai.map((p, idx) => {
                const status = mfaStatusMap[p.id]
                return (
                  <div
                    key={p.id}
                    style={{ animationDelay: `${Math.min(idx * 22, 200)}ms` }}
                    className="pegawai-row-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                        style={{
                          backgroundColor: status?.enabled
                            ? 'var(--bps-green-soft)'
                            : 'var(--bps-blue-soft)',
                          color: status?.enabled ? 'var(--bps-green)' : 'var(--bps-blue)',
                        }}
                        aria-hidden="true"
                      >
                        {getPegawaiInitials(p.nama)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                            {p.nama}
                          </span>
                          {status?.enabled ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                              style={{
                                backgroundColor: 'var(--bps-green-soft)',
                                color: 'var(--bps-green)',
                              }}
                            >
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              2FA Aktif
                            </span>
                          ) : status ? (
                            <span
                              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                              style={{
                                backgroundColor: 'var(--bps-orange-soft)',
                                color: 'var(--bps-orange)',
                              }}
                            >
                              Menunggu Scan QR
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                              style={{
                                backgroundColor: 'var(--surface-secondary)',
                                color: 'var(--ink-tertiary)',
                              }}
                            >
                              Belum 2FA
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tabular mt-0.5 truncate text-xs" style={{ color: 'var(--ink-tertiary)' }}>
                          NIP. {p.nip} &bull; {p.jabatan}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!status || busyResetMfaId === p.id}
                      onClick={() => setResetMfaTarget(p)}
                      className="btn-secondary !min-h-[36px] !rounded-xl !px-3 !py-1.5 !text-xs"
                    >
                      <RotateCcw
                        className="h-3.5 w-3.5"
                        style={{ color: status ? 'var(--bps-orange)' : 'var(--ink-tertiary)' }}
                        aria-hidden="true"
                      />
                      <span>
                        {busyResetMfaId === p.id
                          ? 'Mereset...'
                          : status
                            ? 'Reset 2FA'
                            : 'Belum Aktif'}
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      )}

      {/* MODAL EDIT PEGAWAI / KEPALA BPS (LIQUID GLASS — KHUSUS ADMIN) */}
      {editForm && (
        <div
          className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4"
          style={{ backgroundColor: 'rgba(12, 18, 29, 0.50)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-pegawai-title"
        >
          <form
            onSubmit={handleSaveEditPegawai}
            className="liquid-glass-elevated animate-modal-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-4 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
                >
                  {editForm.is_pimpinan ? (
                    <Crown className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Pencil className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h3
                    id="edit-pegawai-title"
                    className="text-base font-bold"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {editForm.is_pimpinan ? 'Edit Data Kepala BPS' : 'Edit Data Pegawai'}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    Perubahan tersimpan langsung ke tabel master <code className="font-mono-tabular">pegawai</code> Supabase.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditForm(null)}
                aria-label="Tutup dialog edit"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="edit-pgw-nama"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Nama Lengkap &amp; Gelar
                </label>
                <input
                  id="edit-pgw-nama"
                  type="text"
                  value={editForm.nama}
                  onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })}
                  className="input-hig"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="edit-pgw-nip"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  NIP (18 Digit)
                </label>
                <input
                  id="edit-pgw-nip"
                  type="text"
                  value={editForm.nip}
                  onChange={(e) => setEditForm({ ...editForm, nip: e.target.value })}
                  className="input-hig font-mono-tabular"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-pgw-gol"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Golongan
                  </label>
                  <input
                    id="edit-pgw-gol"
                    type="text"
                    value={editForm.golongan}
                    onChange={(e) => setEditForm({ ...editForm, golongan: e.target.value })}
                    className="input-hig"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-pgw-status"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Status Kepegawaian
                  </label>
                  <GlassSelect
                    id="edit-pgw-status"
                    value={editForm.status_kepegawaian}
                    options={[
                      { value: 'PNS', label: 'PNS', badge: 'PNS', badgeTone: 'violet' },
                      { value: 'PPPK', label: 'PPPK', badge: 'PPPK', badgeTone: 'amber' },
                    ]}
                    ariaLabel="Status Kepegawaian"
                    onChange={(val) =>
                      setEditForm({ ...editForm, status_kepegawaian: val as StatusKepegawaian })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-pgw-pangkat"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Pangkat
                  </label>
                  <input
                    id="edit-pgw-pangkat"
                    type="text"
                    value={editForm.pangkat}
                    onChange={(e) => setEditForm({ ...editForm, pangkat: e.target.value })}
                    placeholder="Contoh: Pembina Tingkat I"
                    className="input-hig"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-pgw-jabatan"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Jabatan
                  </label>
                  <input
                    id="edit-pgw-jabatan"
                    type="text"
                    value={editForm.jabatan}
                    onChange={(e) => setEditForm({ ...editForm, jabatan: e.target.value })}
                    className="input-hig"
                    required
                  />
                </div>
              </div>

              {/* Toggle Kepala BPS / Pimpinan */}
              <div
                className="rounded-xl p-3.5"
                style={{
                  backgroundColor: editForm.is_pimpinan
                    ? 'var(--bps-blue-soft)'
                    : 'var(--surface-secondary)',
                  border: editForm.is_pimpinan
                    ? '1px solid var(--bps-blue)'
                    : '1px solid var(--separator)',
                }}
              >
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={editForm.is_pimpinan}
                    onChange={(e) =>
                      setEditForm({ ...editForm, is_pimpinan: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--bps-blue)]"
                  />
                  <span className="text-xs leading-relaxed">
                    <strong style={{ color: 'var(--ink-primary)' }}>
                      Tetapkan sebagai Kepala BPS Kabupaten Kuantan Singingi (Pimpinan)
                    </strong>
                    <span className="mt-0.5 block" style={{ color: 'var(--ink-secondary)' }}>
                      Jika dicentang, Nama &amp; NIP ini otomatis menjadi penandatangan resmi pada
                      seluruh Laporan Hasil Lembur (PDF &amp; Excel), Form Permintaan Lembur, SPKL,
                      dan SPTPL.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditForm(null)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button type="submit" disabled={savingEdit} className="btn-prominent">
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Reject Dialog */}
      <ConfirmDialog
        open={rejectTarget !== null}
        title="Tolak Permintaan Lembur?"
        description={
          rejectTarget
            ? `Permintaan lembur dari ${rejectTarget.dari} (${formatPermintaanDatesWord(rejectTarget.tanggal_list, rejectTarget.tanggal_mulai, rejectTarget.tanggal_selesai)}) akan ditandai Ditolak.`
            : ''
        }
        confirmLabel="Tolak Permintaan"
        destructive
        onConfirm={handleConfirmReject}
        onCancel={() => setRejectTarget(null)}
      />

      {/* Confirm Delete Permintaan/SPKL Dialog */}
      <ConfirmDialog
        open={deletePermintaanTarget !== null}
        title="Hapus Permanen Permintaan & SPKL?"
        description={
          deletePermintaanTarget
            ? `Data pengajuan dari ${deletePermintaanTarget.dari} (${formatPermintaanDatesWord(deletePermintaanTarget.tanggal_list, deletePermintaanTarget.tanggal_mulai, deletePermintaanTarget.tanggal_selesai)}) akan dihapus permanen dari database.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        destructive
        onConfirm={handleConfirmDeletePermintaan}
        onCancel={() => setDeletePermintaanTarget(null)}
      />

      {/* Confirm Reset Pegawai Google Authenticator Dialog */}
      <ConfirmDialog
        open={resetMfaTarget !== null}
        title="Reset Google Authenticator Pegawai?"
        description={
          resetMfaTarget
            ? `Google Authenticator milik ${resetMfaTarget.nama} akan dihapus. Saat login berikutnya, pegawai ini akan diminta scan QR Code baru di HP mereka.`
            : ''
        }
        confirmLabel="Ya, Reset 2FA"
        destructive
        onConfirm={() => void handleConfirmResetPegawaiMfa()}
        onCancel={() => setResetMfaTarget(null)}
      />

      {/* Confirm Reset Own Admin Google Authenticator Dialog */}
      <ConfirmDialog
        open={confirmResetAdminMfa}
        title="Reset Google Authenticator Admin?"
        description="Google Authenticator untuk akun Admin saat ini akan dihapus dan Anda akan otomatis keluar. Saat login kembali, Anda akan diminta scan QR Code baru di HP baru Anda."
        confirmLabel="Reset & Keluar"
        destructive
        onConfirm={() => void handleConfirmResetOwnAdminMfa()}
        onCancel={() => setConfirmResetAdminMfa(false)}
      />

      {/* Confirm Reset Target Admin Account MFA (Super Admin Only) */}
      <ConfirmDialog
        open={resetAdminAccountTarget !== null}
        title="Reset Google Authenticator Akun Admin?"
        description={
          resetAdminAccountTarget
            ? `Google Authenticator untuk akun Admin ${resetAdminAccountTarget.email} akan dihapus dan sesi lamanya akan diakhiri. Saat Admin login kembali, QR Code baru otomatis muncul.`
            : ''
        }
        confirmLabel="Ya, Reset 2FA Admin"
        destructive
        onConfirm={() => void handleConfirmResetTargetAdminMfa()}
        onCancel={() => setResetAdminAccountTarget(null)}
      />

      {/* Confirm Mass Reset All Pegawai MFA (Super Admin Only) */}
      <ConfirmDialog
        open={confirmResetAllPegawaiMfa}
        title="Reset Google Authenticator SEMUA Pegawai?"
        description="Seluruh data 2FA pegawai akan dihapus. Semua pegawai harus memindai QR Code baru di Google Authenticator saat login berikutnya."
        confirmLabel="Reset Semua 2FA Pegawai"
        destructive
        onConfirm={() => void handleConfirmResetAllPegawaiMfa()}
        onCancel={() => setConfirmResetAllPegawaiMfa(false)}
      />

      {/* Confirm Delete Pegawai Dialog */}
      <ConfirmDialog
        open={deletePegawaiTarget !== null}
        title="Hapus Data Pegawai?"
        description={
          deletePegawaiTarget
            ? `${deletePegawaiTarget.nama} (NIP. ${deletePegawaiTarget.nip}) akan dihapus dari Master Pegawai.`
            : ''
        }
        confirmLabel="Hapus Pegawai"
        destructive
        onConfirm={handleConfirmDeletePegawai}
        onCancel={() => setDeletePegawaiTarget(null)}
      />

      {/* Print SPKL Modal */}
      <PrintModal
        open={printSpkl !== null}
        title="Surat Perintah Kerja Lembur (SPKL)"
        subtitle={
          printSpkl
            ? `${printSpkl.nomor_spkl || getDefaultSpklNomor(printSpkl.tanggal_spkl)} • ${printSpkl.dari}`
            : undefined
        }
        canEditContent
        onClose={() => setPrintSpkl(null)}
        onDownloadWord={printSpkl ? () => handleDownloadSpklWord(printSpkl, false) : undefined}
        downloadingWord={printSpkl !== null && downloadingWordId === printSpkl.id}
        inlineEditor={
          printSpkl ? (
            <>
              <label className="flex w-full flex-col gap-1 text-xs font-semibold sm:min-w-[240px] sm:flex-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                  Edit Nomor SPKL:
                </span>
                <input
                  type="text"
                  value={printSpkl.nomor_spkl ?? getDefaultSpklNomor(printSpkl.tanggal_spkl)}
                  onChange={(e) => {
                    const next = e.target.value
                    setPrintSpkl((prev) => (prev ? { ...prev, nomor_spkl: next } : prev))
                    updateDraft(printSpkl.id, printSpkl, { nomor_spkl: next })
                  }}
                  aria-label="Edit Nomor Surat SPKL langsung sebelum cetak atau unduh Word"
                  className="input-hig font-mono-tabular min-h-[38px] py-1.5 text-sm sm:min-h-[36px] sm:text-xs"
                />
              </label>
              <div className="flex w-full flex-wrap items-center gap-2 text-xs font-semibold sm:w-auto">
                <span className="shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                  Tanggal:
                </span>
                <input
                  type="date"
                  value={printSpkl.tanggal_spkl ?? getTodayIsoDate()}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    const syncedNomor = syncNomorSuratYear(
                      printSpkl.nomor_spkl ?? getDefaultSpklNomor(nextDate),
                      nextDate
                    )
                    setPrintSpkl((prev) =>
                      prev ? { ...prev, tanggal_spkl: nextDate, nomor_spkl: syncedNomor } : prev
                    )
                    updateDraft(printSpkl.id, printSpkl, {
                      tanggal_spkl: nextDate,
                      nomor_spkl: syncedNomor,
                    })
                  }}
                  aria-label="Edit Tanggal Surat SPKL"
                  className="input-hig min-h-[38px] flex-1 py-1.5 text-sm sm:min-h-[36px] sm:w-auto sm:flex-none sm:text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const today = getTodayIsoDate()
                    const syncedNomor = syncNomorSuratYear(
                      printSpkl.nomor_spkl ?? getDefaultSpklNomor(today),
                      today
                    )
                    setPrintSpkl((prev) =>
                      prev ? { ...prev, tanggal_spkl: today, nomor_spkl: syncedNomor } : prev
                    )
                    updateDraft(printSpkl.id, printSpkl, {
                      tanggal_spkl: today,
                      nomor_spkl: syncedNomor,
                    })
                  }}
                  className="btn-secondary min-h-[38px] px-2.5 py-1 text-xs sm:min-h-[36px]"
                  title="Samakan Tanggal, Bulan, Tahun DIPA & Nomor SPKL ke hari ini"
                >
                  Hari Ini
                </button>
              </div>
            </>
          ) : undefined
        }
      >
        {printSpkl && (
          <SpklPrint
            permintaan={printSpkl}
            includeLampiran={includeSpklLampiran}
            kepalaBps={kepalaBps}
          />
        )}
      </PrintModal>
    </div>
  )
}
