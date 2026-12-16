'use client'

import { useState, type ReactNode } from 'react'
import {
  CalendarCheck2,
  Clock,
  FolderArchive,
  FilePlus2,
  ShieldCheck,
  FileSpreadsheet,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  UserCheck,
  Sun,
  Moon,
  SunMoon,
} from 'lucide-react'
import { BPS_INFO } from '@shared/constants'
import type { AutoThemeState } from '@frontend/hooks/useAutoTheme'
import type { AdminUser, NavTabId, Pegawai } from '@shared/types'

interface NavItem {
  id: NavTabId
  label: string
  shortLabel: string
  subtitle: string
  group: 'pegawai' | 'admin'
  icon: typeof Clock
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'absensi',
    label: 'Absensi & Laporan',
    shortLabel: 'Absensi',
    subtitle: 'Absen datang/pulang, hitung jam otomatis, dan dokumentasi lembur',
    group: 'pegawai',
    icon: Clock,
  },
  {
    id: 'arsip',
    label: 'Arsip Laporan',
    shortLabel: 'Arsip',
    subtitle: 'Arsip laporan hasil lembur pegawai — Cetak PDF & Ekspor Excel (.xlsx)',
    group: 'pegawai',
    icon: FolderArchive,
  },
  {
    id: 'permintaan',
    label: 'Permintaan Lembur',
    shortLabel: 'Pengajuan',
    subtitle: 'Form permintaan lembur Ketua Tim / Kasubbag & cetak PDF format resmi',
    group: 'pegawai',
    icon: FilePlus2,
  },
  {
    id: 'rekap',
    label: 'Rekap Ceklis',
    shortLabel: 'Rekap',
    subtitle: 'Rekap ceklis hari & jam lembur pegawai sesuai kalender hari libur',
    group: 'pegawai',
    icon: CalendarCheck2,
  },
  {
    id: 'admin',
    label: 'Admin & SPKL',
    shortLabel: 'Admin',
    subtitle: 'Persetujuan permintaan lembur, nomor surat manual, dan cetak SPKL',
    group: 'admin',
    icon: ShieldCheck,
  },
  {
    id: 'sptpl',
    label: 'Generator SPTPL',
    shortLabel: 'SPTPL',
    subtitle: 'Rekap otomatis SPTPL PNS & PPPK per tanggal lembur dan arsip',
    group: 'admin',
    icon: FileSpreadsheet,
  },
]

interface AppShellProps {
  activeTab: NavTabId
  onSelectTab: (tab: NavTabId) => void
  pendingCount: number
  loggedInPegawai: Pegawai | null
  adminUser: AdminUser | null
  theme: AutoThemeState
  onSignOut: () => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  onSelectTab,
  pendingCount,
  loggedInPegawai,
  adminUser,
  theme,
  onSignOut,
  children,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const isAdmin = Boolean(adminUser)
  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0]
  const pegawaiNavs = NAV_ITEMS.filter((i) => i.group === 'pegawai')
  const adminNavs = NAV_ITEMS.filter((i) => i.group === 'admin')
  const visibleMobileNavs = isAdmin ? NAV_ITEMS : pegawaiNavs

  const activeUserLabel = adminUser
    ? `${adminUser.isSuperAdmin ? 'Super Admin' : 'Admin'} • ${adminUser.email}`
    : loggedInPegawai
      ? loggedInPegawai.nama
      : 'Tamu'

  return (
    <div id="app-shell" className="relative min-h-dvh w-full">
      {/* Living Soft Violet, White & Silver Ambient Orbs behind Liquid Glass */}
      <div className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="ambient-orb-1 absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full blur-3xl" />
        <div className="ambient-orb-2 absolute -bottom-24 -right-24 h-[460px] w-[460px] rounded-full blur-3xl" />
        <div className="ambient-orb-3 absolute right-1/3 top-1/4 h-[320px] w-[320px] rounded-full blur-3xl" />
      </div>

      {/* Desktop Collapsible Floating Liquid Glass Sidebar */}
      <aside
        aria-label="Navigasi utama"
        className={`no-print fixed bottom-3 left-3 top-3 z-30 hidden transition-all duration-300 ease-out lg:flex lg:flex-col ${
          sidebarOpen
            ? 'w-64 translate-x-0 opacity-100'
            : 'pointer-events-none w-64 -translate-x-72 opacity-0'
        }`}
      >
        <div className="liquid-glass flex h-full flex-col rounded-3xl p-3.5">
          {/* Brand Header with Official Web Logo */}
          <div
            className="flex flex-col items-center px-2 pb-3.5 pt-1 text-center"
            style={{ borderBottom: '1px solid var(--separator)' }}
          >
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl p-1.5 shadow-sm"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.94)',
                border: '1px solid rgba(15, 23, 42, 0.08)',
              }}
            >
              <img
                src={BPS_INFO.webLogoPath}
                alt="Logo BPS Kabupaten Kuantan Singingi"
                className="h-full w-full object-contain"
              />
            </div>
            <p
              className="mt-2.5 text-base font-extrabold tracking-wide"
              style={{ color: 'var(--ink-primary)' }}
            >
              {BPS_INFO.appName}
            </p>
            <p
              className="mt-0.5 text-[11px] font-medium leading-snug"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {BPS_INFO.appFullName}
            </p>
          </div>

          {/* 2-level Sidebar Hierarchy */}
          <nav className="mt-4 flex-1 space-y-5 overflow-y-auto px-0.5">
            <div>
              <p
                className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ink-tertiary)' }}
              >
                Layanan Pegawai
              </p>
              <ul className="space-y-1">
                {pegawaiNavs.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === activeTab
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className="nav-item-btn flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-medium"
                        style={{
                          backgroundColor: isActive ? 'var(--surface-selected)' : 'transparent',
                          color: isActive ? 'var(--bps-blue)' : 'var(--ink-primary)',
                        }}
                      >
                        <Icon
                          className="h-[18px] w-[18px] shrink-0"
                          strokeWidth={isActive ? 2.25 : 1.85}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">{item.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>

            {isAdmin && (
              <div>
                <p
                  className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-tertiary)' }}
                >
                  Admin
                </p>
                <ul className="space-y-1">
                  {adminNavs.map((item) => {
                    const Icon = item.icon
                    const isActive = item.id === activeTab
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectTab(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className="nav-item-btn flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-medium"
                          style={{
                            backgroundColor: isActive ? 'var(--surface-selected)' : 'transparent',
                            color: isActive ? 'var(--bps-blue)' : 'var(--ink-primary)',
                          }}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className="h-[18px] w-[18px] shrink-0"
                              strokeWidth={isActive ? 2.25 : 1.85}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.id === 'admin' && pendingCount > 0 && (
                            <span
                              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white"
                              style={{ backgroundColor: 'var(--bps-red)' }}
                              aria-label={`${pendingCount} permintaan menunggu persetujuan`}
                            >
                              {pendingCount}
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </nav>
        </div>
      </aside>

      {/* Main Content Container */}
      <div
        className={`flex min-h-dvh flex-col transition-all duration-300 ease-out ${
          sidebarOpen ? 'lg:pl-[17.5rem]' : 'lg:pl-0'
        }`}
      >
        <div
          className="no-print scroll-edge-top pointer-events-none fixed left-0 right-0 top-0 z-10 h-16"
          aria-hidden="true"
        />

        {/* Floating Liquid Glass Top Toolbar */}
        <header className="app-topbar no-print sticky top-0 z-20 px-2.5 pt-[max(0.6rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3 lg:px-6">
          <div className="liquid-glass mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label={sidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors lg:flex"
                style={{
                  color: 'var(--ink-primary)',
                  backgroundColor: 'var(--surface-hover)',
                }}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-[18px] w-[18px]" />
                ) : (
                  <PanelLeftOpen className="h-[18px] w-[18px]" />
                )}
              </button>

              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl p-1 sm:h-10 sm:w-10 lg:hidden"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.94)',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                }}
              >
                <img
                  src={BPS_INFO.webLogoPath}
                  alt="Logo BPS Kabupaten Kuantan Singingi"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="min-w-0">
                <h1
                  className="truncate text-[15px] font-bold tracking-tight sm:text-lg"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {currentNav.label}
                </h1>
                <p
                  className="truncate text-[11px] font-medium md:hidden"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {activeUserLabel}
                </p>
                <p
                  className="hidden truncate text-xs md:block"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {currentNav.subtitle}
                </p>
              </div>
            </div>

            {/* Active Session Pill + Theme Toggle + Logout */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span
                className="hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold md:inline-flex"
                style={{
                  backgroundColor: 'var(--surface-secondary)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--separator)',
                }}
                title={activeUserLabel}
              >
                {adminUser ? (
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: adminUser.isSuperAdmin ? 'var(--bps-orange)' : 'var(--bps-blue)',
                    }}
                  />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--bps-green)' }} />
                )}
                <span className="max-w-[160px] truncate">{activeUserLabel}</span>
              </span>

              <button
                type="button"
                onClick={theme.cyclePreference}
                title={theme.tooltip}
                aria-label={theme.tooltip}
                className="btn-icon-accent inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface-solid)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--separator-strong)',
                }}
              >
                {theme.preference === 'auto' ? (
                  <SunMoon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
                ) : theme.resolved === 'dark' ? (
                  <Moon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" style={{ color: 'var(--bps-orange)' }} aria-hidden="true" />
                )}
                <span className="hidden 2xl:inline">{theme.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                title="Keluar dari akun aktif"
                aria-label="Keluar dari akun aktif"
                className="btn-icon-accent inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface-solid)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--separator-strong)',
                }}
              >
                <LogOut className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="pb-safe-tab mx-auto w-full max-w-6xl flex-1 px-2.5 pt-3.5 sm:px-5 sm:pt-4 lg:px-6 lg:pt-5">
          <div key={activeTab} className="animate-view-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Tab Bar */}
      <div
        className="no-print scroll-edge-bottom pointer-events-none fixed bottom-0 left-0 right-0 z-20 h-24 lg:hidden"
        aria-hidden="true"
      />
      <nav
        aria-label="Navigasi bawah"
        className="no-print fixed bottom-0 left-0 right-0 z-30 pb-[max(0.6rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] lg:hidden"
      >
        <div
          className={`liquid-glass mx-auto grid max-w-lg gap-0.5 rounded-[24px] p-1 ${
            isAdmin ? 'grid-cols-6' : 'grid-cols-4'
          }`}
        >
          {visibleMobileNavs.map((item) => {
            const Icon = item.icon
            const isActive = item.id === activeTab
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="nav-tab-btn relative flex min-h-[50px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[18px] px-0.5 py-1.5"
                style={{
                  backgroundColor: isActive ? 'var(--surface-selected)' : 'transparent',
                  color: isActive ? 'var(--bps-blue)' : 'var(--ink-secondary)',
                }}
              >
                <span className="relative">
                  <Icon
                    className={isAdmin ? 'h-[18px] w-[18px]' : 'h-[19px] w-[19px]'}
                    strokeWidth={isActive ? 2.3 : 1.8}
                    aria-hidden="true"
                  />
                  {item.id === 'admin' && pendingCount > 0 && (
                    <span
                      className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                      style={{ backgroundColor: 'var(--bps-red)' }}
                    >
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span
                  className={`w-full truncate text-center font-semibold leading-tight ${
                    isAdmin ? 'text-[9.5px] sm:text-[11px]' : 'text-[10px] sm:text-[11px]'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
