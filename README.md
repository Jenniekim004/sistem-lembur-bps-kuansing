# SIJALUR — Sistem Informasi Jadwal & Administrasi Lembur

Aplikasi web full-stack **BPS Kabupaten Kuantan Singingi** yang dibangun dengan **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4 (Soft Blue Apple HIG Liquid Glass)**, **Lucide Icons**, **Supabase**, **docx**, dan **ExcelJS**.

## Fitur Utama
- **Verifikasi 2 Langkah Google Authenticator (2FA TOTP 6 Digit)** wajib untuk Pegawai & Admin, dilengkapi **Panel Super Admin** untuk reset 2FA Admin & Pegawai jika HP hilang/diganti.
- **Modul Absensi & Laporan Hasil Lembur**: hitung jam lembur otomatis (maks. 8 jam/hari, potongan istirahat 12:00–13:00 otomatis untuk lembur pagi–sore), upload minimal 2 foto dokumentasi terkompresi ke Supabase Storage bucket `dokumentasi-lembur`, ekspor **PDF A4 Portrait** & **Excel (`.xlsx`)** resmi BPS.
- **Modul Form Permintaan Lembur**: multi-tanggal (kalender interaktif), ekspor **PDF** & **Word (`.docx`)** resmi BPS.
- **Modul Admin, Master Pegawai & SPKL**: persetujuan permintaan, pengelolaan Master Pegawai & Kepala BPS dinamis, nomor SPKL editable, cetak PDF & unduh **Word (`.docx`)**.
- **Modul Generator SPTPL Otomatis (PNS & PPPK)**: tarik data otomatis dari `laporan_lembur` berdasarkan tanggal & status kepegawaian, nomor surat editable, simpan ke `sptpl_arsip`, cetak PDF & unduh **Word (`.docx`)**.
- **API Route Kesehatan Server**: `GET /api/health`.

## Variabel Lingkungan (`.env.local` / Vercel)
Salin `.env.example` menjadi `.env.local` (atau atur di **Vercel Environment Variables**):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```
*(Konfigurasi `next.config.ts` juga otomatis mendukung fallback `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` untuk kompatibilitas mulus di Vercel.)*

## Skema SQL Supabase
Jalankan file berikut di **Supabase Dashboard → SQL Editor** sesuai urutan:
1. `supabase/schema.sql` — 4 tabel utama + RLS + bucket `dokumentasi-lembur`
2. `supabase/seed-pegawai.sql` — data master pegawai BPS Kabupaten Kuantan Singingi
3. `supabase/mfa-totp.sql` — verifikasi Google Authenticator Pegawai server-side
4. `supabase/super-admin.sql` — peran Super Admin & fungsi pemulihan 2FA Admin/Pegawai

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
