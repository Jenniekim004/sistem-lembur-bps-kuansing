'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoginPortal } from '@frontend/components/Auth/LoginPortal'
import { SplashScreen } from '@frontend/components/Common/SplashScreen'
import { AppShell } from '@frontend/components/Layout/AppShell'
import { ToastBanner } from '@frontend/components/Layout/ToastBanner'
import { resolveKepalaBps } from '@shared/constants'
import { repository } from '@backend/services/repository'
import { supabase } from '@backend/config/supabase'
import { useAutoTheme } from '@frontend/hooks/useAutoTheme'
import { AttendanceModule } from '@frontend/modules/AttendanceModule'
import { ArchiveModule } from '@frontend/modules/ArchiveModule'
import { RequestModule } from '@frontend/modules/RequestModule'
import { RekapCeklisModule } from '@frontend/modules/RekapCeklisModule'
import { AdminSpklModule } from '@frontend/modules/AdminSpklModule'
import { SptplModule } from '@frontend/modules/SptplModule'
import type {
  AdminMfaChallengeState,
  AdminUser,
  LaporanLembur,
  NavTabId,
  Pegawai,
  PermintaanLembur,
  SptplArsip,
  ToastMessage,
} from '@shared/types'

const PEGAWAI_SESSION_KEY = 'bps_lembur_logged_in_pegawai_id'

export function SijalurApp() {
  const [activeTab, setActiveTab] = useState<NavTabId>('absensi')
  const [pegawaiList, setPegawaiList] = useState<Pegawai[]>([])
  const [permintaanList, setPermintaanList] = useState<PermintaanLembur[]>([])
  const [laporanList, setLaporanList] = useState<LaporanLembur[]>([])
  const [sptplList, setSptplList] = useState<SptplArsip[]>([])
  const [loggedInPegawai, setLoggedInPegawai] = useState<Pegawai | null>(null)
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null)
  const [pendingAdminMfa, setPendingAdminMfa] = useState<AdminMfaChallengeState | null>(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [showSplash, setShowSplash] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const theme = useAutoTheme()
  const isLiveSupabase = repository.isLiveSupabase()

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => {
      const target = prev.find((t) => t.id === id)
      if (!target || target.exiting) return prev
      return prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    })
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 480)
  }, [])

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((prev) => [...prev.slice(-2), { id, type, title, description, exiting: false }])
      window.setTimeout(() => {
        dismissToast(id)
      }, 4200)
    },
    [dismissToast]
  )

  const refreshAllData = useCallback(async () => {
    setLoadError(null)
    try {
      const [pegawai, permintaan, laporan, sptpl] = await Promise.all([
        repository.listPegawai(),
        repository.listPermintaanLembur(),
        repository.listLaporanLembur(),
        repository.listSptplArsip(),
      ])
      setPegawaiList(pegawai)
      setPermintaanList(permintaan)
      setLaporanList(laporan)
      setSptplList(sptpl)

      try {
        const savedPegawaiId = sessionStorage.getItem(PEGAWAI_SESSION_KEY)
        if (savedPegawaiId) {
          const matched = pegawai.find((p) => p.id === savedPegawaiId) ?? null
          setLoggedInPegawai(matched)
          if (!matched) {
            sessionStorage.removeItem(PEGAWAI_SESSION_KEY)
            sessionStorage.removeItem('bps_lembur_verified_pegawai_id')
          }
        }
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Periksa koneksi Supabase dan skema tabel.'
      setLoadError(msg)
      notify('error', 'Gagal Memuat Data Supabase', msg)
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    void Promise.all([
      refreshAllData(),
      repository.getAdminSessionStatus().then((status) => {
        setAdminUser(status.verifiedAdmin)
        setPendingAdminMfa(status.pendingMfa)
      }),
    ]).finally(() => {
      setSessionReady(true)
    })

    const sb = supabase
    if (!sb) return
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setAdminUser(null)
        setPendingAdminMfa(null)
        return
      }
      const isSuperAdmin = session.user.app_metadata?.role === 'super_admin'
      if (isSuperAdmin) {
        setAdminUser({
          id: session.user.id,
          email: session.user.email ?? 'superadmin@bpskuansing.go.id',
          isSuperAdmin: true,
        })
        setPendingAdminMfa(null)
        return
      }
      // Enforce AAL2 (Google Authenticator verified) before entering AppShell for regular Admin;
      // do not re-enroll here so LoginPortal's active QR setup is never disrupted.
      void sb.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data: aalData }) => {
        if (aalData?.currentLevel === 'aal2') {
          setAdminUser({
            id: session.user.id,
            email: session.user.email ?? 'admin@bpskuansing.go.id',
            isSuperAdmin: false,
          })
          setPendingAdminMfa(null)
        } else {
          setAdminUser(null)
        }
      })
    })
    return () => subscription.unsubscribe()
  }, [refreshAllData])

  const handlePegawaiLogin = (pegawai: Pegawai, newlyEnrolledMfa = false) => {
    setLoggedInPegawai(pegawai)
    try {
      sessionStorage.setItem(PEGAWAI_SESSION_KEY, pegawai.id)
    } catch {
      // ignore
    }
    setActiveTab('absensi')
    notify(
      'success',
      newlyEnrolledMfa
        ? `Google Authenticator Aktif • Selamat datang, ${pegawai.nama}`
        : `Selamat datang, ${pegawai.nama}`,
      `${pegawai.status_kepegawaian} • Gol. ${pegawai.golongan} • ${pegawai.jabatan}`
    )
  }

  const handleAdminLogin = (user: AdminUser, newlyEnrolledMfa = false) => {
    setAdminUser(user)
    setPendingAdminMfa(null)
    setActiveTab('admin')
    notify(
      'success',
      user.isSuperAdmin
        ? 'Berhasil Masuk sebagai Super Admin'
        : newlyEnrolledMfa
          ? 'Google Authenticator Admin Aktif'
          : 'Berhasil Masuk sebagai Admin',
      user.email
    )
  }

  const handleSignOutAll = async () => {
    if (adminUser || pendingAdminMfa) {
      await repository.signOutAdmin()
    }
    setAdminUser(null)
    setPendingAdminMfa(null)
    setLoggedInPegawai(null)
    try {
      sessionStorage.removeItem(PEGAWAI_SESSION_KEY)
      sessionStorage.removeItem('bps_lembur_verified_pegawai_id')
    } catch {
      // ignore
    }
    setActiveTab('absensi')
    notify('info', 'Anda telah keluar', 'Silakan masuk kembali untuk mengakses aplikasi.')
  }

  const isAuthenticated = Boolean(loggedInPegawai || adminUser)
  const isAdmin = Boolean(adminUser)
  const pendingCount = permintaanList.filter((p) => p.status === 'menunggu').length
  const kepalaBps = useMemo(() => resolveKepalaBps(pegawaiList), [pegawaiList])

  // Prevent regular Pegawai from landing on Admin-only tabs
  useEffect(() => {
    if (!isAdmin && (activeTab === 'admin' || activeTab === 'sptpl')) {
      setActiveTab('absensi')
    }
  }, [isAdmin, activeTab])

  const handleSplashDone = useCallback(() => {
    setShowSplash(false)
  }, [])

  return (
    <>
      {showSplash && <SplashScreen ready={sessionReady} onDone={handleSplashDone} />}

      {sessionReady && !isAuthenticated && (
        <LoginPortal
          pegawaiList={pegawaiList}
          loadingPegawai={loading}
          loadError={loadError}
          isLiveSupabase={isLiveSupabase}
          initialPendingAdminMfa={pendingAdminMfa}
          onCancelPendingAdminMfa={() => setPendingAdminMfa(null)}
          onRetryLoad={() => void refreshAllData()}
          onPegawaiLogin={handlePegawaiLogin}
          onAdminLogin={handleAdminLogin}
        />
      )}

      {sessionReady && isAuthenticated && (
        <AppShell
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          pendingCount={pendingCount}
          loggedInPegawai={loggedInPegawai}
          adminUser={adminUser}
          theme={theme}
          onSignOut={handleSignOutAll}
        >
          {activeTab === 'absensi' && (
            <AttendanceModule
              loggedInPegawai={loggedInPegawai}
              pegawaiList={pegawaiList}
              laporanList={laporanList}
              kepalaBps={kepalaBps}
              isLiveSupabase={isLiveSupabase}
              isAdmin={isAdmin}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'arsip' && (
            <ArchiveModule
              laporanList={laporanList}
              kepalaBps={kepalaBps}
              loading={loading}
              loggedInPegawai={loggedInPegawai}
              isLiveSupabase={isLiveSupabase}
              isAdmin={isAdmin}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'permintaan' && (
            <RequestModule
              pegawaiList={pegawaiList}
              permintaanList={permintaanList}
              kepalaBps={kepalaBps}
              isAdmin={isAdmin}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'rekap' && (
            <RekapCeklisModule
              pegawaiList={pegawaiList}
              laporanList={laporanList}
              loggedInPegawai={loggedInPegawai}
              isAdmin={isAdmin}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminSpklModule
              adminUser={adminUser}
              isLiveSupabase={isLiveSupabase}
              pegawaiList={pegawaiList}
              permintaanList={permintaanList}
              kepalaBps={kepalaBps}
              onAuthenticated={(user) => {
                setAdminUser(user)
                notify('success', 'Berhasil Masuk sebagai Admin', user.email)
              }}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'sptpl' && isAdmin && (
            <SptplModule
              adminUser={adminUser}
              isLiveSupabase={isLiveSupabase}
              laporanList={laporanList}
              sptplList={sptplList}
              kepalaBps={kepalaBps}
              onAuthenticated={(user) => {
                setAdminUser(user)
                notify('success', 'Berhasil Masuk sebagai Admin', user.email)
              }}
              onRefresh={refreshAllData}
              onNotify={notify}
            />
          )}
        </AppShell>
      )}

      <ToastBanner toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}
