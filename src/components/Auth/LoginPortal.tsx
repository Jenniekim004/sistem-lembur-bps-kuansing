import { useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  KeyRound,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import { BPS_INFO } from '../../lib/constants'
import { normalizeNip } from '../../lib/overtime'
import { repository } from '../../lib/repository'
import { GlassSelect, type GlassSelectOption } from '../Common/GlassSelect'
import type { AdminUser, Pegawai } from '../../types'

interface LoginPortalProps {
  pegawaiList: Pegawai[]
  loadingPegawai: boolean
  loadError: string | null
  isLiveSupabase: boolean
  onRetryLoad: () => void
  onPegawaiLogin: (pegawai: Pegawai) => void
  onAdminLogin: (admin: AdminUser) => void
}

export function LoginPortal({
  pegawaiList,
  loadingPegawai,
  loadError,
  isLiveSupabase,
  onRetryLoad,
  onPegawaiLogin,
  onAdminLogin,
}: LoginPortalProps) {
  const [roleTab, setRoleTab] = useState<'pegawai' | 'admin'>('pegawai')
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false)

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
          aria-label={`Gerbang Masuk ${BPS_INFO.appName} — ${BPS_INFO.appFullName} ${BPS_INFO.satkerFull}`}
        >
          {/* Institutional Header with Official Web Logo */}
          <div className="flex flex-col items-center text-center">
            <div
              className="flex h-24 w-24 items-center justify-center rounded-3xl p-2 shadow-sm transition-transform duration-300 hover:scale-[1.03]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.94)',
                border: '1px solid rgba(45, 110, 196, 0.14)',
                boxShadow: '0 10px 24px rgba(45, 110, 196, 0.11)',
              }}
            >
              <img
                src={BPS_INFO.webLogoPath}
                alt="Logo Badan Pusat Statistik Kabupaten Kuantan Singingi"
                className="h-full w-full object-contain"
              />
            </div>

            <h1
              className="mt-4 text-2xl font-extrabold tracking-wide sm:text-[26px]"
              style={{ color: 'var(--ink-primary)' }}
            >
              {BPS_INFO.appName}
            </h1>
            <p
              className="mt-1 text-xs font-semibold leading-snug sm:text-[13px]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {BPS_INFO.appFullName}
            </p>
            <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              {BPS_INFO.satkerFull}
            </p>
          </div>

          {/* Segmented Role Switcher: Pegawai vs Admin (Smooth Sliding Glass Pill) */}
          <div
            className="relative mt-6 grid grid-cols-2 rounded-2xl p-1"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              border: '1px solid var(--separator)',
            }}
            role="tablist"
            aria-label="Pilih peran masuk"
          >
            {/* Animated Sliding Active Pill Indicator */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-xl"
              style={{
                backgroundColor: 'var(--surface-solid)',
                boxShadow:
                  '0 3px 12px rgba(18, 42, 76, 0.10), inset 0 1px 0 var(--card-specular-border)',
                transform:
                  roleTab === 'pegawai' ? 'translate3d(0%, 0, 0)' : 'translate3d(100%, 0, 0)',
                transition: 'transform 360ms cubic-bezier(0.22, 1.15, 0.36, 1)',
              }}
            />

            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'pegawai'}
              onClick={() => {
                if (roleTab !== 'pegawai') setHasSwitchedTab(true)
                setRoleTab('pegawai')
                setPegawaiError(null)
              }}
              className="relative z-10 flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-200"
              style={{
                color: roleTab === 'pegawai' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
              }}
            >
              <UserCheck
                className="h-4 w-4 transition-transform duration-300"
                style={{ transform: roleTab === 'pegawai' ? 'scale(1.08)' : 'scale(0.96)' }}
                aria-hidden="true"
              />
              <span>Pegawai</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'admin'}
              onClick={() => {
                if (roleTab !== 'admin') setHasSwitchedTab(true)
                setRoleTab('admin')
                setAdminError(null)
              }}
              className="relative z-10 flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-200"
              style={{
                color: roleTab === 'admin' ? 'var(--bps-blue)' : 'var(--ink-secondary)',
              }}
            >
              <ShieldCheck
                className="h-4 w-4 transition-transform duration-300"
                style={{ transform: roleTab === 'admin' ? 'scale(1.08)' : 'scale(0.96)' }}
                aria-hidden="true"
              />
              <span>Admin</span>
            </button>
          </div>

          {/* TAB 1: PEGAWAI LOGIN (Nama + NIP) */}
          {roleTab === 'pegawai' ? (
            <form
              key="form-pegawai"
              onSubmit={handlePegawaiSubmit}
              className={`mt-6 space-y-4 ${hasSwitchedTab ? 'animate-tab-from-left' : ''}`}
            >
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
            </form>
          ) : (
            /* TAB 2: ADMIN LOGIN (Supabase Auth) */
            <form
              key="form-admin"
              onSubmit={handleAdminSubmit}
              className="animate-tab-from-right mt-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="portal-admin-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Email Admin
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
                <span>{adminLoading ? 'Memverifikasi...' : 'Masuk sebagai Admin'}</span>
              </button>

              {!isLiveSupabase && (
                <div
                  className="rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--surface-secondary)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--separator)',
                  }}
                >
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
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  )
}
