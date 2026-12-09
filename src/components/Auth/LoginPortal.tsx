import { useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CloudOff,
  Database,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  SunMoon,
  UserCheck,
} from 'lucide-react'
import { BPS_INFO } from '../../lib/constants'
import { normalizeNip } from '../../lib/overtime'
import { repository } from '../../lib/repository'
import type { AutoThemeState } from '../../lib/theme'
import { GlassSelect, type GlassSelectOption } from '../Common/GlassSelect'
import type { AdminUser, Pegawai } from '../../types'

interface LoginPortalProps {
  pegawaiList: Pegawai[]
  loadingPegawai: boolean
  loadError: string | null
  isLiveSupabase: boolean
  theme: AutoThemeState
  onRetryLoad: () => void
  onPegawaiLogin: (pegawai: Pegawai) => void
  onAdminLogin: (admin: AdminUser) => void
}

export function LoginPortal({
  pegawaiList,
  loadingPegawai,
  loadError,
  isLiveSupabase,
  theme,
  onRetryLoad,
  onPegawaiLogin,
  onAdminLogin,
}: LoginPortalProps) {
  const [roleTab, setRoleTab] = useState<'pegawai' | 'admin'>('pegawai')

  // Employee login state
  const [selectedPegawaiId, setSelectedPegawaiId] = useState('')
  const [nipInput, setNipInput] = useState('')
  const [pegawaiError, setPegawaiError] = useState<string | null>(null)

  // Admin login state (never prepopulate password per Apple HIG)
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminError, setAdminError] = useState<string | null>(null)
  const [adminLoading, setAdminLoading] = useState(false)

  const selectedCandidate = useMemo(
    () => pegawaiList.find((p) => p.id === selectedPegawaiId) ?? null,
    [pegawaiList, selectedPegawaiId]
  )

  const pegawaiOptions: GlassSelectOption[] = useMemo(
    () =>
      pegawaiList.map((p) => ({
        value: p.id,
        label: p.nama,
        subtitle: `${p.jabatan} • NIP. ${p.nip}`,
        badge: p.status_kepegawaian,
        badgeTone: p.status_kepegawaian === 'PNS' ? 'violet' : 'amber',
        meta: `Gol. ${p.golongan}`,
        searchText: `${p.nama} ${p.nip} ${p.jabatan} ${p.golongan} ${p.status_kepegawaian}`,
      })),
    [pegawaiList]
  )

  const handlePegawaiSubmit = (e: FormEvent) => {
    e.preventDefault()
    setPegawaiError(null)
    const enteredNip = normalizeNip(nipInput)

    if (!enteredNip) {
      setPegawaiError('Masukkan NIP 18 digit Anda untuk masuk.')
      return
    }

    if (selectedCandidate) {
      if (normalizeNip(selectedCandidate.nip) === enteredNip) {
        onPegawaiLogin(selectedCandidate)
        return
      }
      setPegawaiError('NIP tidak cocok dengan pegawai yang dipilih. Periksa kembali angka NIP Anda.')
      return
    }

    // Allow direct login by NIP even if user skipped dropdown
    const matchedByNip = pegawaiList.find((p) => normalizeNip(p.nip) === enteredNip)
    if (matchedByNip) {
      onPegawaiLogin(matchedByNip)
      return
    }

    setPegawaiError('Pegawai dengan NIP tersebut tidak ditemukan di daftar master pegawai.')
  }

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setAdminError(null)
    setAdminLoading(true)
    try {
      const user = await repository.signInAdmin(adminEmail, adminPassword)
      onAdminLogin(user)
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Gagal masuk ke akun Admin.')
    } finally {
      setAdminLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center overflow-hidden px-4 py-6 sm:px-6 sm:py-8">
      {/* Living Soft Violet, White & Silver Ambient Orbs behind Liquid Glass */}
      <div className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="ambient-orb-1 absolute -left-24 -top-24 h-[380px] w-[380px] rounded-full blur-3xl" />
        <div className="ambient-orb-2 absolute -bottom-24 -right-24 h-[420px] w-[420px] rounded-full blur-3xl" />
        <div className="ambient-orb-3 absolute right-1/4 top-1/3 h-[280px] w-[280px] rounded-full blur-3xl" />
      </div>

      <div className="animate-portal-enter my-auto w-full max-w-md">
        {/* Main Floating Liquid Glass Portal Card */}
        <section
          className="liquid-glass-elevated rounded-3xl p-5 sm:p-7"
          aria-label="Gerbang Masuk Sistem Lembur BPS Kabupaten Kuantan Singingi"
        >
          {/* Institutional Header with Official Web Logo */}
          <div className="flex flex-col items-center text-center">
            <div
              className="flex h-24 w-24 items-center justify-center rounded-3xl p-2 shadow-sm transition-transform duration-300 hover:scale-[1.03]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.94)',
                border: '1px solid rgba(109, 74, 255, 0.14)',
                boxShadow: '0 10px 24px rgba(109, 74, 255, 0.12)',
              }}
            >
              <img
                src={BPS_INFO.webLogoPath}
                alt="Logo Badan Pusat Statistik Kabupaten Kuantan Singingi"
                className="h-full w-full object-contain"
              />
            </div>

            <h1
              className="mt-4 text-xl font-bold tracking-tight sm:text-2xl"
              style={{ color: 'var(--ink-primary)' }}
            >
              Sistem Lembur Otomatis
            </h1>
            <p className="mt-1 text-sm font-medium" style={{ color: 'var(--ink-secondary)' }}>
              {BPS_INFO.satkerFull}
            </p>
          </div>

          {/* Segmented Role Switcher: Pegawai vs Admin/TU */}
          <div
            className="mt-6 grid grid-cols-2 gap-1 rounded-2xl p-1"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              border: '1px solid var(--separator)',
            }}
            role="tablist"
            aria-label="Pilih peran masuk"
          >
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'pegawai'}
              onClick={() => {
                setRoleTab('pegawai')
                setPegawaiError(null)
              }}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all"
              style={{
                backgroundColor: roleTab === 'pegawai' ? 'var(--surface-solid)' : 'transparent',
                color: roleTab === 'pegawai' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                boxShadow:
                  roleTab === 'pegawai' ? '0 2px 8px rgba(15, 35, 70, 0.08)' : 'none',
              }}
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>Pegawai</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'admin'}
              onClick={() => {
                setRoleTab('admin')
                setAdminError(null)
              }}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all"
              style={{
                backgroundColor: roleTab === 'admin' ? 'var(--surface-solid)' : 'transparent',
                color: roleTab === 'admin' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                boxShadow: roleTab === 'admin' ? '0 2px 8px rgba(15, 35, 70, 0.08)' : 'none',
              }}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Admin / TU</span>
            </button>
          </div>

          {/* TAB 1: PEGAWAI LOGIN (Nama + NIP) */}
          {roleTab === 'pegawai' ? (
            <form onSubmit={handlePegawaiSubmit} className="mt-6 space-y-4">
              {isLiveSupabase && (loadError || (!loadingPegawai && pegawaiList.length === 0)) && (
                <div
                  className="rounded-xl p-3.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bps-orange-soft)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--bps-orange)',
                  }}
                  role="alert"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: 'var(--bps-orange)' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="font-semibold">
                        {loadError
                          ? 'Koneksi Tabel Supabase Perlu Izin SQL (GRANT & RLS)'
                          : 'Daftar Master Pegawai Supabase Masih Kosong'}
                      </p>
                      <p style={{ color: 'var(--ink-secondary)' }}>
                        {loadError
                          ? loadError
                          : 'Jalankan file supabase/seed-pegawai.sql di Supabase SQL Editor agar data pegawai muncul di dropdown.'}
                      </p>
                      <button
                        type="button"
                        onClick={onRetryLoad}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--surface-solid)',
                          color: 'var(--bps-blue)',
                          border: '1px solid var(--separator-strong)',
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Muat Ulang Data Supabase</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-pegawai-select"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Nama Pegawai
                </label>
                <GlassSelect
                  id="login-pegawai-select"
                  value={selectedPegawaiId}
                  options={pegawaiOptions}
                  searchable
                  showInitials
                  disabled={loadingPegawai}
                  placeholder={
                    loadingPegawai
                      ? 'Memuat daftar pegawai...'
                      : 'Pilih nama Anda (atau langsung ketik NIP)'
                  }
                  searchPlaceholder="Ketik nama, jabatan, atau NIP..."
                  emptyText="Pegawai tidak ditemukan."
                  ariaLabel="Pilih nama pegawai"
                  onChange={(val) => {
                    setSelectedPegawaiId(val)
                    setPegawaiError(null)
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="login-pegawai-nip"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Verifikasi NIP (18 Digit)
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-tertiary)' }}
                    aria-hidden="true"
                  />
                  <input
                    id="login-pegawai-nip"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={nipInput}
                    onChange={(e) => {
                      setNipInput(e.target.value)
                      setPegawaiError(null)
                    }}
                    placeholder="Contoh: 19910410 201410 2 001"
                    className="input-hig font-mono-tabular pl-10"
                    required
                  />
                </div>
                {selectedCandidate && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span style={{ color: 'var(--ink-tertiary)' }}>
                      Lupa NIP?{' '}
                      <code
                        className="font-mono-tabular font-semibold"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {selectedCandidate.nip}
                      </code>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNipInput(selectedCandidate.nip)
                        setPegawaiError(null)
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors"
                      style={{
                        backgroundColor: 'var(--bps-blue-soft)',
                        color: 'var(--bps-blue)',
                      }}
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Isi Otomatis
                    </button>
                  </div>
                )}
              </div>

              {pegawaiError && (
                <div
                  className="rounded-xl px-3.5 py-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
                  role="alert"
                >
                  {pegawaiError}
                </div>
              )}

              <button
                type="submit"
                disabled={loadingPegawai || nipInput.trim().length < 8}
                className="btn-prominent w-full"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Masuk sebagai Pegawai</span>
              </button>

              <p className="text-center text-xs leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
                Akses Absensi Lembur, Laporan Hasil Lembur (PDF &amp; Excel), Arsip, dan Form
                Permintaan Lembur.
              </p>
            </form>
          ) : (
            /* TAB 2: ADMIN / TU LOGIN (Supabase Auth) */
            <form onSubmit={handleAdminSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="portal-admin-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Email Admin / Tata Usaha
                </label>
                <input
                  id="portal-admin-email"
                  type="email"
                  autoComplete="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@bpskuansing.go.id"
                  className="input-hig"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="portal-admin-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-tertiary)' }}
                    aria-hidden="true"
                  />
                  <input
                    id="portal-admin-password"
                    type="password"
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="input-hig pl-10"
                    required
                  />
                </div>
              </div>

              {adminError && (
                <div
                  className="rounded-xl px-3.5 py-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
                  role="alert"
                >
                  {adminError}
                </div>
              )}

              <button type="submit" disabled={adminLoading} className="btn-prominent w-full">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{adminLoading ? 'Memverifikasi...' : 'Masuk sebagai Admin / TU'}</span>
              </button>

              <div
                className="rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--separator)',
                }}
              >
                {isLiveSupabase ? (
                  <span>
                    Login <strong>Kasubbag Umum / Admin TU</strong> menggunakan akun terdaftar di{' '}
                    <strong>Supabase Authentication &rarr; Users</strong> untuk persetujuan SPKL,
                    Master Pegawai, dan Generator SPTPL.
                  </span>
                ) : (
                  <span>
                    <strong>Mode Demo Lokal:</strong> email{' '}
                    <code className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      admin@bpskuansing.go.id
                    </code>{' '}
                    &bull; sandi{' '}
                    <code className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      admin123
                    </code>
                  </span>
                )}
              </div>
            </form>
          )}
        </section>

        {/* Subtle Connection Status & Auto Day/Night Theme Pills underneath */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span
            className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{
              color: isLiveSupabase ? 'var(--bps-green)' : 'var(--bps-orange)',
            }}
          >
            {isLiveSupabase ? (
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isLiveSupabase
                ? 'Terhubung ke Supabase Produksi'
                : 'Mode Demo Lokal — Hubungkan Supabase di .env'}
            </span>
          </span>

          <button
            type="button"
            onClick={theme.cyclePreference}
            title={theme.tooltip}
            aria-label={theme.tooltip}
            className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity duration-200 hover:opacity-90"
            style={{ color: 'var(--ink-primary)' }}
          >
            {theme.preference === 'auto' ? (
              <SunMoon className="h-3.5 w-3.5" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
            ) : theme.resolved === 'dark' ? (
              <Moon className="h-3.5 w-3.5" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5" style={{ color: 'var(--bps-orange)' }} aria-hidden="true" />
            )}
            <span>{theme.shortLabel}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
