import type { KepalaBpsInfo, Pegawai } from '@shared/types'

export const BPS_INFO = {
  appName: 'SIJALUR',
  appFullName: 'Sistem Informasi Jadwal & Administrasi Lembur',
  instansi: 'BADAN PUSAT STATISTIK',
  satker: 'KABUPATEN KUANTAN SINGINGI',
  satkerFull: 'BPS Kabupaten Kuantan Singingi',
  satkerShort: 'BPS Kab. Kuantan Singingi',
  kota: 'Teluk Kuantan',
  logoPath: '/logo-bps.png',
  webLogoPath: '/logo-bps-web.png',
  footerLine1: 'Jalan Roesdi S Abrus Nomor 12 Teluk Kuantan 29517',
  footerLine2: 'Telp. (0760) 21190 Fax. (0760) 21190',
  footerHomepageLabel: 'Homepage:',
  footerHomepageUrl: 'http://www.bpskuansing.go.id',
  footerEmail: 'E-mail: bps1401@bps.go.id',
  footerLine3: 'Homepage:http://www.bpskuansing.go.id  E-mail: bps1401@bps.go.id',
  footerAlamat:
    'Jalan Roesdi S Abrus Nomor 12 Teluk Kuantan 29517 | Telp. (0760) 21190 Fax. (0760) 21190 | Homepage: http://www.bpskuansing.go.id E-mail: bps1401@bps.go.id',
  kepalaBps: {
    jabatan: 'Kepala BPS Kabupaten Kuantan Singingi',
    nama: 'Hartono, S.Si',
    namaSptpl: 'Hartono',
    nip: '19730518 199512 1 001',
    jabatanKpa: 'Kuasa Pengguna Anggaran',
  },
  defaultPengaju: {
    dari: 'Kasubbag Umum',
    nama: 'Fitri Mulyani, SST, M.E',
    nip: '19910410 201410 2 001',
  },
  defaultKodeAkun: 'WA.2886.EBA.994.001.A.512211',
  sptplNomorPlaceholderPns: 'B.057/ BPS/14010/SPTPL/2026',
  sptplNomorPlaceholderPppk: 'B.057.A/ BPS/14010/SPTPL/2026',
  sptplNomorPlaceholder: 'B.057/ BPS/14010/SPTPL/2026',
  spklNomorPlaceholder: 'B.009/BPS/14010/SPKL/2026',
} as const

export const MAX_OVERTIME_HOURS = 8
export const MAX_OVERTIME_MINUTES = MAX_OVERTIME_HOURS * 60
export const BREAK_START_MINUTES = 12 * 60 // 12:00
export const BREAK_END_MINUTES = 13 * 60   // 13:00
export const MIN_DOCUMENTATION_PHOTOS = 2
export const STORAGE_BUCKET = 'dokumentasi-lembur'

/**
 * Derive clean SPTPL KPA signature name (e.g., "Hartono, S.Si" -> "Hartono").
 */
export function extractNamaSptpl(fullName: string): string {
  const clean = fullName.trim()
  if (!clean) return BPS_INFO.kepalaBps.namaSptpl
  const beforeComma = clean.split(',')[0]?.trim()
  return beforeComma || clean
}

/**
 * Dynamically resolve the active Kepala BPS Kabupaten Kuantan Singingi from Master Pegawai (`is_pimpinan = true`).
 * Whenever Admin edits Kepala BPS or assigns a new Kepala BPS, every PDF & Excel updates automatically.
 */
export function resolveKepalaBps(pegawaiList: Pegawai[]): KepalaBpsInfo {
  const pimpinan =
    pegawaiList.find((p) => p.is_pimpinan === true) ??
    pegawaiList.find((p) => p.jabatan.toLowerCase().includes('kepala bps'))

  if (!pimpinan) {
    return {
      nama: BPS_INFO.kepalaBps.nama,
      namaSptpl: BPS_INFO.kepalaBps.namaSptpl,
      nip: BPS_INFO.kepalaBps.nip,
      golongan: 'IV.b',
      pangkat: 'Pembina Tingkat I',
      jabatan: BPS_INFO.kepalaBps.jabatan,
      jabatanKpa: BPS_INFO.kepalaBps.jabatanKpa,
    }
  }

  return {
    id: pimpinan.id,
    nama: pimpinan.nama,
    namaSptpl: extractNamaSptpl(pimpinan.nama),
    nip: pimpinan.nip,
    golongan: pimpinan.golongan,
    pangkat: pimpinan.pangkat,
    jabatan: BPS_INFO.kepalaBps.jabatan,
    jabatanKpa: BPS_INFO.kepalaBps.jabatanKpa,
  }
}
