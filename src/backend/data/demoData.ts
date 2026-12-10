import { BPS_INFO } from '@shared/constants'
import { getRecentWeekendIsoDate, getTodayIsoDate } from '@backend/services/overtime'
import type { LaporanLembur, Pegawai, PermintaanLembur, SptplArsip } from '@shared/types'

function createSamplePhotoSvg(title: string, subtitle: string, accentHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <rect width="800" height="520" fill="#F1F5F9"/>
    <rect x="28" y="28" width="744" height="464" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
    <rect x="28" y="28" width="744" height="72" rx="16" fill="${accentHex}"/>
    <rect x="28" y="76" width="744" height="24" fill="${accentHex}"/>
    <text x="56" y="72" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">DOKUMENTASI LEMBUR • BPS KUANTAN SINGINGI</text>
    <rect x="64" y="138" width="320" height="190" rx="10" fill="#E2E8F0"/>
    <rect x="86" y="246" width="42" height="62" rx="4" fill="#0057B8"/>
    <rect x="144" y="208" width="42" height="100" rx="4" fill="#1E7E45"/>
    <rect x="202" y="176" width="42" height="132" rx="4" fill="#F58220"/>
    <rect x="260" y="220" width="42" height="88" rx="4" fill="#0057B8" opacity="0.7"/>
    <rect x="318" y="160" width="42" height="148" rx="4" fill="#1E7E45" opacity="0.8"/>
    <rect x="416" y="148" width="320" height="22" rx="6" fill="#CBD5E1"/>
    <rect x="416" y="188" width="260" height="16" rx="5" fill="#E2E8F0"/>
    <rect x="416" y="218" width="290" height="16" rx="5" fill="#E2E8F0"/>
    <rect x="416" y="248" width="220" height="16" rx="5" fill="#E2E8F0"/>
    <rect x="416" y="286" width="160" height="36" rx="8" fill="${accentHex}" opacity="0.16"/>
    <text x="64" y="392" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#0F172A">${title}</text>
    <text x="64" y="426" font-family="Arial, sans-serif" font-size="17" fill="#475569">${subtitle}</text>
    <text x="64" y="462" font-family="monospace" font-size="14" fill="#64748B">Teluk Kuantan • Dokumentasi Contoh Mode Demo</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * Daftar Master Pegawai aktual BPS Kabupaten Kuantan Singingi (PNS & PPPK)
 */
export const INITIAL_DEMO_PEGAWAI: Pegawai[] = [
  {
    id: 'pgw-01',
    nama: 'Hartono, S.Si',
    nip: '19730518 199512 1 001',
    golongan: 'IV.b',
    pangkat: 'Pembina Tingkat I',
    jabatan: 'Kepala BPS Kabupaten Kuantan Singingi',
    status_kepegawaian: 'PNS',
    is_pimpinan: true,
    is_active: true,
  },
  {
    id: 'pgw-02',
    nama: 'Fitri Mulyani, SST, M.E',
    nip: '19910410 201410 2 001',
    golongan: 'III',
    jabatan: 'Kasubbag Umum',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-03',
    nama: 'Aprianto Manurung, A.Md.Stat.',
    nip: '20010303 202302 1 004',
    golongan: 'II',
    jabatan: 'Statistisi Terampil',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-04',
    nama: 'Asmi Husin, SE',
    nip: '19730709 199803 1 004',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Muda',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-05',
    nama: 'Adhitya Nugraha, SST',
    nip: '19930121 201412 1 001',
    golongan: 'III',
    jabatan: 'APK APBN Ahli Muda',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-06',
    nama: 'Robby Junius, SE',
    nip: '19870616 201003 1 002',
    golongan: 'III',
    jabatan: 'Statistisi Muda',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-07',
    nama: 'Ova Irwanti, S.Si',
    nip: '19881027 201403 2 003',
    golongan: 'III',
    jabatan: 'Statistisi Muda',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-08',
    nama: 'Fajari Ramadhan, S.Tr.Stat.',
    nip: '19981231 202104 1 001',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-09',
    nama: 'Nufaisa Munia, S.Tr.Stat.',
    nip: '19990810 202201 2 004',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-10',
    nama: 'Guswana Adventus, S.Tr.Stat.',
    nip: '20011202 202603 1 001',
    golongan: 'III',
    jabatan: 'Pranata Komputer Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-11',
    nama: 'Sabriella Hafifah, S.Tr.Stat.',
    nip: '20000806 202302 2 003',
    golongan: 'III',
    jabatan: 'Pranata Komputer Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-12',
    nama: 'Syamsi Hasan, SE',
    nip: '19800106 200701 1 001',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-13',
    nama: 'Dodi Firmansyah, S.Sos',
    nip: '19850818 200911 1 001',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-14',
    nama: 'Maisyarah Noverina NM',
    nip: '19821118 200604 2 003',
    golongan: 'II',
    jabatan: 'PK APBN Terampil',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-15',
    nama: 'Arni Juwita Novisda, SST',
    nip: '19881103 201211 2 001',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Muda',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-16',
    nama: 'Ahsin Istighfari, S.Si',
    nip: '19910213 201903 1 001',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Pertama',
    status_kepegawaian: 'PNS',
    is_active: true,
  },
  {
    id: 'pgw-17',
    nama: 'Khairul Rahman, A.Md',
    nip: '19880731 202421 1 002',
    golongan: 'VII',
    jabatan: 'Pranata Komputer Terampil',
    status_kepegawaian: 'PPPK',
    is_active: true,
  },
  {
    id: 'pgw-18',
    nama: 'Badri Rori Ronaldi, S.K.M.',
    nip: '19910310 202521 1 052',
    golongan: 'IX',
    jabatan: 'Penata Layanan Operasional',
    status_kepegawaian: 'PPPK',
    is_active: true,
  },
  {
    id: 'pgw-19',
    nama: 'Ispatoni',
    nip: '19750706 202521 1 043',
    golongan: 'III',
    jabatan: 'Pengelola Umum Operasional',
    status_kepegawaian: 'PPPK',
    is_active: true,
  },
]

const weekendDate = getRecentWeekendIsoDate()
const todayDate = getTodayIsoDate()

const SAMPLE_FOTO_1 = createSamplePhotoSvg(
  'Monitoring Progres & Validasi SE2026',
  'Foto 1 — Pengecekan progres usaha UM/UMK dan BKU Tematik SE2026',
  '#0057B8'
)
const SAMPLE_FOTO_2 = createSamplePhotoSvg(
  'Pengolahan & Penyusunan Publikasi',
  'Foto 2 — Validasi pengolahan Susenas & penyusunan dokumen arsip',
  '#1B7A43'
)

export const INITIAL_DEMO_PERMINTAAN: PermintaanLembur[] = [
  {
    id: 'req-demo-1',
    dari: 'Kasubbag Umum',
    penandatangan_nama: BPS_INFO.defaultPengaju.nama,
    penandatangan_nip: BPS_INFO.defaultPengaju.nip,
    pegawai_list: [INITIAL_DEMO_PEGAWAI[18]], // Ispatoni
    tanggal_mulai: weekendDate,
    tanggal_selesai: weekendDate,
    kegiatan: 'Melakukan pemeliharaan gedung dan halaman kantor Tahun 2026',
    alasan:
      'Melakukan pemeliharaan, penataan, dan pembersihan menyeluruh pada gedung dan halaman Kantor Ekonomi dalam rangka persiapan kelancaran agenda/kegiatan kedinasan Tahun 2026',
    tanggal_form: todayDate,
    kode_akun: BPS_INFO.defaultKodeAkun,
    status: 'disetujui',
    nomor_spkl: 'B.009/BPS/14010/SPKL/2026',
    tanggal_spkl: todayDate,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'req-demo-2',
    dari: 'Ketua Tim IPDS',
    penandatangan_nama: 'Fitri Mulyani, SST, M.E',
    penandatangan_nip: '19910410 201410 2 001',
    pegawai_list: [
      INITIAL_DEMO_PEGAWAI[2],
      INITIAL_DEMO_PEGAWAI[3],
      INITIAL_DEMO_PEGAWAI[4],
    ],
    tanggal_mulai: todayDate,
    tanggal_selesai: todayDate,
    kegiatan: 'Monitoring progres usaha UM dan UMK SE2026 serta validasi pemutakhiran Susenas',
    alasan: 'Batas waktu pelaporan progres SE2026 dan pemutakhiran Susenas ke BPS Provinsi Riau.',
    tanggal_form: todayDate,
    kode_akun: BPS_INFO.defaultKodeAkun,
    status: 'menunggu',
    nomor_spkl: null,
    tanggal_spkl: null,
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
]

export const INITIAL_DEMO_LAPORAN: LaporanLembur[] = [
  {
    id: 'lap-demo-1',
    pegawai_id: 'pgw-03',
    nama_pegawai: 'Aprianto Manurung, A.Md.Stat.',
    nip_pegawai: '20010303 202302 1 004',
    golongan: 'II',
    jabatan: 'Statistisi Terampil',
    status_kepegawaian: 'PNS',
    tanggal: weekendDate,
    jam_datang: '08:00',
    jam_pulang: '17:00',
    potongan_istirahat_menit: 60,
    durasi_menit: 480,
    jumlah_jam: 8,
    kode_akun: BPS_INFO.defaultKodeAkun,
    uraian_kegiatan:
      'Melakukan monitoring progres usaha UM dan UMK dan progres identifikasi UMK BKU Tematik SE2026',
    output_dicapai:
      'Tersedianya laporan monitoring progres usaha UM/UMK dan hasil identifikasi UMK BKU Tematik SE2026',
    foto_urls: [SAMPLE_FOTO_1, SAMPLE_FOTO_2],
    status: 'selesai',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'lap-demo-2',
    pegawai_id: 'pgw-04',
    nama_pegawai: 'Asmi Husin, SE',
    nip_pegawai: '19730709 199803 1 004',
    golongan: 'III',
    jabatan: 'Statistisi Ahli Muda',
    status_kepegawaian: 'PNS',
    tanggal: weekendDate,
    jam_datang: '08:00',
    jam_pulang: '17:00',
    potongan_istirahat_menit: 60,
    durasi_menit: 480,
    jumlah_jam: 8,
    kode_akun: BPS_INFO.defaultKodeAkun,
    uraian_kegiatan:
      'Melakukan monitoring progres usaha UB, UM dan UMK dan progres task force SE2026',
    output_dicapai:
      'Tersedianya rekapitulasi monitoring progres usaha UB/UM/UMK dan tindak lanjut task force SE2026',
    foto_urls: [SAMPLE_FOTO_1, SAMPLE_FOTO_2],
    status: 'selesai',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'lap-demo-3',
    pegawai_id: 'pgw-05',
    nama_pegawai: 'Adhitya Nugraha, SST',
    nip_pegawai: '19930121 201412 1 001',
    golongan: 'III',
    jabatan: 'APK APBN Ahli Muda',
    status_kepegawaian: 'PNS',
    tanggal: weekendDate,
    jam_datang: '13:00',
    jam_pulang: '18:00',
    potongan_istirahat_menit: 0,
    durasi_menit: 300,
    jumlah_jam: 5,
    kode_akun: BPS_INFO.defaultKodeAkun,
    uraian_kegiatan: 'Melakukan validasi dan cleaning hasil pemutakhiran Susenas 2026',
    output_dicapai: 'Data hasil pemutakhiran Susenas 2026 tervalidasi dan bersih dari anomali',
    foto_urls: [SAMPLE_FOTO_1, SAMPLE_FOTO_2],
    status: 'selesai',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'lap-demo-4',
    pegawai_id: 'pgw-17',
    nama_pegawai: 'Khairul Rahman, A.Md',
    nip_pegawai: '19880731 202421 1 002',
    golongan: 'VII',
    jabatan: 'Pranata Komputer Terampil',
    status_kepegawaian: 'PPPK',
    tanggal: weekendDate,
    jam_datang: '08:30',
    jam_pulang: '16:30',
    potongan_istirahat_menit: 60,
    durasi_menit: 420,
    jumlah_jam: 7,
    kode_akun: BPS_INFO.defaultKodeAkun,
    uraian_kegiatan: 'Pengawasan pengolahan pemutakhiran Susenas 2026 dan penyusunan publikasi KCDA',
    output_dicapai: 'Terselesaikannya pengawasan pengolahan Susenas dan draft tabel publikasi KCDA',
    foto_urls: [SAMPLE_FOTO_1, SAMPLE_FOTO_2],
    status: 'selesai',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'lap-demo-5',
    pegawai_id: 'pgw-18',
    nama_pegawai: 'Badri Rori Ronaldi, S.K.M.',
    nip_pegawai: '19910310 202521 1 052',
    golongan: 'IX',
    jabatan: 'Penata Layanan Operasional',
    status_kepegawaian: 'PPPK',
    tanggal: weekendDate,
    jam_datang: '08:00',
    jam_pulang: '17:00',
    potongan_istirahat_menit: 60,
    durasi_menit: 480,
    jumlah_jam: 8,
    kode_akun: BPS_INFO.defaultKodeAkun,
    uraian_kegiatan:
      'Melakukan monitoring progres usaha UM dan UMK dan progres identifikasi UMK BKU Tematik SE2026',
    output_dicapai: 'Tersedianya laporan monitoring progres usaha UM/UMK dan identifikasi UMK BKU Tematik SE2026',
    foto_urls: [SAMPLE_FOTO_1, SAMPLE_FOTO_2],
    status: 'selesai',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
]

export const INITIAL_DEMO_SPTPL: SptplArsip[] = []
