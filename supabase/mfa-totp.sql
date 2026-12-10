-- ============================================================================
-- SIJALUR (Sistem Informasi Jadwal & Administrasi Lembur)
-- BPS Kabupaten Kuantan Singingi
-- Modul Keamanan 2FA: Google Authenticator (TOTP RFC 6238) Server-Side Pegawai
--
-- CARA MENJALANKAN:
-- Buka Supabase Dashboard -> SQL Editor -> New Query -> Paste seluruh isi file
-- ini -> klik Run. Aman dijalankan berulang kali (idempoten).
--
-- CATATAN KEAMANAN:
-- - Tabel `public.pegawai_mfa` dikunci ketat (REVOKE ALL untuk anon/authenticated).
--   Kunci rahasia TOTP tidak pernah bisa dibaca dari browser/DevTools.
-- - Verifikasi kode 6 digit dijalankan 100% di sisi server PostgreSQL menggunakan
--   HMAC-SHA1 (standar RFC 6238, jendela toleransi +-30 detik).
-- - Admin (Bu Fitri) memakai Supabase Auth MFA TOTP bawaan secara otomatis.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABEL TERKUNCI PENYIMPANAN SECRET TOTP PEGAWAI (`pegawai_mfa`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pegawai_mfa (
  pegawai_id UUID PRIMARY KEY REFERENCES public.pegawai(id) ON DELETE CASCADE,
  secret_bytes BYTEA NOT NULL,
  secret_base32 TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  enrolled_at TIMESTAMPTZ,
  last_verified_at TIMESTAMPTZ,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pegawai_mfa ENABLE ROW LEVEL SECURITY;

-- Cabut semua akses langsung dari browser (anon & authenticated);
-- akses hanya melalui fungsi RPC SECURITY DEFINER yang tervalidasi.
REVOKE ALL ON TABLE public.pegawai_mfa FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. HELPER INTERNAL: ENCODE 20-BYTE SECRET -> 32-CHAR BASE32 (RFC 4648)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._sijalur_encode_base32(raw BYTEA)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $$
DECLARE
  alphabet CONSTANT TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  out_text TEXT := '';
  chunk INTEGER;
  i INTEGER;
  b0 INTEGER;
  b1 INTEGER;
  b2 INTEGER;
  b3 INTEGER;
  b4 INTEGER;
BEGIN
  IF octet_length(raw) <> 20 THEN
    RAISE EXCEPTION 'Secret TOTP harus tepat 20 byte (160 bit).';
  END IF;

  FOR chunk IN 0..3 LOOP
    i := chunk * 5;
    b0 := get_byte(raw, i);
    b1 := get_byte(raw, i + 1);
    b2 := get_byte(raw, i + 2);
    b3 := get_byte(raw, i + 3);
    b4 := get_byte(raw, i + 4);

    out_text := out_text
      || substr(alphabet, ((b0 >> 3) & 31) + 1, 1)
      || substr(alphabet, ((((b0 & 7) << 2) | ((b1 >> 6) & 3)) & 31) + 1, 1)
      || substr(alphabet, ((b1 >> 1) & 31) + 1, 1)
      || substr(alphabet, ((((b1 & 1) << 4) | ((b2 >> 4) & 15)) & 31) + 1, 1)
      || substr(alphabet, ((((b2 & 15) << 1) | ((b3 >> 7) & 1)) & 31) + 1, 1)
      || substr(alphabet, ((b3 >> 2) & 31) + 1, 1)
      || substr(alphabet, ((((b3 & 3) << 3) | ((b4 >> 5) & 7)) & 31) + 1, 1)
      || substr(alphabet, (b4 & 31) + 1, 1);
  END LOOP;

  RETURN out_text;
END;
$$;

REVOKE ALL ON FUNCTION public._sijalur_encode_base32(BYTEA) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. HELPER INTERNAL: HITUNG KODE TOTP 6 DIGIT (RFC 6238 / HMAC-SHA1)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._sijalur_totp_code(secret_bytes BYTEA, time_step BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $$
DECLARE
  counter_bytes BYTEA;
  digest BYTEA;
  dyn_offset INTEGER;
  binary_code BIGINT;
BEGIN
  counter_bytes := decode(lpad(to_hex(time_step), 16, '0'), 'hex');
  digest := hmac(counter_bytes, secret_bytes, 'sha1');
  dyn_offset := get_byte(digest, 19) & 15;
  binary_code :=
    ((get_byte(digest, dyn_offset) & 127)::BIGINT << 24) |
    (get_byte(digest, dyn_offset + 1)::BIGINT << 16) |
    (get_byte(digest, dyn_offset + 2)::BIGINT << 8) |
    (get_byte(digest, dyn_offset + 3)::BIGINT);

  RETURN lpad((binary_code % 1000000)::TEXT, 6, '0');
END;
$$;

REVOKE ALL ON FUNCTION public._sijalur_totp_code(BYTEA, BIGINT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. RPC PEGAWAI: MULAI LOGIN / CEK STATUS ENROLLMENT GOOGLE AUTHENTICATOR
--    - Jika sudah aktif (`enabled = true`): hanya kembalikan `enrolled: true`
--      (kunci rahasia TIDAK pernah dikirim ulang).
--    - Jika belum aktif: buat / pakai secret sementara untuk scan QR pertama kali.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.begin_pegawai_totp(p_pegawai_id UUID, p_nip TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_peg RECORD;
  v_mfa RECORD;
  v_clean_input TEXT;
  v_clean_db TEXT;
  v_raw BYTEA;
  v_b32 TEXT;
BEGIN
  v_clean_input := regexp_replace(coalesce(p_nip, ''), '\D', '', 'g');
  IF length(v_clean_input) < 8 THEN
    RAISE EXCEPTION 'Format NIP tidak valid.';
  END IF;

  SELECT id, nama, nip
  INTO v_peg
  FROM public.pegawai
  WHERE id = p_pegawai_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pegawai tidak ditemukan.';
  END IF;

  v_clean_db := regexp_replace(coalesce(v_peg.nip, ''), '\D', '', 'g');
  IF v_clean_db <> v_clean_input THEN
    RAISE EXCEPTION 'NIP tidak cocok dengan data pegawai yang dipilih.';
  END IF;

  SELECT pegawai_id, secret_base32, enabled
  INTO v_mfa
  FROM public.pegawai_mfa
  WHERE pegawai_id = p_pegawai_id;

  IF FOUND AND v_mfa.enabled = true THEN
    RETURN jsonb_build_object(
      'enrolled', true,
      'nama', v_peg.nama,
      'nip', v_peg.nip
    );
  END IF;

  IF FOUND AND v_mfa.enabled = false THEN
    RETURN jsonb_build_object(
      'enrolled', false,
      'secret', v_mfa.secret_base32,
      'nama', v_peg.nama,
      'nip', v_peg.nip
    );
  END IF;

  v_raw := gen_random_bytes(20);
  v_b32 := public._sijalur_encode_base32(v_raw);

  INSERT INTO public.pegawai_mfa (pegawai_id, secret_bytes, secret_base32, enabled)
  VALUES (p_pegawai_id, v_raw, v_b32, false)
  ON CONFLICT (pegawai_id) DO NOTHING;

  SELECT secret_base32, enabled
  INTO v_mfa
  FROM public.pegawai_mfa
  WHERE pegawai_id = p_pegawai_id;

  IF v_mfa.enabled = true THEN
    RETURN jsonb_build_object(
      'enrolled', true,
      'nama', v_peg.nama,
      'nip', v_peg.nip
    );
  END IF;

  RETURN jsonb_build_object(
    'enrolled', false,
    'secret', v_mfa.secret_base32,
    'nama', v_peg.nama,
    'nip', v_peg.nip
  );
END;
$$;

REVOKE ALL ON FUNCTION public.begin_pegawai_totp(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.begin_pegawai_totp(UUID, TEXT) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. RPC PEGAWAI: VERIFIKASI KODE 6 DIGIT GOOGLE AUTHENTICATOR
--    - Memverifikasi kode pada jendela waktu -30 detik, saat ini, dan +30 detik.
--    - Otomatis mengaktifkan `enabled = true` pada verifikasi pertama kali.
--    - Proteksi anti brute-force: kunci sementara 60 detik setelah 8 kali salah.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_pegawai_totp(
  p_pegawai_id UUID,
  p_nip TEXT,
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_peg RECORD;
  v_mfa RECORD;
  v_clean_input TEXT;
  v_clean_db TEXT;
  v_clean_code TEXT;
  v_step BIGINT;
  v_window INTEGER;
  v_matched BOOLEAN := false;
  v_next_attempts INTEGER;
BEGIN
  v_clean_input := regexp_replace(coalesce(p_nip, ''), '\D', '', 'g');
  v_clean_code := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');

  IF length(v_clean_code) <> 6 THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error', 'Masukkan tepat 6 digit angka dari aplikasi Google Authenticator.'
    );
  END IF;

  SELECT id, nama, nip
  INTO v_peg
  FROM public.pegawai
  WHERE id = p_pegawai_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Data pegawai tidak ditemukan.');
  END IF;

  v_clean_db := regexp_replace(coalesce(v_peg.nip, ''), '\D', '', 'g');
  IF v_clean_db <> v_clean_input THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Verifikasi NIP tidak valid.');
  END IF;

  SELECT *
  INTO v_mfa
  FROM public.pegawai_mfa
  WHERE pegawai_id = p_pegawai_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error', 'Google Authenticator belum diinisialisasi. Muat ulang dan scan QR Code.'
    );
  END IF;

  IF v_mfa.locked_until IS NOT NULL AND v_mfa.locked_until > now() THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error', 'Terlalu banyak percobaan kode salah. Tunggu 1 menit lalu coba kembali.'
    );
  END IF;

  v_step := floor(extract(epoch FROM now()) / 30)::BIGINT;

  FOR v_window IN -1..1 LOOP
    IF public._sijalur_totp_code(v_mfa.secret_bytes, v_step + v_window) = v_clean_code THEN
      v_matched := true;
      EXIT;
    END IF;
  END LOOP;

  IF v_matched THEN
    UPDATE public.pegawai_mfa
    SET
      enabled = true,
      enrolled_at = coalesce(enrolled_at, now()),
      last_verified_at = now(),
      failed_attempts = 0,
      locked_until = null,
      updated_at = now()
    WHERE pegawai_id = p_pegawai_id;

    RETURN jsonb_build_object(
      'valid', true,
      'newly_enrolled', (NOT v_mfa.enabled)
    );
  END IF;

  v_next_attempts := coalesce(v_mfa.failed_attempts, 0) + 1;

  IF v_next_attempts >= 8 THEN
    UPDATE public.pegawai_mfa
    SET
      failed_attempts = 0,
      locked_until = now() + interval '60 seconds',
      updated_at = now()
    WHERE pegawai_id = p_pegawai_id;

    RETURN jsonb_build_object(
      'valid', false,
      'error', 'Terlalu banyak kode salah (8x). Akun dikunci sementara selama 1 menit.'
    );
  END IF;

  UPDATE public.pegawai_mfa
  SET
    failed_attempts = v_next_attempts,
    updated_at = now()
  WHERE pegawai_id = p_pegawai_id;

  RETURN jsonb_build_object(
    'valid', false,
    'error', 'Kode 6 digit salah atau sudah kedaluwarsa. Pastikan jam HP otomatis & cek Google Authenticator.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_pegawai_totp(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_pegawai_totp(UUID, TEXT, TEXT) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. RPC KHUSUS ADMIN: LIHAT STATUS AKTIVASI 2FA SELURUH PEGAWAI (TANPA SECRET)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_pegawai_mfa_status()
RETURNS TABLE (
  pegawai_id UUID,
  enabled BOOLEAN,
  enrolled_at TIMESTAMPTZ,
  last_verified_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR (
    coalesce(auth.jwt() ->> 'aal', '') <> 'aal2'
    AND coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin terverifikasi Google Authenticator (AAL2) atau Super Admin yang dapat melihat status 2FA.';
  END IF;

  RETURN QUERY
  SELECT m.pegawai_id, m.enabled, m.enrolled_at, m.last_verified_at
  FROM public.pegawai_mfa m;
END;
$$;

REVOKE ALL ON FUNCTION public.list_pegawai_mfa_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_pegawai_mfa_status() TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. RPC KHUSUS ADMIN: RESET GOOGLE AUTHENTICATOR PEGAWAI (JIKA GANTI / HILANG HP)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_pegawai_totp(p_pegawai_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR (
    coalesce(auth.jwt() ->> 'aal', '') <> 'aal2'
    AND coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin terverifikasi Google Authenticator (AAL2) atau Super Admin yang dapat mereset Authenticator pegawai.';
  END IF;

  DELETE FROM public.pegawai_mfa
  WHERE pegawai_id = p_pegawai_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_pegawai_totp(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_pegawai_totp(UUID) TO authenticated;
