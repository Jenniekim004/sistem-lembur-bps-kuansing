-- ============================================================================
-- SEED PEGAWAI & PERBAIKAN HAK AKSES (GRANT + RLS)
-- BPS Kabupaten Kuantan Singingi — Sistem Lembur Otomatis
-- Kolom 100% cocok dengan `supabase/schema.sql`:
--   (nama, nip, golongan, jabatan, status_kepegawaian, is_active)
--
-- Jalankan seluruh skrip ini di Supabase SQL Editor.
-- Skrip ini aman dijalankan berulang kali (idempoten).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- BAGIAN 1: AKTIFKAN HAK AKSES SQL (GRANT) & RLS AGAR TIDAK `permission denied`
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.pegawai TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pegawai TO authenticated;

GRANT SELECT, INSERT ON public.permintaan_lembur TO anon, authenticated;
GRANT UPDATE, DELETE ON public.permintaan_lembur TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.laporan_lembur TO anon, authenticated;
GRANT DELETE ON public.laporan_lembur TO authenticated;

GRANT SELECT ON public.sptpl_arsip TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.sptpl_arsip TO authenticated;

ALTER TABLE public.pegawai ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permintaan_lembur ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laporan_lembur ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sptpl_arsip ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pegawai_read_all" ON public.pegawai;
CREATE POLICY "pegawai_read_all" ON public.pegawai
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "pegawai_admin_write" ON public.pegawai;
CREATE POLICY "pegawai_admin_write" ON public.pegawai
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "permintaan_read_all" ON public.permintaan_lembur;
CREATE POLICY "permintaan_read_all" ON public.permintaan_lembur
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "permintaan_insert_public" ON public.permintaan_lembur;
CREATE POLICY "permintaan_insert_public" ON public.permintaan_lembur
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "permintaan_admin_update" ON public.permintaan_lembur;
CREATE POLICY "permintaan_admin_update" ON public.permintaan_lembur
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "permintaan_admin_delete" ON public.permintaan_lembur;
CREATE POLICY "permintaan_admin_delete" ON public.permintaan_lembur
  FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "laporan_read_all" ON public.laporan_lembur;
CREATE POLICY "laporan_read_all" ON public.laporan_lembur
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "laporan_insert_public" ON public.laporan_lembur;
CREATE POLICY "laporan_insert_public" ON public.laporan_lembur
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "laporan_update_public" ON public.laporan_lembur;
CREATE POLICY "laporan_update_public" ON public.laporan_lembur
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "laporan_admin_delete" ON public.laporan_lembur;
CREATE POLICY "laporan_admin_delete" ON public.laporan_lembur
  FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "sptpl_read_all" ON public.sptpl_arsip;
CREATE POLICY "sptpl_read_all" ON public.sptpl_arsip
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "sptpl_admin_write" ON public.sptpl_arsip;
CREATE POLICY "sptpl_admin_write" ON public.sptpl_arsip
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Kebijakan Storage Bucket `dokumentasi-lembur`
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dokumentasi-lembur',
  'dokumentasi-lembur',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "dokumentasi_public_read" ON storage.objects;
CREATE POLICY "dokumentasi_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'dokumentasi-lembur');

DROP POLICY IF EXISTS "dokumentasi_public_upload" ON storage.objects;
CREATE POLICY "dokumentasi_public_upload" ON storage.objects
  FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'dokumentasi-lembur');

DROP POLICY IF EXISTS "dokumentasi_public_update" ON storage.objects;
CREATE POLICY "dokumentasi_public_update" ON storage.objects
  FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'dokumentasi-lembur')
  WITH CHECK (bucket_id = 'dokumentasi-lembur');

DROP POLICY IF EXISTS "dokumentasi_admin_delete" ON storage.objects;
CREATE POLICY "dokumentasi_admin_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'dokumentasi-lembur');

-- ----------------------------------------------------------------------------
-- BAGIAN 2: DATA PEGAWAI TERKONFIRMASI DARI DOKUMEN RESMI BPS KUANSING (19 PEGAWAI)
-- (16 PNS + 3 PPPK)
-- ----------------------------------------------------------------------------
INSERT INTO public.pegawai (nama, nip, golongan, jabatan, status_kepegawaian, is_active)
VALUES
  -- === PNS (16 Pegawai Terkonfirmasi) ===
  ('Hartono, S.Si', '19730518 199512 1 001', 'IV', 'Kepala BPS Kabupaten Kuantan Singingi', 'PNS', true),
  ('Fitri Mulyani, SST, M.E', '19910410 201410 2 001', 'III', 'Kasubbag Umum', 'PNS', true),
  ('Aprianto Manurung, A.Md.Stat.', '20010303 202302 1 004', 'II', 'Statistisi Terampil', 'PNS', true),
  ('Asmi Husin, SE', '19730709 199803 1 004', 'III', 'Statistisi Ahli Muda', 'PNS', true),
  ('Adhitya Nugraha, SST', '19930121 201412 1 001', 'III', 'APK APBN Ahli Muda', 'PNS', true),
  ('Robby Junius, SE', '19870616 201003 1 002', 'III', 'Statistisi Muda', 'PNS', true),
  ('Ova Irwanti, S.Si', '19881027 201403 2 003', 'III', 'Statistisi Muda', 'PNS', true),
  ('Fajari Ramadhan, S.Tr.Stat.', '19981231 202104 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS', true),
  ('Nufaisa Munia, S.Tr.Stat.', '19990810 202201 2 004', 'III', 'Statistisi Ahli Pertama', 'PNS', true),
  ('Guswana Adventus, S.Tr.Stat.', '20011202 202603 1 001', 'III', 'Pranata Komputer Ahli Pertama', 'PNS', true),
  ('Sabriella Hafifah, S.Tr.Stat.', '20000806 202302 2 003', 'III', 'Pranata Komputer Ahli Pertama', 'PNS', true),
  ('Syamsi Hasan, SE', '19800106 200701 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS', true),
  ('Dodi Firmansyah, S.Sos', '19850818 200911 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS', true),
  ('Maisyarah Noverina NM', '19821118 200604 2 003', 'II', 'PK APBN Terampil', 'PNS', true),
  ('Arni Juwita Novisda, SST', '19881103 201211 2 001', 'III', 'Statistisi Ahli Muda', 'PNS', true),
  ('Ahsin Istighfari, S.Si', '19910213 201903 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS', true),

  -- === PPPK (3 Pegawai Terkonfirmasi) ===
  ('Khairul Rahman, A.Md', '19880731 202421 1 002', 'VII', 'Pranata Komputer Terampil', 'PPPK', true),
  ('Badri Rori Ronaldi, S.K.M.', '19910310 202521 1 052', 'IX', 'Penata Layanan Operasional', 'PPPK', true),
  ('Ispatoni', '19750706 202521 1 043', 'III', 'Pengelola Umum Operasional', 'PPPK', true)
ON CONFLICT (nip) DO UPDATE SET
  nama = EXCLUDED.nama,
  golongan = EXCLUDED.golongan,
  jabatan = EXCLUDED.jabatan,
  status_kepegawaian = EXCLUDED.status_kepegawaian,
  is_active = true;

-- ----------------------------------------------------------------------------
-- BAGIAN 3: TEMPLATE TAMBAHAN 18 PEGAWAI BERIKUTNYA (No. 20 s.d. 37)
-- Hapus tanda komentar (`-- `) setelah diisi dengan Nama, NIP, Golongan, Jabatan,
-- dan Status ('PNS' atau 'PPPK') asli 18 pegawai BPS Kuansing lainnya, atau kirim
-- daftar/Excel 37 pegawai agar langsung saya lengkapi ke file ini.
-- Anda juga bisa menambah pegawai langsung lewat menu Admin -> Master Pegawai!
-- ----------------------------------------------------------------------------
/*
INSERT INTO public.pegawai (nama, nip, golongan, jabatan, status_kepegawaian, is_active)
VALUES
  ('Nama Pegawai 20', '19900101 202001 1 020', 'III', 'Jabatan Pegawai 20', 'PNS', true),
  ('Nama Pegawai 21', '19900101 202001 1 021', 'III', 'Jabatan Pegawai 21', 'PNS', true)
  -- ... lanjutkan sampai Pegawai ke-37
ON CONFLICT (nip) DO UPDATE SET
  nama = EXCLUDED.nama,
  golongan = EXCLUDED.golongan,
  jabatan = EXCLUDED.jabatan,
  status_kepegawaian = EXCLUDED.status_kepegawaian,
  is_active = true;
*/

-- Verifikasi jumlah pegawai setelah seed dijalankan
SELECT status_kepegawaian, COUNT(*) AS jumlah_pegawai
FROM public.pegawai
WHERE is_active = true
GROUP BY status_kepegawaian
ORDER BY status_kepegawaian;
