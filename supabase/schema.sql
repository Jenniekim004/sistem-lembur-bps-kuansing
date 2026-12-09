-- ============================================================================
-- SISTEM LEMBUR OTOMATIS - BPS KABUPATEN KUANTAN SINGINGI
-- Skema Database Supabase (4 Tabel + 1 Bucket Storage + Kebijakan RLS)
-- Jalankan skrip ini di Supabase SQL Editor.
-- ============================================================================

-- Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABEL MASTER PEGAWAI (`pegawai`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pegawai (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  nip TEXT NOT NULL UNIQUE,
  golongan TEXT NOT NULL,
  jabatan TEXT NOT NULL,
  status_kepegawaian TEXT NOT NULL CHECK (status_kepegawaian IN ('PNS', 'PPPK')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pegawai_status ON public.pegawai (status_kepegawaian);
CREATE INDEX IF NOT EXISTS idx_pegawai_nama ON public.pegawai (nama);

-- ----------------------------------------------------------------------------
-- 2. TABEL PERMINTAAN LEMBUR (`permintaan_lembur`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.permintaan_lembur (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dari TEXT NOT NULL,
  penandatangan_nama TEXT NOT NULL DEFAULT 'Fitri Mulyani, SST, M.E',
  penandatangan_nip TEXT NOT NULL DEFAULT '19910410 201410 2 001',
  pegawai_list JSONB NOT NULL DEFAULT '[]'::jsonb,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  kegiatan TEXT NOT NULL,
  alasan TEXT NOT NULL,
  tanggal_form DATE NOT NULL DEFAULT CURRENT_DATE,
  kode_akun TEXT NOT NULL DEFAULT 'WA.2886.EBA.994.001.A.512211',
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  catatan_admin TEXT,
  nomor_spkl TEXT,
  tanggal_spkl DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_permintaan_status ON public.permintaan_lembur (status);
CREATE INDEX IF NOT EXISTS idx_permintaan_tanggal ON public.permintaan_lembur (tanggal_mulai DESC);

-- ----------------------------------------------------------------------------
-- 3. TABEL LAPORAN LEMBUR (`laporan_lembur`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.laporan_lembur (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pegawai_id UUID REFERENCES public.pegawai(id) ON DELETE SET NULL,
  nama_pegawai TEXT NOT NULL,
  nip_pegawai TEXT NOT NULL,
  golongan TEXT NOT NULL,
  jabatan TEXT NOT NULL,
  status_kepegawaian TEXT NOT NULL CHECK (status_kepegawaian IN ('PNS', 'PPPK')),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  jam_datang TEXT NOT NULL,
  jam_pulang TEXT,
  potongan_istirahat_menit INTEGER NOT NULL DEFAULT 0,
  durasi_menit INTEGER NOT NULL DEFAULT 0,
  jumlah_jam NUMERIC(4,2) NOT NULL DEFAULT 0,
  kode_akun TEXT NOT NULL DEFAULT 'WA.2886.EBA.994.001.A.512211',
  uraian_kegiatan TEXT NOT NULL DEFAULT '',
  output_dicapai TEXT NOT NULL DEFAULT '',
  foto_urls TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'berlangsung' CHECK (status IN ('berlangsung', 'selesai')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_laporan_tanggal ON public.laporan_lembur (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_laporan_status_pegawai ON public.laporan_lembur (tanggal, status_kepegawaian);
CREATE INDEX IF NOT EXISTS idx_laporan_pegawai_id ON public.laporan_lembur (pegawai_id);

-- ----------------------------------------------------------------------------
-- 4. TABEL ARSIP SPTPL (`sptpl_arsip`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sptpl_arsip (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_surat TEXT NOT NULL,
  tanggal_surat DATE NOT NULL,
  tanggal_lembur DATE NOT NULL,
  kategori TEXT NOT NULL CHECK (kategori IN ('PNS', 'PPPK')),
  daftar_pegawai JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_pegawai INTEGER NOT NULL DEFAULT 0,
  total_jam NUMERIC(6,2) NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sptpl_tanggal ON public.sptpl_arsip (tanggal_lembur DESC, kategori);

-- ----------------------------------------------------------------------------
-- TRIGGER UPDATED_AT OTOMATIS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_updated_at_permintaan ON public.permintaan_lembur;
CREATE TRIGGER set_updated_at_permintaan
  BEFORE UPDATE ON public.permintaan_lembur
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_updated_at_laporan ON public.laporan_lembur;
CREATE TRIGGER set_updated_at_laporan
  BEFORE UPDATE ON public.laporan_lembur
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- HAK AKSES SQL (GRANT) & ROW LEVEL SECURITY (RLS)
-- Penting untuk proyek Supabase baru (termasuk Publishable Key `sb_publishable_`)
-- agar role `anon` dan `authenticated` tidak terkena `permission denied`.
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

-- Pegawai: publik boleh baca (dropdown absensi), admin terautentikasi boleh kelola
DROP POLICY IF EXISTS "pegawai_read_all" ON public.pegawai;
CREATE POLICY "pegawai_read_all" ON public.pegawai
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "pegawai_admin_write" ON public.pegawai;
CREATE POLICY "pegawai_admin_write" ON public.pegawai
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Permintaan Lembur: pegawai/ketua tim boleh baca & buat, admin boleh setujui/tolak/hapus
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

-- Laporan Lembur: pegawai boleh baca arsip, absen datang, absen pulang & simpan laporan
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

-- Arsip SPTPL: boleh dibaca, dibuat/diperbarui/dihapus oleh admin terautentikasi
DROP POLICY IF EXISTS "sptpl_read_all" ON public.sptpl_arsip;
CREATE POLICY "sptpl_read_all" ON public.sptpl_arsip
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "sptpl_admin_write" ON public.sptpl_arsip;
CREATE POLICY "sptpl_admin_write" ON public.sptpl_arsip
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 5. BUCKET STORAGE: `dokumentasi-lembur`
-- ----------------------------------------------------------------------------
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
  FOR UPDATE TO anon, authenticated USING (bucket_id = 'dokumentasi-lembur') WITH CHECK (bucket_id = 'dokumentasi-lembur');

DROP POLICY IF EXISTS "dokumentasi_admin_delete" ON storage.objects;
CREATE POLICY "dokumentasi_admin_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'dokumentasi-lembur');

-- ----------------------------------------------------------------------------
-- DATA AWAL MASTER PEGAWAI BPS KABUPATEN KUANTAN SINGINGI (PNS & PPPK)
-- ----------------------------------------------------------------------------
INSERT INTO public.pegawai (nama, nip, golongan, jabatan, status_kepegawaian)
VALUES
  ('Hartono, S.Si', '19730518 199512 1 001', 'IV', 'Kepala BPS Kabupaten Kuantan Singingi', 'PNS'),
  ('Fitri Mulyani, SST, M.E', '19910410 201410 2 001', 'III', 'Kasubbag Umum', 'PNS'),
  ('Aprianto Manurung, A.Md.Stat.', '20010303 202302 1 004', 'II', 'Statistisi Terampil', 'PNS'),
  ('Asmi Husin, SE', '19730709 199803 1 004', 'III', 'Statistisi Ahli Muda', 'PNS'),
  ('Adhitya Nugraha, SST', '19930121 201412 1 001', 'III', 'APK APBN Ahli Muda', 'PNS'),
  ('Robby Junius, SE', '19870616 201003 1 002', 'III', 'Statistisi Muda', 'PNS'),
  ('Ova Irwanti, S.Si', '19881027 201403 2 003', 'III', 'Statistisi Muda', 'PNS'),
  ('Fajari Ramadhan, S.Tr.Stat.', '19981231 202104 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS'),
  ('Nufaisa Munia, S.Tr.Stat.', '19990810 202201 2 004', 'III', 'Statistisi Ahli Pertama', 'PNS'),
  ('Guswana Adventus, S.Tr.Stat.', '20011202 202603 1 001', 'III', 'Pranata Komputer Ahli Pertama', 'PNS'),
  ('Sabriella Hafifah, S.Tr.Stat.', '20000806 202302 2 003', 'III', 'Pranata Komputer Ahli Pertama', 'PNS'),
  ('Syamsi Hasan, SE', '19800106 200701 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS'),
  ('Dodi Firmansyah, S.Sos', '19850818 200911 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS'),
  ('Maisyarah Noverina NM', '19821118 200604 2 003', 'II', 'PK APBN Terampil', 'PNS'),
  ('Arni Juwita Novisda, SST', '19881103 201211 2 001', 'III', 'Statistisi Ahli Muda', 'PNS'),
  ('Ahsin Istighfari, S.Si', '19910213 201903 1 001', 'III', 'Statistisi Ahli Pertama', 'PNS'),
  ('Khairul Rahman, A.Md', '19880731 202421 1 002', 'VII', 'Pranata Komputer Terampil', 'PPPK'),
  ('Badri Rori Ronaldi, S.K.M.', '19910310 202521 1 052', 'IX', 'Penata Layanan Operasional', 'PPPK'),
  ('Ispatoni', '19750706 202521 1 043', 'III', 'Pengelola Umum Operasional', 'PPPK')
ON CONFLICT (nip) DO NOTHING;
