export type StatusKepegawaian = 'PNS' | 'PPPK'

export type PermintaanStatus = 'menunggu' | 'disetujui' | 'ditolak'

export type LaporanStatus = 'berlangsung' | 'selesai'

export type NavTabId = 'absensi' | 'arsip' | 'permintaan' | 'rekap' | 'admin' | 'sptpl'

export interface Pegawai {
  id: string
  nama: string
  nip: string
  golongan: string
  jabatan: string
  pangkat?: string
  status_kepegawaian: StatusKepegawaian
  is_pimpinan?: boolean
  is_active: boolean
  created_at?: string
}

export interface KepalaBpsInfo {
  id?: string
  nama: string
  namaSptpl: string
  nip: string
  golongan: string
  pangkat?: string
  jabatan: string
  jabatanKpa: string
}

export interface PegawaiSnapshot {
  id: string
  nama: string
  nip: string
  golongan: string
  jabatan: string
  status_kepegawaian: StatusKepegawaian
}

export interface PermintaanLembur {
  id: string
  dari: string
  penandatangan_nama: string
  penandatangan_nip: string
  pegawai_list: PegawaiSnapshot[]
  tanggal_mulai: string
  tanggal_selesai: string
  tanggal_list?: string[]
  kegiatan: string
  alasan: string
  tanggal_form: string
  kode_akun: string
  status: PermintaanStatus
  catatan_admin?: string | null
  nomor_spkl?: string | null
  tanggal_spkl?: string | null
  created_at: string
  updated_at?: string
}

export interface LaporanKegiatanSlot {
  id: string
  jam_mulai: string
  jam_selesai: string
  uraian: string
  output: string
}

export interface LaporanLembur {
  id: string
  pegawai_id: string
  nama_pegawai: string
  nip_pegawai: string
  golongan: string
  jabatan: string
  status_kepegawaian: StatusKepegawaian
  tanggal: string
  jam_datang: string
  jam_pulang: string | null
  potongan_istirahat_menit: number
  durasi_menit: number
  jumlah_jam: number
  kode_akun: string
  uraian_kegiatan: string
  output_dicapai: string
  rincian_kegiatan?: LaporanKegiatanSlot[]
  foto_urls: string[]
  status: LaporanStatus
  created_at: string
  updated_at?: string
}

export interface SptplPegawaiEntry {
  pegawai_id: string
  laporan_id: string
  nama: string
  nip: string
  golongan: string
  jabatan: string
  jumlah_jam: number
  uraian_pekerjaan: string
  jam_datang: string
  jam_pulang: string | null
}

export interface SptplArsip {
  id: string
  nomor_surat: string
  tanggal_surat: string
  tanggal_lembur: string
  kategori: StatusKepegawaian
  daftar_pegawai: SptplPegawaiEntry[]
  total_pegawai: number
  total_jam: number
  created_by?: string | null
  created_at: string
}

export interface OvertimeCalculation {
  isValid: boolean
  errorMessage?: string
  rawMinutes: number
  breakDeductionMinutes: number
  uncappedMinutes: number
  finalMinutes: number
  finalHours: number
  isCappedAtMax: boolean
  isMorningToAfternoon: boolean
  isAfternoonToNight: boolean
  formattedDuration: string
  explanation: string
}

export interface AdminUser {
  id: string
  email: string
  isSuperAdmin?: boolean
}

export interface AdminAccountMfaInfo {
  user_id: string
  email: string
  is_super_admin: boolean
  totp_enabled: boolean
  totp_count: number
  last_sign_in_at: string | null
}

export interface PegawaiMfaBeginResult {
  enrolled: boolean
  secret?: string
  qrCodeDataUrl?: string
  otpauthUri?: string
  nama: string
  nip: string
}

export interface PegawaiMfaVerifyResult {
  valid: boolean
  newlyEnrolled?: boolean
  error?: string
}

export interface PegawaiMfaStatus {
  pegawai_id: string
  enabled: boolean
  enrolled_at?: string | null
  last_verified_at?: string | null
}

export type AdminMfaChallengeState =
  | {
      status: 'needs_enroll'
      adminUser: AdminUser
      factorId: string
      secret: string
      qrCodeDataUrl: string
      otpauthUri: string
    }
  | {
      status: 'needs_verify'
      adminUser: AdminUser
      factorId: string
    }

export type AdminStep1Result =
  | {
      status: 'authenticated_super_admin'
      adminUser: AdminUser
    }
  | AdminMfaChallengeState

export interface AdminSessionStatus {
  verifiedAdmin: AdminUser | null
  pendingMfa: AdminMfaChallengeState | null
}

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'info'
  title: string
  description?: string
  exiting?: boolean
}
