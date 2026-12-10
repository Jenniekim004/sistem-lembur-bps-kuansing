-- ============================================================================
-- SIJALUR (Sistem Informasi Jadwal & Administrasi Lembur)
-- BPS Kabupaten Kuantan Singingi
-- Skrip SUPER ADMIN + Pemulihan / Reset Google Authenticator (Admin & Pegawai)
--
-- CARA MENJALANKAN:
-- 1. Buat akun Super Admin dulu di Supabase Dashboard:
--    Authentication -> Users -> Add user -> Create new user
--    Email: superadmin@bpskuansing.go.id
--    Password: (buat sandi kuat pilihan Anda)
--    Centang: "Auto Confirm User" -> Create user
-- 2. Buka SQL Editor -> New Query -> Paste seluruh file ini -> klik Run.
--
-- YANG DILAKUKAN SKRIP INI SEKALIGUS:
-- A. Langsung MERESET Google Authenticator milik fitri.mulyani@bpskuansing.go.id
--    yang terhapus di HP agar bisa scan QR Code baru lagi.
-- B. Mempromosikan superadmin@bpskuansing.go.id menjadi role `super_admin`
--    (tidak terkunci 2FA, punya akses penuh mereset 2FA Admin & semua Pegawai).
-- C. Memasang fungsi RPC server-side khusus Super Admin.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- A. RESET SEKARANG JUGA GOOGLE AUTHENTICATOR BU FITRI (fitri.mulyani@bpskuansing.go.id)
-- ----------------------------------------------------------------------------
DELETE FROM auth.mfa_factors
WHERE user_id IN (
  SELECT id FROM auth.users WHERE lower(email) = lower('fitri.mulyani@bpskuansing.go.id')
);

DELETE FROM auth.sessions
WHERE user_id IN (
  SELECT id FROM auth.users WHERE lower(email) = lower('fitri.mulyani@bpskuansing.go.id')
);

-- ----------------------------------------------------------------------------
-- B. PROMOSIKAN AKUN SUPER ADMIN (`app_metadata.role = 'super_admin'`)
--    Catatan: Jika Anda memakai email berbeda untuk Super Admin, ubah email di bawah.
-- ----------------------------------------------------------------------------
UPDATE auth.users
SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "super_admin"}'::jsonb
WHERE lower(email) = lower('superadmin@bpskuansing.go.id');

-- Pastikan Super Admin tidak memiliki faktor MFA yang mengunci login daruratnya
DELETE FROM auth.mfa_factors
WHERE user_id IN (
  SELECT id FROM auth.users WHERE lower(email) = lower('superadmin@bpskuansing.go.id')
);

-- ----------------------------------------------------------------------------
-- C. PERBARUI IZIN RPC 2FA PEGAWAI AGAR BISA DIAKSES ADMIN (AAL2) & SUPER ADMIN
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
DECLARE
  v_is_super BOOLEAN;
  v_is_aal2 BOOLEAN;
BEGIN
  v_is_super := coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'super_admin';
  v_is_aal2 := coalesce(auth.jwt() ->> 'aal', '') = 'aal2';

  IF auth.uid() IS NULL OR (NOT v_is_super AND NOT v_is_aal2) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin terverifikasi 2FA atau Super Admin yang diizinkan.';
  END IF;

  RETURN QUERY
  SELECT m.pegawai_id, m.enabled, m.enrolled_at, m.last_verified_at
  FROM public.pegawai_mfa m;
END;
$$;

REVOKE ALL ON FUNCTION public.list_pegawai_mfa_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_pegawai_mfa_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.reset_pegawai_totp(p_pegawai_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_super BOOLEAN;
  v_is_aal2 BOOLEAN;
BEGIN
  v_is_super := coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'super_admin';
  v_is_aal2 := coalesce(auth.jwt() ->> 'aal', '') = 'aal2';

  IF auth.uid() IS NULL OR (NOT v_is_super AND NOT v_is_aal2) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin terverifikasi 2FA atau Super Admin yang dapat mereset 2FA pegawai.';
  END IF;

  DELETE FROM public.pegawai_mfa
  WHERE pegawai_id = p_pegawai_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_pegawai_totp(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_pegawai_totp(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- D. RPC KHUSUS SUPER ADMIN: DAFTAR AKUN ADMIN & STATUS GOOGLE AUTHENTICATOR
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.superadmin_list_admins()
RETURNS TABLE (
  user_id UUID,
  email TEXT,
  is_super_admin BOOLEAN,
  totp_enabled BOOLEAN,
  totp_count INTEGER,
  last_sign_in_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin' THEN
    RAISE EXCEPTION 'Akses ditolak: fitur ini khusus Super Admin SIJALUR.';
  END IF;

  RETURN QUERY
  SELECT
    u.id AS user_id,
    u.email::TEXT AS email,
    (coalesce(u.raw_app_meta_data ->> 'role', '') = 'super_admin') AS is_super_admin,
    EXISTS (
      SELECT 1
      FROM auth.mfa_factors f
      WHERE f.user_id = u.id
        AND f.factor_type::TEXT = 'totp'
        AND f.status::TEXT = 'verified'
    ) AS totp_enabled,
    (
      SELECT count(*)::INTEGER
      FROM auth.mfa_factors f
      WHERE f.user_id = u.id
        AND f.factor_type::TEXT = 'totp'
    ) AS totp_count,
    u.last_sign_in_at
  FROM auth.users u
  ORDER BY
    (coalesce(u.raw_app_meta_data ->> 'role', '') = 'super_admin') DESC,
    u.email ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_list_admins() TO authenticated;

-- ----------------------------------------------------------------------------
-- E. RPC KHUSUS SUPER ADMIN: RESET GOOGLE AUTHENTICATOR AKUN ADMIN MANA SAJA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.superadmin_reset_admin_mfa(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin' THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Super Admin yang dapat mereset Google Authenticator Admin.';
  END IF;

  -- Hapus seluruh faktor MFA TOTP (terverifikasi maupun belum)
  DELETE FROM auth.mfa_factors
  WHERE user_id = p_user_id;

  -- Hapus sesi lama agar Admin target langsung mendapat QR Code baru yang bersih
  IF p_user_id <> auth.uid() THEN
    DELETE FROM auth.sessions
    WHERE user_id = p_user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_reset_admin_mfa(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_reset_admin_mfa(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- F. RPC KHUSUS SUPER ADMIN: RESET MASSAL GOOGLE AUTHENTICATOR SEMUA PEGAWAI
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.superadmin_reset_all_pegawai_totp()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'super_admin' THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Super Admin yang dapat melakukan reset massal 2FA pegawai.';
  END IF;

  DELETE FROM public.pegawai_mfa;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_reset_all_pegawai_totp() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_reset_all_pegawai_totp() TO authenticated;

-- ----------------------------------------------------------------------------
-- G. VERIFIKASI HASIL OTOMATIS (TAMPIL DI OUTPUT SQL EDITOR)
-- ----------------------------------------------------------------------------
SELECT
  u.email,
  coalesce(u.raw_app_meta_data ->> 'role', 'admin') AS role_sijalur,
  (SELECT count(*) FROM auth.mfa_factors f WHERE f.user_id = u.id) AS jumlah_faktor_2fa
FROM auth.users u
ORDER BY role_sijalur DESC, u.email ASC;
