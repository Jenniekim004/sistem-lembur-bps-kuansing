'use client'

import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { formatSecretForDisplay, TOTP_PERIOD_SECONDS } from '@backend/services/totp'
import { OtpCodeInput } from './OtpCodeInput'

interface TotpChallengeCardProps {
  mode: 'enroll' | 'verify'
  roleLabel: 'PNS' | 'PPPK' | 'Pegawai' | 'Admin'
  accountTitle: string
  accountSubtitle?: string
  qrCodeDataUrl?: string
  secret?: string
  code: string
  onCodeChange: (code: string) => void
  onSubmitCode: (code: string) => void
  onBack: () => void
  loading: boolean
  error: string | null
  errorShakeKey: number
}

/**
 * Step 2 Google Authenticator panel (both First-Time QR Setup & Routine 6-Digit Verification)
 * with live 30-second TOTP countdown indicator and copyable manual secret key fallback.
 */
export function TotpChallengeCard({
  mode,
  roleLabel,
  accountTitle,
  accountSubtitle,
  qrCodeDataUrl,
  secret,
  code,
  onCodeChange,
  onSubmitCode,
  onBack,
  loading,
  error,
  errorShakeKey,
}: TotpChallengeCardProps) {
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [showManualKey, setShowManualKey] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const nowSec = Math.floor(Date.now() / 1000)
    return TOTP_PERIOD_SECONDS - (nowSec % TOTP_PERIOD_SECONDS)
  })

  useEffect(() => {
    const tick = () => {
      const nowSec = Math.floor(Date.now() / 1000)
      setSecondsLeft(TOTP_PERIOD_SECONDS - (nowSec % TOTP_PERIOD_SECONDS))
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])

  const handleCopySecret = async () => {
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret.replace(/\s+/g, ''))
      setCopiedSecret(true)
      window.setTimeout(() => setCopiedSecret(false), 2200)
    } catch {
      // Clipboard blocked on insecure context
    }
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (code.replace(/\D/g, '').length === 6 && !loading) {
      onSubmitCode(code)
    }
  }

  const progressPct = Math.max(4, Math.min(100, (secondsLeft / TOTP_PERIOD_SECONDS) * 100))

  return (
    <form
      onSubmit={handleFormSubmit}
      className="animate-tab-from-right mt-5 space-y-4"
      aria-label="Verifikasi Google Authenticator"
    >
      {/* Top Back Button & Identity Pill */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--surface-hover)]"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali</span>
        </button>

        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{
            backgroundColor:
              roleLabel === 'PPPK' ? 'var(--bps-orange-soft)' : 'var(--bps-blue-soft)',
            color: roleLabel === 'PPPK' ? 'var(--bps-orange)' : 'var(--bps-blue)',
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>2FA {roleLabel}</span>
        </span>
      </div>

      {/* Verified Step-1 User Identity Summary */}
      <div
        className="rounded-2xl px-3.5 py-2.5"
        style={{
          backgroundColor: 'var(--surface-secondary)',
          border: '1px solid var(--separator)',
        }}
      >
        <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
          {accountTitle}
        </p>
        {accountSubtitle && (
          <p
            className="font-mono-tabular truncate text-[11px]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            {accountSubtitle}
          </p>
        )}
      </div>

      {/* Mode A: First-Time Enrollment (Scan QR Code) */}
      {mode === 'enroll' ? (
        <div
          className="space-y-3 rounded-2xl p-4"
          style={{
            backgroundColor: 'var(--surface-secondary)',
            border: '1px solid var(--separator)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold" style={{ color: 'var(--ink-primary)' }}>
                Aktivasi Google Authenticator (Sekali Saja)
              </p>
              <ol
                className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] leading-relaxed"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <li>
                  Buka aplikasi <strong>Google Authenticator</strong> di HP Anda.
                </li>
                <li>
                  Ketuk tanda <strong>+</strong> &rarr; <strong>Pindai kode QR</strong> di bawah.
                </li>
                <li>Masukkan kode 6 digit yang muncul untuk menyelesaikan aktivasi.</li>
              </ol>
            </div>
          </div>

          {qrCodeDataUrl && (
            <div className="flex flex-col items-center pt-1">
              <div
                className="rounded-2xl bg-white p-2.5 shadow-sm"
                style={{ border: '1px solid rgba(15, 27, 46, 0.12)' }}
              >
                <img
                  src={qrCodeDataUrl}
                  alt="QR Code Google Authenticator SIJALUR"
                  className="h-44 w-44 object-contain sm:h-48 sm:w-48"
                />
              </div>
            </div>
          )}

          {secret && (
            <div className="pt-0.5 text-center">
              <button
                type="button"
                onClick={() => setShowManualKey((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold underline-offset-2 hover:underline"
                style={{ color: 'var(--bps-blue)' }}
              >
                <KeyRound className="h-3 w-3" aria-hidden="true" />
                <span>
                  {showManualKey
                    ? 'Sembunyikan kunci manual'
                    : 'Tidak bisa scan QR? Masukkan kunci manual'}
                </span>
              </button>

              {showManualKey && (
                <div
                  className="mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left"
                  style={{
                    backgroundColor: 'var(--surface-solid)',
                    border: '1px solid var(--separator-strong)',
                  }}
                >
                  <code
                    className="font-mono-tabular break-all text-[11px] font-semibold tracking-wider"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {formatSecretForDisplay(secret)}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      backgroundColor: copiedSecret
                        ? 'var(--bps-green-soft)'
                        : 'var(--bps-blue-soft)',
                      color: copiedSecret ? 'var(--bps-green)' : 'var(--bps-blue)',
                    }}
                  >
                    {copiedSecret ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Mode B: Routine 6-Digit Verification */
        <div className="text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
          >
            <Smartphone className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
            Verifikasi Google Authenticator
          </h2>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            Buka aplikasi <strong>Google Authenticator</strong> di HP Anda, lalu masukkan kode 6
            digit untuk <strong>SIJALUR BPS Kuansing</strong>.
          </p>
        </div>
      )}

      {/* 6-Digit OTP Input Boxes */}
      <div className="space-y-2.5 pt-1">
        <OtpCodeInput
          value={code}
          onChange={onCodeChange}
          onComplete={(completedCode) => {
            if (!loading) onSubmitCode(completedCode)
          }}
          disabled={loading}
          hasError={Boolean(error)}
          shakeKey={errorShakeKey}
          autoFocus
        />

        {/* Subtle 30s TOTP Countdown Bar */}
        <div className="mx-auto flex max-w-[260px] items-center gap-2.5 pt-0.5">
          <div
            className="h-1 flex-1 overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--surface-secondary)' }}
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full transition-all duration-700 ease-linear"
              style={{
                width: `${progressPct}%`,
                backgroundColor: secondsLeft <= 5 ? 'var(--bps-orange)' : 'var(--bps-blue)',
              }}
            />
          </div>
          <span
            className="font-mono-tabular w-12 text-right text-[11px] font-medium"
            style={{ color: secondsLeft <= 5 ? 'var(--bps-orange)' : 'var(--ink-tertiary)' }}
          >
            {secondsLeft} dtk
          </span>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl px-3.5 py-2.5 text-xs font-medium leading-relaxed"
          style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
          role="alert"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || code.replace(/\D/g, '').length !== 6}
        className="btn-prominent w-full"
      >
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        <span>
          {loading
            ? 'Memverifikasi Kode...'
            : mode === 'enroll'
              ? 'Aktifkan & Masuk SIJALUR'
              : 'Verifikasi & Masuk'}
        </span>
      </button>

      {mode === 'verify' && (
        <p className="text-center text-[11px] leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
          {roleLabel !== 'Admin'
            ? 'Ganti HP atau aplikasi terhapus? Hubungi Admin untuk mereset Google Authenticator Anda.'
            : 'Pastikan jam & tanggal HP diatur otomatis agar kode 6 digit selalu sinkron.'}
        </p>
      )}
    </form>
  )
}
