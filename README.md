# SIJALUR — Sistem Informasi Jadwal & Administrasi Lembur

Aplikasi web full-stack **BPS Kabupaten Kuantan Singingi** yang dibangun dengan **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4 (Soft Blue Apple HIG Liquid Glass)**, **Lucide Icons**, **Supabase**, **docx**, dan **ExcelJS**.

## Struktur Folder (Terpisah Rapi: Frontend, Backend, Shared & Database)

```text
sistem-lembur-bps/
├── public/                              # Aset statis publik (logo-bps.png, logo-bps-web.png)
├── supabase/                            # Skrip Database SQL PostgreSQL & RLS
│   ├── schema.sql                       # 4 tabel utama, RLS, & bucket dokumentasi-lembur
│   ├── seed-pegawai.sql                 # Data master 37 pegawai BPS Kab. Kuantan Singingi
│   ├── mfa-totp.sql                     # Verifikasi 2FA Google Authenticator Pegawai server-side
│   └── super-admin.sql                  # Peran Super Admin & pemulihan/reset 2FA
│
└── src/
    ├── app/                             # Next.js 15 App Router (Halaman + Server API Routes)
    │   ├── layout.tsx                   # Root layout, Metadata, Viewport, & inisialisasi tema
    │   ├── page.tsx                     # Halaman utama aplikasi SIJALUR
    │   ├── globals.css                  # Tema Soft Blue Liquid Glass, animasi, & @media print A4
    │   └── api/
    │       └── health/route.ts          # Backend API: GET /api/health (status server & Supabase)
    │
    ├── backend/                         # BACKEND — Database, Auth 2FA, Logic, & Document Exporters
    │   ├── config/
    │   │   └── supabase.ts              # Koneksi & inisialisasi Supabase Client
    │   ├── services/
    │   │   ├── repository.ts            # CRUD Supabase, Storage upload/delete, 2FA MFA, & Super Admin RPC
    │   │   ├── totp.ts                  # Kriptografi TOTP RFC 6238 & generator QR lokal
    │   │   └── overtime.ts              # Mesin hitung jam lembur, potongan istirahat, & format tanggal ID
    │   ├── exporters/
    │   │   ├── wordExport.ts            # Generator resmi Word (.docx): Permintaan, SPKL, SPTPL
    │   │   └── excelExport.ts           # Generator resmi Excel (.xlsx): Laporan Hasil Lembur + foto
    │   └── data/
    │       └── demoData.ts              # Data fallback lokal (jika .env belum diisi)
    │
    ├── frontend/                        # FRONTEND — Seluruh Tampilan UI, Modul, Komponen & Hooks
    │   ├── SijalurApp.tsx               # Root Client Shell & manajemen sesi
    │   ├── hooks/
    │   │   └── useAutoTheme.ts          # Hook tema otomatis Siang (06:00–17:59) & Malam (18:00–05:59)
    │   ├── modules/                     # 5 Modul Halaman Utama
    │   │   ├── AttendanceModule.tsx     # Absensi Datang/Pulang & Form Laporan Lembur
    │   │   ├── ArchiveModule.tsx        # Arsip Laporan (PDF & Excel) + Hapus Admin
    │   │   ├── RequestModule.tsx        # Form Permintaan Lembur Multi-Tanggal (PDF & Word)
    │   │   ├── AdminSpklModule.tsx      # Persetujuan SPKL, Master Pegawai, Kepala BPS, & Panel Super Admin 2FA
    │   │   └── SptplModule.tsx          # Generator SPTPL PNS & PPPK Otomatis (PDF & Word)
    │   └── components/                  # Komponen UI Reusable
    │       ├── Auth/                    # LoginPortal, OtpCodeInput, TotpChallengeCard
    │       ├── Common/                  # SplashScreen, GlassSelect, MultiDatePicker, PrintModal, ConfirmDialog, AdminAuthCard, StatusBadge
    │       ├── Layout/                  # AppShell, ToastBanner
    │       └── PrintTemplates/          # KopSuratBps, LaporanLemburPrint, PermintaanLemburPrint, SpklPrint, SptplPrint
    │
    └── shared/                          # SHARED — Konstanta & Tipe Data Bersama
        ├── constants.ts                 # Identitas SIJALUR, BPS Kuansing, & resolveKepalaBps
        └── types.ts                     # Seluruh TypeScript Interfaces (Pegawai, Laporan, SPKL, SPTPL, 2FA)
```

## Path Aliases (`tsconfig.json`)
- `@frontend/*` &rarr; `src/frontend/*`
- `@backend/*` &rarr; `src/backend/*`
- `@shared/*` &rarr; `src/shared/*`
- `@/*` &rarr; `src/*`

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```

## Build Produksi
```bash
npm run build
npm run start
```
