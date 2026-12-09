# Sistem Lembur Otomatis — BPS Kabupaten Kuantan Singingi

Aplikasi web full-stack untuk pencatatan absensi lembur, penyusunan laporan hasil lembur beserta dokumentasi foto, pengajuan form permintaan lembur, persetujuan & cetak SPKL, serta generator SPTPL otomatis (terpisah PNS & PPPK) untuk **Badan Pusat Statistik Kabupaten Kuantan Singingi**.

## Teknologi
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend & Storage**: Supabase (`@supabase/supabase-js` — PostgreSQL, Supabase Auth, Supabase Storage bucket `dokumentasi-lembur`)
- **Standar UI/UX**: Apple Human Interface Guidelines (Liquid Glass khusus pada lapisan navigasi & toolbar mengambang, permukaan konten solid ber-kontras tinggi, responsif Desktop & Mobile, Light/Dark otomatis, dan `@media print` A4 Portrait bersih).

## Menjalankan Aplikasi

```bash
npm install
npm run dev
```

Aplikasi langsung berjalan tanpa error meskipun `.env` belum diisi (**Mode Demo Lokal** aktif otomatis dengan data contoh pegawai PNS & PPPK BPS Kuantan Singingi).

## Menghubungkan ke Supabase Produksi

1. Salin `.env.example` menjadi `.env` dan isi kredensial proyek Supabase Anda:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
2. Jalankan skrip [`supabase/schema.sql`](supabase/schema.sql) di **Supabase SQL Editor** untuk membuat:
   - Tabel `pegawai`
   - Tabel `permintaan_lembur`
   - Tabel `laporan_lembur`
   - Tabel `sptpl_arsip`
   - Storage bucket `dokumentasi-lembur` beserta kebijakan RLS & Storage.
3. Buat akun Admin di menu **Authentication → Users** pada dashboard Supabase untuk mengakses Modul Admin & SPKL serta Generator SPTPL.
4. (Opsional) Ganti file `public/logo-bps.png` dengan file logo resmi BPS satker Anda bila diperlukan.
