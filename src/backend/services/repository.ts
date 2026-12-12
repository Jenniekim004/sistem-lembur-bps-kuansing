import { BPS_INFO, STORAGE_BUCKET } from '@shared/constants'
import {
  INITIAL_DEMO_LAPORAN,
  INITIAL_DEMO_PEGAWAI,
  INITIAL_DEMO_PERMINTAAN,
  INITIAL_DEMO_SPTPL,
} from '@backend/data/demoData'
import { isSupabaseConfigured, supabase } from '@backend/config/supabase'
import { parseKegiatanSlots } from '@backend/services/overtime'
import {
  buildOtpAuthUri,
  generateQrDataUrl,
  generateRandomBase32Secret,
  TOTP_ISSUER,
  verifyTotpCodeLocal,
} from '@backend/services/totp'
import type {
  AdminAccountMfaInfo,
  AdminMfaChallengeState,
  AdminSessionStatus,
  AdminStep1Result,
  AdminUser,
  LaporanLembur,
  Pegawai,
  PegawaiMfaBeginResult,
  PegawaiMfaStatus,
  PegawaiMfaVerifyResult,
  PegawaiSnapshot,
  PermintaanLembur,
  PermintaanStatus,
  SptplArsip,
  SptplPegawaiEntry,
  StatusKepegawaian,
} from '@shared/types'

const STORAGE_KEYS = {
  pegawai: 'bps_lembur_demo_pegawai_v2',
  permintaan: 'bps_lembur_demo_permintaan_v2',
  laporan: 'bps_lembur_demo_laporan_v2',
  sptpl: 'bps_lembur_demo_sptpl_v2',
  adminSession: 'bps_lembur_demo_admin_v2',
  pegawaiSession: 'bps_lembur_pegawai_session_v2',
  demoPegawaiMfa: 'sijalur_demo_pegawai_mfa_v1',
  demoAdminMfa: 'sijalur_demo_admin_mfa_v1',
} as const

interface DemoMfaRecord {
  secret: string
  enabled: boolean
  enrolled_at?: string | null
  last_verified_at?: string | null
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback))
      return fallback
    }
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Quota exceeded or storage disabled
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatSupabaseError(context: string, message: string): Error {
  const lower = message.toLowerCase()
  if (lower.includes('permission denied')) {
    return new Error(
      `${context}: Izin akses tabel Supabase belum aktif (${message}). Jalankan GRANT & RLS di Supabase SQL Editor.`
    )
  }
  if (lower.includes('row-level security')) {
    return new Error(
      `${context}: Kebijakan RLS Supabase menolak operasi ini (${message}). Pastikan Anda sudah login Admin atau kebijakan RLS sudah aktif.`
    )
  }
  return new Error(`${context}: ${message}`)
}

function safeJsonArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[]
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val)
      return Array.isArray(parsed) ? (parsed as T[]) : []
    } catch {
      return []
    }
  }
  return []
}

function normalizeStatusKepegawaian(val: unknown): StatusKepegawaian {
  return String(val ?? 'PNS').toUpperCase().includes('PPPK') ? 'PPPK' : 'PNS'
}

function normalizePermintaanStatus(val: unknown): PermintaanStatus {
  const s = String(val ?? '').trim().toLowerCase()
  if (s.includes('setuju') || s === 'approved') return 'disetujui'
  if (s.includes('tolak') || s === 'rejected') return 'ditolak'
  return 'menunggu'
}

/**
 * Extracts HH:MM cleanly from TIME ("08:00:00"), TEXT ("08:00"), or TIMESTAMPTZ ISO strings.
 */
function normalizeTimeHHMM(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null
  const str = String(val).trim()
  // Direct HH:MM or HH:MM:SS
  const plainMatch = str.match(/^(\d{1,2}):(\d{2})/)
  if (plainMatch) {
    return `${plainMatch[1].padStart(2, '0')}:${plainMatch[2]}`
  }
  // ISO timestamp -> convert to local HH:MM
  const dt = new Date(str)
  if (!Number.isNaN(dt.getTime())) {
    const h = String(dt.getHours()).padStart(2, '0')
    const m = String(dt.getMinutes()).padStart(2, '0')
    return `${h}:${m}`
  }
  return str.slice(0, 5)
}

function normalizePegawai(row: Record<string, unknown>): Pegawai {
  return {
    id: String(row.id ?? ''),
    nama: String(row.nama ?? ''),
    nip: String(row.nip ?? ''),
    golongan: String(row.golongan ?? ''),
    jabatan: String(row.jabatan ?? ''),
    pangkat: row.pangkat ? String(row.pangkat) : undefined,
    status_kepegawaian: normalizeStatusKepegawaian(row.status_kepegawaian),
    is_pimpinan: row.is_pimpinan === true,
    is_active: row.is_active !== false,
    created_at: row.created_at ? String(row.created_at) : undefined,
  }
}

function toPegawaiSnapshot(p: Pegawai): PegawaiSnapshot {
  return {
    id: p.id,
    nama: p.nama,
    nip: p.nip,
    golongan: p.golongan,
    jabatan: p.jabatan,
    status_kepegawaian: p.status_kepegawaian,
  }
}

function readPermintaanDatesCache(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem('bps_lembur_permintaan_dates_v1')
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
  } catch {
    return {}
  }
}

function savePermintaanDatesCache(ids: string[], dates: string[] | undefined): void {
  if (!dates || dates.length === 0 || ids.length === 0) return
  try {
    const cache = readPermintaanDatesCache()
    for (const id of ids) {
      if (id) cache[id] = dates
    }
    localStorage.setItem('bps_lembur_permintaan_dates_v1', JSON.stringify(cache))
  } catch {
    // ignore storage limits
  }
}

function removePermintaanDateCache(id: string): void {
  try {
    const cache = readPermintaanDatesCache()
    if (id in cache) {
      delete cache[id]
      localStorage.setItem('bps_lembur_permintaan_dates_v1', JSON.stringify(cache))
    }
  } catch {
    // ignore
  }
}

/**
 * Extract relative file path inside Supabase Storage bucket `dokumentasi-lembur`
 * from its public URL so deleted reports also clean up their storage photos.
 */
function extractStoragePathFromPublicUrl(url: string): string | null {
  if (!url) return null
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`
  const idx = url.indexOf(marker)
  if (idx === -1) return null
  const rawPath = url.slice(idx + marker.length).split('?')[0]
  try {
    return decodeURIComponent(rawPath)
  } catch {
    return rawPath
  }
}

function normalizePermintaan(row: Record<string, unknown>): PermintaanLembur {
  const joinedPegawai =
    row.pegawai && typeof row.pegawai === 'object'
      ? [toPegawaiSnapshot(normalizePegawai(row.pegawai as Record<string, unknown>))]
      : safeJsonArray<PegawaiSnapshot>(row.pegawai_list)

  const id = String(row.id ?? '')
  const cachedDates = id ? readPermintaanDatesCache()[id] : undefined
  const rawDates = safeJsonArray<string>(row.tanggal_list).filter(Boolean)
  const resolvedDates = rawDates.length > 0 ? rawDates : cachedDates

  return {
    id,
    dari: String(row.dari_jabatan ?? row.dari ?? BPS_INFO.defaultPengaju.dari),
    penandatangan_nama: String(
      row.nama_pengaju ?? row.penandatangan_nama ?? BPS_INFO.defaultPengaju.nama
    ),
    penandatangan_nip: String(
      row.nip_pengaju ?? row.penandatangan_nip ?? BPS_INFO.defaultPengaju.nip
    ),
    pegawai_list: joinedPegawai,
    tanggal_mulai: String(row.tanggal_mulai ?? ''),
    tanggal_selesai: String(row.tanggal_selesai ?? row.tanggal_mulai ?? ''),
    tanggal_list: resolvedDates && resolvedDates.length > 0 ? resolvedDates : undefined,
    kegiatan: String(row.kegiatan ?? ''),
    alasan: String(row.alasan ?? ''),
    tanggal_form: String(row.tanggal_form ?? row.tanggal_mulai ?? ''),
    kode_akun: String(row.kode_akun ?? BPS_INFO.defaultKodeAkun),
    status: normalizePermintaanStatus(row.status),
    catatan_admin: row.catatan_admin ? String(row.catatan_admin) : null,
    nomor_spkl: row.nomor_spkl ? String(row.nomor_spkl) : null,
    tanggal_spkl: row.tanggal_spkl ? String(row.tanggal_spkl) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  }
}

function normalizeLaporan(row: Record<string, unknown>): LaporanLembur {
  const joined =
    row.pegawai && typeof row.pegawai === 'object'
      ? normalizePegawai(row.pegawai as Record<string, unknown>)
      : null

  const jamDatang = normalizeTimeHHMM(row.jam_datang) ?? ''
  const jamPulang = normalizeTimeHHMM(row.jam_pulang)
  const jumlahJam = Number(row.total_jam_efektif ?? row.jumlah_jam ?? 0) || 0
  const potonganMenit =
    row.potongan_istirahat_menit !== undefined
      ? Number(row.potongan_istirahat_menit) || 0
      : Math.round((Number(row.potongan_istirahat_jam ?? 0) || 0) * 60)
  const uraian = String(row.uraian_kegiatan ?? '')
  const output = String(row.output_dicapai ?? '')
  const parsedSlots = parseKegiatanSlots(uraian, output)
  const fotos = safeJsonArray<string>(row.foto_dokumentasi ?? row.foto_urls).filter(Boolean)

  const inferredStatus: 'berlangsung' | 'selesai' =
    row.status === 'selesai' || row.status === 'berlangsung'
      ? row.status
      : jamPulang && (uraian.length > 0 || jumlahJam > 0)
        ? 'selesai'
        : 'berlangsung'

  return {
    id: String(row.id ?? ''),
    pegawai_id: String(row.pegawai_id ?? joined?.id ?? ''),
    nama_pegawai: String(row.nama_pegawai ?? joined?.nama ?? ''),
    nip_pegawai: String(row.nip_pegawai ?? joined?.nip ?? ''),
    golongan: String(row.golongan ?? joined?.golongan ?? ''),
    jabatan: String(row.jabatan ?? joined?.jabatan ?? ''),
    status_kepegawaian: normalizeStatusKepegawaian(
      row.status_kepegawaian ?? joined?.status_kepegawaian
    ),
    tanggal: String(row.tanggal_lembur ?? row.tanggal ?? ''),
    jam_datang: jamDatang,
    jam_pulang: jamPulang,
    potongan_istirahat_menit: potonganMenit,
    durasi_menit: Number(row.durasi_menit ?? Math.round(jumlahJam * 60)) || 0,
    jumlah_jam: jumlahJam,
    kode_akun: String(row.kode_akun ?? BPS_INFO.defaultKodeAkun),
    uraian_kegiatan: uraian,
    output_dicapai: output,
    rincian_kegiatan: parsedSlots.length > 0 ? parsedSlots : undefined,
    foto_urls: fotos,
    status: inferredStatus,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  }
}

function normalizeSptpl(row: Record<string, unknown>): SptplArsip {
  const entries = safeJsonArray<SptplPegawaiEntry>(row.daftar_pegawai)
  return {
    id: String(row.id ?? ''),
    nomor_surat: String(row.nomor_surat ?? ''),
    tanggal_surat: String(row.tanggal_surat ?? ''),
    tanggal_lembur: String(row.tanggal_lembur ?? ''),
    kategori: normalizeStatusKepegawaian(row.kategori),
    daftar_pegawai: entries,
    total_pegawai: Number(row.total_pegawai ?? entries.length) || 0,
    total_jam: Number(row.total_jam ?? 0) || 0,
    created_by: row.created_by ? String(row.created_by) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
  }
}

/**
 * Compress photo client-side before upload (max 960px, JPEG 0.68 -> ~50-80 KB/photo).
 * Keeps A4 side-by-side print sharp while stretching Supabase 1 GB free storage to ~14,000+ photos.
 */
async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'))
      img.onload = () => {
        const maxDim = 960
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'))
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.68)
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Gagal mengompresi gambar.'))
              return
            }
            resolve({ blob, dataUrl })
          },
          'image/jpeg',
          0.68
        )
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export const repository = {
  isLiveSupabase(): boolean {
    return isSupabaseConfigured && supabase !== null
  },

  /* =========================================================================
     AUTH ADMIN + GOOGLE AUTHENTICATOR MFA (Supabase Auth Native TOTP AAL2)
     ========================================================================= */
  async prepareAdminMfaChallenge(adminUser: AdminUser): Promise<AdminMfaChallengeState> {
    if (supabase) {
      const { data: factorsData, error: listErr } = await supabase.auth.mfa.listFactors()
      if (listErr) {
        throw new Error(
          `Gagal memeriksa status Google Authenticator Admin: ${listErr.message}`
        )
      }

      const verifiedTotp = factorsData.totp.find((f) => f.status === 'verified')
      if (verifiedTotp) {
        return {
          status: 'needs_verify',
          adminUser,
          factorId: verifiedTotp.id,
        }
      }

      // Clean up any abandoned unverified factors from previous interrupted setup
      const staleUnverified = (factorsData.all ?? []).filter(
        (f) => f.factor_type === 'totp' && f.status === 'unverified'
      )
      for (const stale of staleUnverified) {
        await supabase.auth.mfa.unenroll({ factorId: stale.id })
      }

      const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'SIJALUR Admin Authenticator',
        issuer: TOTP_ISSUER,
      })

      if (enrollErr || !enrolled?.totp) {
        throw new Error(
          enrollErr?.message ||
            'Gagal mengaktifkan QR Code Google Authenticator untuk akun Admin.'
        )
      }

      const otpauthUri =
        enrolled.totp.uri || buildOtpAuthUri(adminUser.email, enrolled.totp.secret)
      const qrCodeDataUrl = await generateQrDataUrl(otpauthUri).catch(
        () => enrolled.totp.qr_code
      )

      return {
        status: 'needs_enroll',
        adminUser,
        factorId: enrolled.id,
        secret: enrolled.totp.secret,
        qrCodeDataUrl,
        otpauthUri,
      }
    }

    // Local Demo Mode fallback
    const stored = readLocal<DemoMfaRecord | null>(STORAGE_KEYS.demoAdminMfa, null)
    if (stored?.enabled) {
      return {
        status: 'needs_verify',
        adminUser,
        factorId: 'demo-admin-totp',
      }
    }
    const secret = stored?.secret || generateRandomBase32Secret()
    writeLocal<DemoMfaRecord>(STORAGE_KEYS.demoAdminMfa, {
      secret,
      enabled: false,
    })
    const otpauthUri = buildOtpAuthUri(adminUser.email, secret)
    const qrCodeDataUrl = await generateQrDataUrl(otpauthUri)
    return {
      status: 'needs_enroll',
      adminUser,
      factorId: 'demo-admin-totp',
      secret,
      qrCodeDataUrl,
      otpauthUri,
    }
  },

  async getAdminSessionStatus(): Promise<AdminSessionStatus> {
    if (supabase) {
      const { data, error } = await supabase.auth.getSession()
      if (error || !data.session?.user) {
        return { verifiedAdmin: null, pendingMfa: null }
      }
      const isSuperAdmin = data.session.user.app_metadata?.role === 'super_admin'
      const adminUser: AdminUser = {
        id: data.session.user.id,
        email: data.session.user.email ?? 'admin@bpskuansing.go.id',
        isSuperAdmin,
      }
      // Super Admin uses break-glass password access so recovery is never locked out by lost phone
      if (isSuperAdmin) {
        return { verifiedAdmin: adminUser, pendingMfa: null }
      }
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aalData?.currentLevel === 'aal2') {
        return { verifiedAdmin: adminUser, pendingMfa: null }
      }
      // Regular Admin at AAL1 (password passed, Google Authenticator still required)
      try {
        const pendingMfa = await this.prepareAdminMfaChallenge(adminUser)
        return { verifiedAdmin: null, pendingMfa }
      } catch {
        return { verifiedAdmin: null, pendingMfa: null }
      }
    }

    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS.adminSession)
      if (!raw) return { verifiedAdmin: null, pendingMfa: null }
      const parsed = JSON.parse(raw) as AdminUser & { mfaVerified?: boolean }
      if (parsed.mfaVerified || parsed.isSuperAdmin) {
        return {
          verifiedAdmin: {
            id: parsed.id,
            email: parsed.email,
            isSuperAdmin: Boolean(parsed.isSuperAdmin),
          },
          pendingMfa: null,
        }
      }
      return { verifiedAdmin: null, pendingMfa: null }
    } catch {
      return { verifiedAdmin: null, pendingMfa: null }
    }
  },

  async getAdminSession(): Promise<AdminUser | null> {
    const status = await this.getAdminSessionStatus()
    return status.verifiedAdmin
  },

  async signInAdminStep1(email: string, password: string): Promise<AdminStep1Result> {
    const cleanEmail = email.trim()
    if (!cleanEmail || !password) {
      throw new Error('Email dan kata sandi wajib diisi.')
    }

    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })
      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          throw new Error(
            'Email atau kata sandi salah. Pastikan akun Admin / Super Admin sudah dibuat di Supabase Authentication → Users.'
          )
        }
        throw new Error(error.message || 'Gagal masuk. Periksa email dan kata sandi.')
      }
      if (!data.user) {
        throw new Error('Akun admin tidak ditemukan.')
      }
      const isSuperAdmin = data.user.app_metadata?.role === 'super_admin'
      const adminUser: AdminUser = {
        id: data.user.id,
        email: data.user.email ?? cleanEmail,
        isSuperAdmin,
      }
      if (isSuperAdmin) {
        return { status: 'authenticated_super_admin', adminUser }
      }
      return this.prepareAdminMfaChallenge(adminUser)
    }

    if (
      cleanEmail.toLowerCase() === 'superadmin@bpskuansing.go.id' &&
      password === 'superadmin123'
    ) {
      const demoSuper: AdminUser = {
        id: 'demo-super-admin',
        email: 'superadmin@bpskuansing.go.id',
        isSuperAdmin: true,
      }
      sessionStorage.setItem(
        STORAGE_KEYS.adminSession,
        JSON.stringify({ ...demoSuper, mfaVerified: true })
      )
      return { status: 'authenticated_super_admin', adminUser: demoSuper }
    }

    if (cleanEmail.toLowerCase() === 'admin@bpskuansing.go.id' && password === 'admin123') {
      const demoAdmin: AdminUser = { id: 'demo-admin', email: 'admin@bpskuansing.go.id' }
      return this.prepareAdminMfaChallenge(demoAdmin)
    }
    throw new Error(
      'Kredensial demo tidak sesuai. Gunakan admin@bpskuansing.go.id / admin123 atau superadmin@bpskuansing.go.id / superadmin123.'
    )
  },

  async verifyAdminTotp(factorId: string, code: string): Promise<AdminUser> {
    const cleanCode = code.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      throw new Error('Masukkan tepat 6 digit kode dari aplikasi Google Authenticator.')
    }

    if (supabase) {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: cleanCode,
      })
      if (error) {
        const lower = error.message.toLowerCase()
        if (lower.includes('invalid') || lower.includes('totp') || lower.includes('expired')) {
          throw new Error(
            'Kode 6 digit salah atau sudah kedaluwarsa. Pastikan waktu HP otomatis & periksa Google Authenticator.'
          )
        }
        throw new Error(error.message || 'Verifikasi Google Authenticator gagal.')
      }
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        throw new Error('Sesi Admin tidak ditemukan setelah verifikasi.')
      }
      return {
        id: userData.user.id,
        email: userData.user.email ?? 'admin@bpskuansing.go.id',
      }
    }

    // Local Demo Mode fallback
    const stored = readLocal<DemoMfaRecord | null>(STORAGE_KEYS.demoAdminMfa, null)
    if (!stored) throw new Error('Authenticator demo belum diinisialisasi.')
    const ok = await verifyTotpCodeLocal(stored.secret, cleanCode)
    if (!ok) {
      throw new Error('Kode 6 digit salah atau sudah kedaluwarsa. Periksa Google Authenticator Anda.')
    }
    const now = new Date().toISOString()
    writeLocal<DemoMfaRecord>(STORAGE_KEYS.demoAdminMfa, {
      ...stored,
      enabled: true,
      enrolled_at: stored.enrolled_at ?? now,
      last_verified_at: now,
    })
    const demoAdmin: AdminUser = { id: 'demo-admin', email: 'admin@bpskuansing.go.id' }
    sessionStorage.setItem(
      STORAGE_KEYS.adminSession,
      JSON.stringify({ ...demoAdmin, mfaVerified: true })
    )
    return demoAdmin
  },

  async resetOwnAdminTotp(): Promise<void> {
    if (supabase) {
      const { data: factorsData, error: listErr } = await supabase.auth.mfa.listFactors()
      if (listErr) {
        throw new Error(`Gagal memeriksa faktor Authenticator Admin: ${listErr.message}`)
      }
      const allTotp = (factorsData.all ?? []).filter((f) => f.factor_type === 'totp')
      for (const factor of allTotp) {
        const { error: unenrollErr } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
        if (unenrollErr) {
          throw new Error(`Gagal mereset Authenticator Admin: ${unenrollErr.message}`)
        }
      }
      await supabase.auth.signOut()
      return
    }
    localStorage.removeItem(STORAGE_KEYS.demoAdminMfa)
    sessionStorage.removeItem(STORAGE_KEYS.adminSession)
  },

  async signOutAdmin(): Promise<void> {
    if (supabase) {
      await supabase.auth.signOut()
    }
    sessionStorage.removeItem(STORAGE_KEYS.adminSession)
  },

  /* =========================================================================
     GOOGLE AUTHENTICATOR PEGAWAI (Server-Side PostgreSQL RPC `pegawai_mfa`)
     ========================================================================= */
  async beginPegawaiTotp(pegawai: Pegawai, nipInput: string): Promise<PegawaiMfaBeginResult> {
    if (supabase) {
      const { data, error } = await supabase.rpc('begin_pegawai_totp', {
        p_pegawai_id: pegawai.id,
        p_nip: nipInput,
      })

      if (error) {
        const msg = error.message || ''
        if (
          msg.includes('begin_pegawai_totp') ||
          error.code === 'PGRST202' ||
          msg.toLowerCase().includes('could not find the function')
        ) {
          throw new Error(
            'Modul Google Authenticator Pegawai belum diaktifkan di database Supabase. Jalankan file supabase/mfa-totp.sql sekali di Supabase SQL Editor.'
          )
        }
        throw new Error(msg || 'Gagal memulai verifikasi Google Authenticator.')
      }

      const payload = (data ?? {}) as {
        enrolled?: boolean
        secret?: string
        nama?: string
        nip?: string
      }

      const nama = payload.nama || pegawai.nama
      const nip = payload.nip || pegawai.nip

      if (payload.enrolled) {
        return { enrolled: true, nama, nip }
      }

      const secret = payload.secret || ''
      if (!secret) {
        throw new Error('Server gagal menghasilkan kunci QR Google Authenticator.')
      }
      const otpauthUri = buildOtpAuthUri(nama, secret)
      const qrCodeDataUrl = await generateQrDataUrl(otpauthUri)

      return {
        enrolled: false,
        secret,
        otpauthUri,
        qrCodeDataUrl,
        nama,
        nip,
      }
    }

    // Local Demo Mode fallback
    const map = readLocal<Record<string, DemoMfaRecord>>(STORAGE_KEYS.demoPegawaiMfa, {})
    const existing = map[pegawai.id]
    if (existing?.enabled) {
      return { enrolled: true, nama: pegawai.nama, nip: pegawai.nip }
    }
    const secret = existing?.secret || generateRandomBase32Secret()
    map[pegawai.id] = { secret, enabled: false }
    writeLocal(STORAGE_KEYS.demoPegawaiMfa, map)
    const otpauthUri = buildOtpAuthUri(pegawai.nama, secret)
    const qrCodeDataUrl = await generateQrDataUrl(otpauthUri)
    return {
      enrolled: false,
      secret,
      otpauthUri,
      qrCodeDataUrl,
      nama: pegawai.nama,
      nip: pegawai.nip,
    }
  },

  async verifyPegawaiTotp(
    pegawaiId: string,
    nipInput: string,
    code: string
  ): Promise<PegawaiMfaVerifyResult> {
    const cleanCode = code.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      return {
        valid: false,
        error: 'Masukkan tepat 6 digit angka dari aplikasi Google Authenticator.',
      }
    }

    if (supabase) {
      const { data, error } = await supabase.rpc('verify_pegawai_totp', {
        p_pegawai_id: pegawaiId,
        p_nip: nipInput,
        p_code: cleanCode,
      })

      if (error) {
        return {
          valid: false,
          error: error.message || 'Gagal memverifikasi kode Google Authenticator.',
        }
      }

      const payload = (data ?? {}) as {
        valid?: boolean
        newly_enrolled?: boolean
        error?: string
      }

      return {
        valid: Boolean(payload.valid),
        newlyEnrolled: Boolean(payload.newly_enrolled),
        error: payload.error,
      }
    }

    // Local Demo Mode fallback
    const map = readLocal<Record<string, DemoMfaRecord>>(STORAGE_KEYS.demoPegawaiMfa, {})
    const rec = map[pegawaiId]
    if (!rec) {
      return { valid: false, error: 'Google Authenticator belum diinisialisasi.' }
    }
    const ok = await verifyTotpCodeLocal(rec.secret, cleanCode)
    if (!ok) {
      return {
        valid: false,
        error:
          'Kode 6 digit salah atau sudah kedaluwarsa. Periksa aplikasi Google Authenticator Anda.',
      }
    }
    const wasEnabled = rec.enabled
    const now = new Date().toISOString()
    map[pegawaiId] = {
      ...rec,
      enabled: true,
      enrolled_at: rec.enrolled_at ?? now,
      last_verified_at: now,
    }
    writeLocal(STORAGE_KEYS.demoPegawaiMfa, map)
    return { valid: true, newlyEnrolled: !wasEnabled }
  },

  async listPegawaiMfaStatus(): Promise<Record<string, PegawaiMfaStatus>> {
    if (supabase) {
      const { data, error } = await supabase.rpc('list_pegawai_mfa_status')
      if (error) {
        // Gracefully return empty map if SQL migration not yet executed
        return {}
      }
      const rows = (Array.isArray(data) ? data : []) as PegawaiMfaStatus[]
      const byId: Record<string, PegawaiMfaStatus> = {}
      for (const row of rows) {
        if (row.pegawai_id) {
          byId[row.pegawai_id] = {
            pegawai_id: row.pegawai_id,
            enabled: Boolean(row.enabled),
            enrolled_at: row.enrolled_at ?? null,
            last_verified_at: row.last_verified_at ?? null,
          }
        }
      }
      return byId
    }

    const map = readLocal<Record<string, DemoMfaRecord>>(STORAGE_KEYS.demoPegawaiMfa, {})
    const byId: Record<string, PegawaiMfaStatus> = {}
    for (const [pegawai_id, rec] of Object.entries(map)) {
      byId[pegawai_id] = {
        pegawai_id,
        enabled: Boolean(rec.enabled),
        enrolled_at: rec.enrolled_at ?? null,
        last_verified_at: rec.last_verified_at ?? null,
      }
    }
    return byId
  },

  async resetPegawaiTotp(pegawaiId: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.rpc('reset_pegawai_totp', {
        p_pegawai_id: pegawaiId,
      })
      if (error) {
        const msg = error.message || ''
        if (msg.includes('reset_pegawai_totp') || error.code === 'PGRST202') {
          throw new Error(
            'Fungsi reset Google Authenticator belum tersedia. Jalankan file supabase/mfa-totp.sql di Supabase SQL Editor.'
          )
        }
        throw new Error(msg || 'Gagal mereset Google Authenticator pegawai.')
      }
      return
    }

    const map = readLocal<Record<string, DemoMfaRecord>>(STORAGE_KEYS.demoPegawaiMfa, {})
    delete map[pegawaiId]
    writeLocal(STORAGE_KEYS.demoPegawaiMfa, map)
  },

  /* =========================================================================
     SUPER ADMIN RECOVERY RPCs (RESET 2FA ADMIN & RESET MASSAL 2FA PEGAWAI)
     ========================================================================= */
  async listAdminAccountsMfa(): Promise<AdminAccountMfaInfo[]> {
    if (supabase) {
      const { data, error } = await supabase.rpc('superadmin_list_admins')
      if (error) {
        const msg = error.message || ''
        if (msg.includes('superadmin_list_admins') || error.code === 'PGRST202') {
          throw new Error(
            'Fungsi Super Admin belum diaktifkan di database Supabase. Jalankan file supabase/super-admin.sql di Supabase SQL Editor.'
          )
        }
        throw new Error(msg || 'Gagal memuat daftar akun Admin.')
      }
      const rows = (Array.isArray(data) ? data : []) as AdminAccountMfaInfo[]
      return rows.map((r) => ({
        user_id: String(r.user_id),
        email: String(r.email ?? ''),
        is_super_admin: Boolean(r.is_super_admin),
        totp_enabled: Boolean(r.totp_enabled),
        totp_count: Number(r.totp_count ?? 0),
        last_sign_in_at: r.last_sign_in_at ?? null,
      }))
    }

    const demoAdminMfa = readLocal<DemoMfaRecord | null>(STORAGE_KEYS.demoAdminMfa, null)
    return [
      {
        user_id: 'demo-super-admin',
        email: 'superadmin@bpskuansing.go.id',
        is_super_admin: true,
        totp_enabled: false,
        totp_count: 0,
        last_sign_in_at: new Date().toISOString(),
      },
      {
        user_id: 'demo-admin',
        email: 'admin@bpskuansing.go.id',
        is_super_admin: false,
        totp_enabled: Boolean(demoAdminMfa?.enabled),
        totp_count: demoAdminMfa ? 1 : 0,
        last_sign_in_at: demoAdminMfa?.last_verified_at ?? null,
      },
    ]
  },

  async resetAdminAccountMfa(userId: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.rpc('superadmin_reset_admin_mfa', {
        p_user_id: userId,
      })
      if (error) {
        const msg = error.message || ''
        if (msg.includes('superadmin_reset_admin_mfa') || error.code === 'PGRST202') {
          throw new Error(
            'Fungsi reset 2FA Admin belum tersedia. Jalankan file supabase/super-admin.sql di Supabase SQL Editor.'
          )
        }
        throw new Error(msg || 'Gagal mereset Google Authenticator Admin.')
      }
      return
    }
    localStorage.removeItem(STORAGE_KEYS.demoAdminMfa)
  },

  async resetAllPegawaiTotp(): Promise<number> {
    if (supabase) {
      const { data, error } = await supabase.rpc('superadmin_reset_all_pegawai_totp')
      if (error) {
        const msg = error.message || ''
        if (msg.includes('superadmin_reset_all_pegawai_totp') || error.code === 'PGRST202') {
          throw new Error(
            'Fungsi reset massal 2FA belum tersedia. Jalankan file supabase/super-admin.sql di Supabase SQL Editor.'
          )
        }
        throw new Error(msg || 'Gagal mereset massal Google Authenticator pegawai.')
      }
      return Number(data ?? 0)
    }

    const map = readLocal<Record<string, DemoMfaRecord>>(STORAGE_KEYS.demoPegawaiMfa, {})
    const count = Object.keys(map).length
    localStorage.removeItem(STORAGE_KEYS.demoPegawaiMfa)
    return count
  },

  /* =========================================================================
     TABEL 1: PEGAWAI (`pegawai`)
     Kolom aktual: id, nama, nip, golongan, jabatan, pangkat, status_kepegawaian, is_pimpinan, created_at
     ========================================================================= */
  async listPegawai(): Promise<Pegawai[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('pegawai')
        .select('*')
        .order('nama', { ascending: true })
      if (error) throw formatSupabaseError('Gagal memuat data pegawai', error.message)
      return (data ?? []).map((row) => normalizePegawai(row as Record<string, unknown>))
    }
    const list = readLocal<Pegawai[]>(STORAGE_KEYS.pegawai, INITIAL_DEMO_PEGAWAI)
    return list
      .filter((p) => p.is_active !== false)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  },

  async createPegawai(input: Omit<Pegawai, 'id' | 'is_active' | 'created_at'>): Promise<Pegawai> {
    if (supabase) {
      if (input.is_pimpinan) {
        await supabase.from('pegawai').update({ is_pimpinan: false }).eq('is_pimpinan', true)
      }
      const { data, error } = await supabase
        .from('pegawai')
        .insert({
          nama: input.nama,
          nip: input.nip,
          golongan: input.golongan,
          jabatan: input.jabatan,
          pangkat: input.pangkat?.trim() || (input.status_kepegawaian === 'PPPK' ? 'PPPK' : '-'),
          status_kepegawaian: input.status_kepegawaian,
          is_pimpinan: Boolean(input.is_pimpinan),
        })
        .select('*')
        .single()
      if (error) throw formatSupabaseError('Gagal menambah pegawai', error.message)
      return normalizePegawai(data as Record<string, unknown>)
    }
    const list = readLocal<Pegawai[]>(STORAGE_KEYS.pegawai, INITIAL_DEMO_PEGAWAI)
    const adjusted = input.is_pimpinan
      ? list.map((p) => ({ ...p, is_pimpinan: false }))
      : list
    const created: Pegawai = {
      ...input,
      id: createId('pgw'),
      is_pimpinan: Boolean(input.is_pimpinan),
      is_active: true,
      created_at: new Date().toISOString(),
    }
    writeLocal(STORAGE_KEYS.pegawai, [...adjusted, created])
    return created
  },

  async updatePegawai(
    id: string,
    patch: Partial<Pick<Pegawai, 'nama' | 'nip' | 'golongan' | 'jabatan' | 'pangkat' | 'status_kepegawaian' | 'is_pimpinan'>>
  ): Promise<Pegawai> {
    if (supabase) {
      // If promoting this employee to Kepala BPS, demote previous pimpinan first so only 1 Kepala is active
      if (patch.is_pimpinan === true) {
        const { error: resetErr } = await supabase
          .from('pegawai')
          .update({ is_pimpinan: false })
          .neq('id', id)
          .eq('is_pimpinan', true)
        if (resetErr) {
          throw formatSupabaseError('Gagal memindahkan status Kepala BPS', resetErr.message)
        }
      }

      const payload: Record<string, unknown> = {}
      if (patch.nama !== undefined) payload.nama = patch.nama.trim()
      if (patch.nip !== undefined) payload.nip = patch.nip.trim()
      if (patch.golongan !== undefined) payload.golongan = patch.golongan.trim()
      if (patch.jabatan !== undefined) payload.jabatan = patch.jabatan.trim()
      if (patch.pangkat !== undefined) payload.pangkat = patch.pangkat.trim()
      if (patch.status_kepegawaian !== undefined) {
        payload.status_kepegawaian = patch.status_kepegawaian
      }
      if (patch.is_pimpinan !== undefined) payload.is_pimpinan = patch.is_pimpinan

      const { data, error } = await supabase
        .from('pegawai')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw formatSupabaseError('Gagal memperbarui data pegawai', error.message)
      return normalizePegawai(data as Record<string, unknown>)
    }

    const list = readLocal<Pegawai[]>(STORAGE_KEYS.pegawai, INITIAL_DEMO_PEGAWAI)
    const idx = list.findIndex((p) => p.id === id)
    if (idx === -1) throw new Error('Data pegawai tidak ditemukan.')
    const next = list.map((p, i) => {
      if (i === idx) {
        return { ...p, ...patch }
      }
      if (patch.is_pimpinan === true) {
        return { ...p, is_pimpinan: false }
      }
      return p
    })
    writeLocal(STORAGE_KEYS.pegawai, next)
    return next[idx]
  },

  /* =========================================================================
     TABEL 2: PERMINTAAN LEMBUR (`permintaan_lembur`)
     Kolom aktual: id, dari_jabatan, nama_pengaju, nip_pengaju, pegawai_id,
                   tanggal_mulai, tanggal_selesai, kegiatan, alasan,
                   tanggal_form, status, nomor_spkl, tanggal_spkl, created_at
     ========================================================================= */
  async listPermintaanLembur(): Promise<PermintaanLembur[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('permintaan_lembur')
        .select('*, pegawai(*)')
        .order('created_at', { ascending: false })
      if (error) throw formatSupabaseError('Gagal memuat permintaan lembur', error.message)
      return (data ?? []).map((row) => normalizePermintaan(row as Record<string, unknown>))
    }
    const list = readLocal<PermintaanLembur[]>(STORAGE_KEYS.permintaan, INITIAL_DEMO_PERMINTAAN)
    return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))
  },

  async createPermintaanLembur(
    input: Omit<PermintaanLembur, 'id' | 'status' | 'created_at' | 'updated_at'>
  ): Promise<PermintaanLembur> {
    if (supabase) {
      const targets = input.pegawai_list.length > 0 ? input.pegawai_list : []
      if (targets.length === 0) {
        throw new Error('Pilih minimal satu pegawai untuk permintaan lembur.')
      }

      const rowsToInsert = targets.map((peg) => ({
        dari_jabatan: input.dari,
        nama_pengaju: input.penandatangan_nama,
        nip_pengaju: input.penandatangan_nip,
        pegawai_id: peg.id,
        tanggal_mulai: input.tanggal_mulai,
        tanggal_selesai: input.tanggal_selesai,
        kegiatan: input.kegiatan,
        alasan: input.alasan,
        tanggal_form: input.tanggal_form,
      }))

      const { data, error } = await supabase
        .from('permintaan_lembur')
        .insert(rowsToInsert)
        .select('*, pegawai(*)')

      if (error) throw formatSupabaseError('Gagal menyimpan permintaan lembur', error.message)

      const insertedIds = (data ?? []).map((r) => String((r as Record<string, unknown>).id ?? ''))
      savePermintaanDatesCache(insertedIds, input.tanggal_list)

      const first = normalizePermintaan((data?.[0] ?? {}) as Record<string, unknown>)
      // Preserve full selected list & multi-dates for immediate print preview right after submit
      return {
        ...first,
        pegawai_list: input.pegawai_list,
        tanggal_list: input.tanggal_list,
        kode_akun: input.kode_akun || BPS_INFO.defaultKodeAkun,
      }
    }

    const list = readLocal<PermintaanLembur[]>(STORAGE_KEYS.permintaan, INITIAL_DEMO_PERMINTAAN)
    const now = new Date().toISOString()
    const created: PermintaanLembur = {
      ...input,
      id: createId('req'),
      status: 'menunggu',
      created_at: now,
      updated_at: now,
    }
    writeLocal(STORAGE_KEYS.permintaan, [created, ...list])
    return created
  },

  async updatePermintaanLembur(
    id: string,
    patch: Partial<
      Pick<PermintaanLembur, 'status' | 'catatan_admin' | 'nomor_spkl' | 'tanggal_spkl' | 'kode_akun'>
    >
  ): Promise<PermintaanLembur> {
    if (supabase) {
      const basePatch: Record<string, unknown> = {}
      if (patch.nomor_spkl !== undefined) basePatch.nomor_spkl = patch.nomor_spkl
      if (patch.tanggal_spkl !== undefined) basePatch.tanggal_spkl = patch.tanggal_spkl

      const statusCandidates: string[] = []
      if (patch.status === 'disetujui') {
        statusCandidates.push('disetujui', 'Disetujui', 'approved')
      } else if (patch.status === 'ditolak') {
        statusCandidates.push('ditolak', 'Ditolak', 'rejected')
      } else if (patch.status === 'menunggu') {
        statusCandidates.push('pending', 'menunggu', 'Pending', 'Menunggu')
      }

      if (statusCandidates.length === 0) {
        const { data, error } = await supabase
          .from('permintaan_lembur')
          .update(basePatch)
          .eq('id', id)
          .select('*, pegawai(*)')
          .single()
        if (error) throw formatSupabaseError('Gagal memperbarui permintaan lembur', error.message)
        return normalizePermintaan(data as Record<string, unknown>)
      }

      let lastErr: string = 'Gagal memperbarui status.'
      for (const statusValue of statusCandidates) {
        const { data, error } = await supabase
          .from('permintaan_lembur')
          .update({ ...basePatch, status: statusValue })
          .eq('id', id)
          .select('*, pegawai(*)')
          .single()

        if (!error && data) {
          return normalizePermintaan(data as Record<string, unknown>)
        }
        lastErr = error?.message ?? lastErr
        // Only retry alternate casing if PostgreSQL rejected a CHECK constraint
        if (!lastErr.toLowerCase().includes('check constraint')) {
          throw formatSupabaseError('Gagal memperbarui permintaan lembur', lastErr)
        }
      }
      throw formatSupabaseError('Gagal memperbarui permintaan lembur', lastErr)
    }

    const list = readLocal<PermintaanLembur[]>(STORAGE_KEYS.permintaan, INITIAL_DEMO_PERMINTAAN)
    const idx = list.findIndex((item) => item.id === id)
    if (idx === -1) throw new Error('Data permintaan lembur tidak ditemukan.')
    const updated: PermintaanLembur = {
      ...list[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    }
    const next = [...list]
    next[idx] = updated
    writeLocal(STORAGE_KEYS.permintaan, next)
    return updated
  },

  async deletePermintaanLembur(id: string): Promise<void> {
    removePermintaanDateCache(id)
    if (supabase) {
      const { error } = await supabase.from('permintaan_lembur').delete().eq('id', id)
      if (error) throw formatSupabaseError('Gagal menghapus permintaan lembur', error.message)
      return
    }
    const list = readLocal<PermintaanLembur[]>(STORAGE_KEYS.permintaan, INITIAL_DEMO_PERMINTAAN)
    writeLocal(
      STORAGE_KEYS.permintaan,
      list.filter((item) => item.id !== id)
    )
  },

  /* =========================================================================
     TABEL 3: LAPORAN LEMBUR (`laporan_lembur`) & STORAGE (`dokumentasi-lembur`)
     Kolom aktual: id, pegawai_id, permintaan_id, tanggal_lembur, jam_datang,
                   jam_pulang, potongan_istirahat_jam, total_jam_efektif,
                   kode_akun, uraian_kegiatan, output_dicapai, foto_dokumentasi, created_at
     ========================================================================= */
  async listLaporanLembur(filters?: {
    tanggal?: string
    status_kepegawaian?: StatusKepegawaian
  }): Promise<LaporanLembur[]> {
    if (supabase) {
      let query = supabase
        .from('laporan_lembur')
        .select('*, pegawai(*)')
        .order('tanggal_lembur', { ascending: false })
        .order('created_at', { ascending: false })

      if (filters?.tanggal) {
        query = query.eq('tanggal_lembur', filters.tanggal)
      }

      const { data, error } = await query
      if (error) throw formatSupabaseError('Gagal memuat laporan lembur', error.message)
      let items = (data ?? []).map((row) => normalizeLaporan(row as Record<string, unknown>))
      if (filters?.status_kepegawaian) {
        items = items.filter((i) => i.status_kepegawaian === filters.status_kepegawaian)
      }
      return items
    }

    let list = readLocal<LaporanLembur[]>(STORAGE_KEYS.laporan, INITIAL_DEMO_LAPORAN)
    if (filters?.tanggal) {
      list = list.filter((l) => l.tanggal === filters.tanggal)
    }
    if (filters?.status_kepegawaian) {
      list = list.filter((l) => l.status_kepegawaian === filters.status_kepegawaian)
    }
    return [...list].sort((a, b) => {
      const dateCmp = b.tanggal.localeCompare(a.tanggal)
      return dateCmp !== 0 ? dateCmp : b.created_at.localeCompare(a.created_at)
    })
  },

  async createLaporanLembur(
    input: Omit<LaporanLembur, 'id' | 'created_at' | 'updated_at'>
  ): Promise<LaporanLembur> {
    if (supabase) {
      const buildRow = (asTimestamp: boolean) => ({
        pegawai_id: input.pegawai_id,
        tanggal_lembur: input.tanggal,
        jam_datang: asTimestamp
          ? `${input.tanggal}T${input.jam_datang}:00+07:00`
          : input.jam_datang,
        jam_pulang: input.jam_pulang
          ? asTimestamp
            ? `${input.tanggal}T${input.jam_pulang}:00+07:00`
            : input.jam_pulang
          : null,
        potongan_istirahat_jam: Math.round((input.potongan_istirahat_menit / 60) * 100) / 100,
        total_jam_efektif: input.jumlah_jam,
        kode_akun: input.kode_akun,
        uraian_kegiatan: input.uraian_kegiatan,
        output_dicapai: input.output_dicapai,
        foto_dokumentasi: input.foto_urls,
      })

      let { data, error } = await supabase
        .from('laporan_lembur')
        .insert(buildRow(false))
        .select('*, pegawai(*)')
        .single()

      if (error && error.message.toLowerCase().includes('timestamp')) {
        const retry = await supabase
          .from('laporan_lembur')
          .insert(buildRow(true))
          .select('*, pegawai(*)')
          .single()
        data = retry.data
        error = retry.error
      }

      if (error) throw formatSupabaseError('Gagal menyimpan absensi/laporan lembur', error.message)
      return normalizeLaporan(data as Record<string, unknown>)
    }

    const list = readLocal<LaporanLembur[]>(STORAGE_KEYS.laporan, INITIAL_DEMO_LAPORAN)
    const now = new Date().toISOString()
    const created: LaporanLembur = {
      ...input,
      id: createId('lap'),
      created_at: now,
      updated_at: now,
    }
    writeLocal(STORAGE_KEYS.laporan, [created, ...list])
    return created
  },

  async updateLaporanLembur(
    id: string,
    patch: Partial<Omit<LaporanLembur, 'id' | 'created_at'>>
  ): Promise<LaporanLembur> {
    if (supabase) {
      const tanggalRef = patch.tanggal ?? new Date().toISOString().slice(0, 10)
      const buildPatch = (asTimestamp: boolean) => {
        const mapped: Record<string, unknown> = {}
        if (patch.tanggal !== undefined) mapped.tanggal_lembur = patch.tanggal
        if (patch.jam_datang !== undefined) {
          mapped.jam_datang = asTimestamp
            ? `${tanggalRef}T${patch.jam_datang}:00+07:00`
            : patch.jam_datang
        }
        if (patch.jam_pulang !== undefined) {
          mapped.jam_pulang = patch.jam_pulang
            ? asTimestamp
              ? `${tanggalRef}T${patch.jam_pulang}:00+07:00`
              : patch.jam_pulang
            : null
        }
        if (patch.potongan_istirahat_menit !== undefined) {
          mapped.potongan_istirahat_jam =
            Math.round((patch.potongan_istirahat_menit / 60) * 100) / 100
        }
        if (patch.jumlah_jam !== undefined) mapped.total_jam_efektif = patch.jumlah_jam
        if (patch.kode_akun !== undefined) mapped.kode_akun = patch.kode_akun
        if (patch.uraian_kegiatan !== undefined) mapped.uraian_kegiatan = patch.uraian_kegiatan
        if (patch.output_dicapai !== undefined) mapped.output_dicapai = patch.output_dicapai
        if (patch.foto_urls !== undefined) mapped.foto_dokumentasi = patch.foto_urls
        return mapped
      }

      let { data, error } = await supabase
        .from('laporan_lembur')
        .update(buildPatch(false))
        .eq('id', id)
        .select('*, pegawai(*)')
        .single()

      if (error && error.message.toLowerCase().includes('timestamp')) {
        const retry = await supabase
          .from('laporan_lembur')
          .update(buildPatch(true))
          .eq('id', id)
          .select('*, pegawai(*)')
          .single()
        data = retry.data
        error = retry.error
      }

      if (error) throw formatSupabaseError('Gagal memperbarui laporan lembur', error.message)
      return normalizeLaporan(data as Record<string, unknown>)
    }

    const list = readLocal<LaporanLembur[]>(STORAGE_KEYS.laporan, INITIAL_DEMO_LAPORAN)
    const idx = list.findIndex((item) => item.id === id)
    if (idx === -1) throw new Error('Laporan lembur tidak ditemukan.')
    const updated: LaporanLembur = {
      ...list[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    }
    const next = [...list]
    next[idx] = updated
    writeLocal(STORAGE_KEYS.laporan, next)
    return updated
  },

  async uploadDokumentasiFoto(file: File, pegawaiNip: string): Promise<string> {
    if (!file.type.startsWith('image/')) {
      throw new Error('Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan.')
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Ukuran gambar melebihi batas 10 MB.')
    }

    const { blob, dataUrl } = await compressImageFile(file)

    if (supabase) {
      const cleanNip = pegawaiNip.replace(/\D/g, '') || 'pegawai'
      const filePath = `${cleanNip}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        })

      if (uploadError) {
        throw formatSupabaseError(
          `Gagal mengunggah foto ke bucket ${STORAGE_BUCKET}`,
          uploadError.message
        )
      }

      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath)
      return data.publicUrl
    }

    return dataUrl
  },

  /* =========================================================================
     TABEL 4: ARSIP SPTPL (`sptpl_arsip`)
     Kolom aktual: id, nomor_surat, tanggal_surat, tanggal_lembur, kategori, created_at
     ========================================================================= */
  async listSptplArsip(): Promise<SptplArsip[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('sptpl_arsip')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw formatSupabaseError('Gagal memuat arsip SPTPL', error.message)
      return (data ?? []).map((row) => normalizeSptpl(row as Record<string, unknown>))
    }
    const list = readLocal<SptplArsip[]>(STORAGE_KEYS.sptpl, INITIAL_DEMO_SPTPL)
    return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))
  },

  async createSptplArsip(input: Omit<SptplArsip, 'id' | 'created_at'>): Promise<SptplArsip> {
    if (supabase) {
      const kategoriCandidates =
        input.kategori === 'PPPK' ? ['PPPK', 'SPTPL PPPK'] : ['PNS', 'SPTPL PNS']

      let lastErr = 'Gagal menyimpan arsip SPTPL.'
      for (const kat of kategoriCandidates) {
        const { data, error } = await supabase
          .from('sptpl_arsip')
          .insert({
            nomor_surat: input.nomor_surat,
            tanggal_surat: input.tanggal_surat,
            tanggal_lembur: input.tanggal_lembur,
            kategori: kat,
          })
          .select('*')
          .single()

        if (!error && data) {
          const normalized = normalizeSptpl(data as Record<string, unknown>)
          return {
            ...normalized,
            daftar_pegawai: input.daftar_pegawai,
            total_pegawai: input.total_pegawai,
            total_jam: input.total_jam,
          }
        }
        lastErr = error?.message ?? lastErr
        if (!lastErr.toLowerCase().includes('check constraint')) {
          throw formatSupabaseError('Gagal menyimpan arsip SPTPL', lastErr)
        }
      }
      throw formatSupabaseError('Gagal menyimpan arsip SPTPL', lastErr)
    }

    const list = readLocal<SptplArsip[]>(STORAGE_KEYS.sptpl, INITIAL_DEMO_SPTPL)
    const created: SptplArsip = {
      ...input,
      id: createId('sptpl'),
      created_at: new Date().toISOString(),
    }
    writeLocal(STORAGE_KEYS.sptpl, [created, ...list])
    return created
  },

  async deleteSptplArsip(id: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from('sptpl_arsip').delete().eq('id', id)
      if (error) throw formatSupabaseError('Gagal menghapus arsip SPTPL', error.message)
      return
    }
    const list = readLocal<SptplArsip[]>(STORAGE_KEYS.sptpl, INITIAL_DEMO_SPTPL)
    writeLocal(
      STORAGE_KEYS.sptpl,
      list.filter((item) => item.id !== id)
    )
  },

  async deleteLaporanLembur(id: string, fotoUrls: string[] = []): Promise<number> {
    let deletedPhotos = 0
    if (supabase) {
      // 1. Clean up associated photos from Supabase Storage bucket first to save quota
      const storagePaths = fotoUrls
        .map(extractStoragePathFromPublicUrl)
        .filter((p): p is string => Boolean(p))

      if (storagePaths.length > 0) {
        const { data: removed } = await supabase.storage
          .from(STORAGE_BUCKET)
          .remove(storagePaths)
        deletedPhotos = removed?.length ?? storagePaths.length
      }

      // 2. Delete the laporan_lembur row
      const { error } = await supabase.from('laporan_lembur').delete().eq('id', id)
      if (error) throw formatSupabaseError('Gagal menghapus laporan lembur', error.message)
      return deletedPhotos
    }

    const list = readLocal<LaporanLembur[]>(STORAGE_KEYS.laporan, INITIAL_DEMO_LAPORAN)
    writeLocal(
      STORAGE_KEYS.laporan,
      list.filter((item) => item.id !== id)
    )
    return fotoUrls.length
  },

  async deletePegawai(id: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from('pegawai').delete().eq('id', id)
      if (error) throw formatSupabaseError('Gagal menghapus data pegawai', error.message)
      return
    }
    const list = readLocal<Pegawai[]>(STORAGE_KEYS.pegawai, INITIAL_DEMO_PEGAWAI)
    writeLocal(
      STORAGE_KEYS.pegawai,
      list.filter((item) => item.id !== id)
    )
  },
}
