# SIJALUR — Sistem Informasi Jadwal & Administrasi Lembur

Aplikasi web full-stack resmi **BPS Kabupaten Kuantan Singingi** untuk mengelola absensi lembur, pelaporan kegiatan per jam, pengajuan permintaan lembur, penerbitan SPKL, dan generator SPTPL otomatis (terpisah PNS & PPPK) dengan keluaran dokumen **PDF A4 Portrait**, **Microsoft Word (`.docx`)**, dan **Microsoft Excel (`.xlsx`)** sesuai format dinas BPS.

---

## Teknologi Utama
- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling & UI/UX:** Tailwind CSS v4 — desain *Soft Blue Apple HIG Liquid Glass*, animasi halus, tema otomatis **Siang (06:00–17:59)** & **Malam/Dark Mode (18:00–05:59)**, responsif Desktop & HP
- **Database, Auth & Storage:** Supabase (PostgreSQL + RLS + Supabase Auth MFA + Storage bucket `dokumentasi-lembur`)
- **Keamanan 2FA:** Google Authenticator standar **TOTP RFC 6238** (server-side PostgreSQL RPC untuk Pegawai PNS/PPPK & Supabase Auth AAL2 untuk Admin) + generator QR lokal (`qrcode`)
- **Ekspor Dokumen:** `docx` (Word `.docx`), `exceljs` (Excel `.xlsx` + sisipan foto), dan `@media print` A4 Portrait

---

## Fitur Utama

### 1. Absensi & Laporan Hasil Lembur (Pegawai PNS & PPPK)
- **Login Pegawai + Wajib 2FA Google Authenticator** (verifikasi NIP / NI PPPK 18 digit + kode 6 digit TOTP).
- **Pemilih Jam 24-Jam WIB (`TimePicker24`):** format `00:00–23:59` bebas AM/PM di semua browser Windows/Mac/HP, dilengkapi keterangan waktu Indonesia (`pagi`, `siang`, `sore`, `petang`, `malam`), shortcut menit (`:00`, `:15`, `:30`, `:45`), dan input ketik langsung.
- **Perhitungan Jam Otomatis:**
  - Batas maksimal diakui **8 jam/hari**.
  - Lembur pagi–sore (datang `< 12:00` dan pulang `> 12:00`): otomatis potong istirahat `12:00–13:00` (maks. 1 jam).
  - Lembur sore–malam (datang `>= 13:00`): tanpa potongan istirahat.
- **Rincian Kegiatan Per Jam:** pegawai dapat mengisi aktivitas per slot jam (atau klik **Bagi Otomatis Per Jam**) lengkap dengan baris pemisah otomatis `12.00 – 13.00 • ISHOMA` yang langsung tersusun rapi di **Excel (`.xlsx`)** & **PDF A4**.
- **Dokumentasi Foto:** unggah minimal 2 foto (otomatis dikompresi di browser ~50–80 KB agar hemat kuota Storage) ke bucket `dokumentasi-lembur`.

### 2. Arsip Laporan Lembur
- Dapat diakses seluruh pegawai untuk mengunduh **Excel (`.xlsx`)** format resmi BPS (lengkap ruang/sisipan foto) atau **Cetak PDF A4**.
- Khusus Admin: tersedia tombol hapus laporan yang otomatis ikut membersihkan file fotonya di Supabase Storage.

### 3. Form Permintaan Lembur
- Mendukung pilihan **multi-pegawai** dan **multi-tanggal** (`MultiDatePicker`), penandatangan pengaju yang dapat disesuaikan, serta cetak **PDF A4** & unduh **Word (`.docx`)**.

### 4. Panel Admin, SPKL, Master Pegawai & Super Admin
- **Persetujuan & Cetak SPKL:** Admin menyetujui/menolak pengajuan, mengisi Nomor & Tanggal SPKL (bulan & tahun otomatis mengikuti periode berjalan), serta cetak **PDF A4** & **Word (`.docx`)**.
- **Edit Langsung Isi Surat (Khusus Admin):** tombol *Edit Isi Surat* langsung di jendela pratinjau cetak (`PrintModal`) sebelum mencetak PDF.
- **Kelola Master Pegawai & Kepala BPS:** perubahan nama/NIP/golongan/jabatan Kepala BPS otomatis menyinkronkan seluruh kop & tanda tangan surat.
- **Panel Super Admin (Pemulihan 2FA):** mereset Google Authenticator Admin maupun Pegawai (satuan atau massal) jika perangkat hilang/aplikasi terhapus.

### 5. Generator SPTPL Otomatis (Pisah PNS & PPPK)
- Menarik otomatis seluruh pegawai dari `laporan_lembur` pada tanggal lembur terpilih sesuai status kepegawaian (`PNS` atau `PPPK`), meringkas uraian kegiatan per jam secara rapi, menyimpan ke `sptpl_arsip`, lalu cetak **PDF A4** atau unduh **Word (`.docx`)** berkop resmi BPS.

---

## Arsitektur Koneksi Database & API

Aplikasi tidak perlu menulis banyak API route manual karena memakai **Supabase SDK (`@supabase/supabase-js`)** yang terhubung langsung ke REST API PostgREST & RPC PostgreSQL dengan proteksi **Row Level Security (RLS)**.

### Letak Konfigurasi API & Kredensial
| Lokasi | Fungsi |
| :--- | :--- |
| `.env` *(lokal, lihat `.env.example`)* | Menyimpan `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` (tidak di-commit ke Git) |
| **Vercel → Settings → Environment Variables** | Menyimpan variabel yang sama untuk versi produksi online (`next.config.ts` juga mendukung fallback `VITE_SUPABASE_*`) |
| `src/backend/config/supabase.ts` | Membaca env var dan menginisialisasi `createClient(supabaseUrl, supabaseAnonKey)` |
| `src/backend/services/repository.ts` | Pusat tunggal seluruh operasi baca/simpan/ubah/hapus database (`pegawai`, `permintaan_lembur`, `laporan_lembur`, `sptpl_arsip`), Storage upload/delete, Auth MFA, dan RPC 2FA |
| `src/app/api/health/route.ts` | Endpoint Next.js `GET /api/health` untuk mengecek status server & konfigurasi Supabase |

### Cara Memantau Transaksi Database Secara Langsung
1. **Chrome DevTools (`F12` → Tab `Network` → Filter `Fetch/XHR`):**
   - `GET` = membaca data (mis. `pegawai?select=*`, `laporan_lembur?select=*,pegawai(*)`)
   - `POST` = menyimpan data baru (`insert`)
   - `PATCH` = memperbarui data (`update`)
   - `DELETE` = menghapus data (`delete`)
   - `preflight` (`OPTIONS`, status `200`) = pemeriksaan CORS otomatis browser ke server Supabase (normal).
2. **Supabase Dashboard:** cek **Table Editor** (baris data), **Storage → `dokumentasi-lembur`** (foto terkompresi), dan **Logs** (API Gateway & Postgres).

---

## Struktur Folder

```text
sistem-lembur-bps/
├── public/                              # Aset statis publik
│   ├── logo-bps.png                     # Emblem BPS khusus kop surat cetak & Word
│   └── logo-bps-web.png                 # Logo lengkap BPS Kuansing untuk UI web & splash
├── supabase/                            # Skrip Database SQL PostgreSQL, RLS & 2FA
│   ├── schema.sql                       # 4 tabel utama, index, trigger, GRANT & RLS, bucket storage
│   ├── seed-pegawai.sql                 # Data master 37 pegawai BPS Kab. Kuantan Singingi
│   ├── mfa-totp.sql                     # Tabel terkunci pegawai_mfa & RPC TOTP RFC 6238
│   └── super-admin.sql                  # Peran Super Admin & RPC pemulihan/reset 2FA
├── .env.example                         # Contoh variabel lingkungan Supabase
├── next.config.ts                       # Konfigurasi Next.js 15 & kompatibilitas env var
├── vercel.json                          # Konfigurasi build & outputDirectory (.next) Vercel
└── src/
    ├── app/                             # Next.js 15 App Router (Halaman + Server API)
    │   ├── layout.tsx                   # Root layout, metadata, viewport & inisialisasi tema
    │   ├── page.tsx                     # Entry halaman utama SIJALUR
    │   ├── globals.css                  # Tema Soft Blue Liquid Glass, Dark Mode, animasi & @media print A4
    │   └── api/
    │       └── health/route.ts          # Server API: GET /api/health
    │
    ├── backend/                         # BACKEND — Koneksi DB, 2FA, Kalkulasi & Ekspor Dokumen
    │   ├── config/
    │   │   └── supabase.ts              # Inisialisasi Supabase Client
    │   ├── services/
    │   │   ├── repository.ts            # CRUD 4 tabel, Storage upload/delete, Auth MFA & RPC 2FA
    │   │   ├── totp.ts                  # Kriptografi TOTP RFC 6238 & generator QR lokal
    │   │   └── overtime.ts              # Hitung jam lembur, slot per jam, ISHOMA & format tanggal ID
    │   ├── exporters/
    │   │   ├── wordExport.ts            # Generator resmi Word (.docx): Permintaan, SPKL, SPTPL
    │   │   └── excelExport.ts           # Generator resmi Excel (.xlsx): Laporan Hasil Lembur + foto
    │   └── data/
    │       └── demoData.ts              # Data fallback lokal bila .env belum dikonfigurasi
    │
    ├── frontend/                        # FRONTEND — Seluruh Tampilan UI, Modul, Komponen & Hooks
    │   ├── SijalurApp.tsx               # Root Client Shell, state global & manajemen sesi
    │   ├── hooks/
    │   │   └── useAutoTheme.ts          # Tema otomatis Siang (Cerah) & Malam (Gelap)
    │   ├── modules/                     # 5 Modul Halaman Utama
    │   │   ├── AttendanceModule.tsx     # Absensi Datang/Pulang, Rincian Per Jam & Upload Foto
    │   │   ├── ArchiveModule.tsx        # Arsip Laporan Lembur (Excel & PDF) + Hapus Admin
    │   │   ├── RequestModule.tsx        # Form Permintaan Lembur Multi-Tanggal (PDF & Word)
    │   │   ├── AdminSpklModule.tsx      # Persetujuan SPKL, Master Pegawai, Kepala BPS & Panel Super Admin
    │   │   └── SptplModule.tsx          # Generator SPTPL Otomatis PNS & PPPK (PDF & Word)
    │   └── components/                  # Komponen UI Reusable
    │       ├── Auth/                    # LoginPortal, OtpCodeInput, TotpChallengeCard
    │       ├── Common/                  # SplashScreen, GlassSelect, MultiDatePicker, TimePicker24, PrintModal, ConfirmDialog, AdminAuthCard, StatusBadge
    │       ├── Layout/                  # AppShell, ToastBanner
    │       └── PrintTemplates/          # KopSuratBps, LaporanLemburPrint, PermintaanLemburPrint, SpklPrint, SptplPrint
    │
    └── shared/                          # SHARED — Konstanta & Tipe Data Bersama
        ├── constants.ts                 # Identitas SIJALUR, BPS Kuansing & resolveKepalaBps
        └── types.ts                     # Seluruh TypeScript Interfaces
```

### Path Aliases (`tsconfig.json`)
- `@frontend/*` → `src/frontend/*`
- `@backend/*` → `src/backend/*`
- `@shared/*` → `src/shared/*`
- `@/*` → `src/*`

---

## Setup Database Supabase (Sekali di Awal)

Jalankan skrip SQL di **Supabase Dashboard → SQL Editor** sesuai urutan berikut:
1. `supabase/schema.sql` — membuat 4 tabel utama, RLS, & bucket `dokumentasi-lembur`.
2. `supabase/seed-pegawai.sql` — mengisi data awal 37 pegawai BPS Kabupaten Kuantan Singingi.
3. `supabase/mfa-totp.sql` — mengaktifkan verifikasi Google Authenticator server-side untuk Pegawai (PNS & PPPK).
4. `supabase/super-admin.sql` — mengaktifkan akun Super Admin & fungsi pemulihan 2FA *(buat akun user di Supabase Auth terlebih dahulu sesuai petunjuk di atas file SQL)*.

---

## Menjalankan Lokal & Deploy

### 1. Siapkan Environment Variables
Salin `.env.example` menjadi `.env` lalu isi kredensial proyek Supabase Anda:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 2. Jalankan Server Pengembangan
```bash
npm install
npm run dev
```

### 3. Verifikasi Tipe & Build Produksi
```bash
npm run typecheck
npm run build
npm run start
```

### 4. Deploy ke Vercel
- Hubungkan repositori GitHub ke Vercel.
- Tambahkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` di **Project Settings → Environment Variables**.
- File `vercel.json` sudah dikonfigurasi untuk Next.js (`buildCommand: "npm run build"`, `outputDirectory: ".next"`). Setiap push ke branch `main` akan otomatis ter-deploy.
