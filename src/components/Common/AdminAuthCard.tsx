import { useState, type FormEvent } from 'react'
import { Lock, LogIn, ShieldCheck } from 'lucide-react'
import { repository } from '../../lib/repository'
import type { AdminUser } from '../../types'

interface AdminAuthCardProps {
  title: string
  description: string
  isLiveSupabase: boolean
  onAuthenticated: (user: AdminUser) => void
}

export function AdminAuthCard({
  title,
  description,
  isLiveSupabase,
  onAuthenticated,
}: AdminAuthCardProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const user = await repository.signInAdmin(email, password)
      onAuthenticated(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun Admin.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <section className="surface-card rounded-2xl p-6 sm:p-7">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
          >
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
            {title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {description}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Email Admin / Tata Usaha
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@bpskuansing.go.id"
              className="input-hig"
              required
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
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
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="input-hig pl-10"
                required
              />
            </div>
          </div>

          {error && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
              role="alert"
            >
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-prominent w-full">
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'Memverifikasi...' : 'Masuk Admin'}</span>
          </button>
        </form>

        <div
          className="mt-5 rounded-xl px-3.5 py-3 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--surface-secondary)',
            color: 'var(--ink-secondary)',
            border: '1px solid var(--separator)',
          }}
        >
          {isLiveSupabase ? (
            <p>
              Autentikasi menggunakan <strong>Supabase Auth</strong>. Pastikan akun admin sudah
              terdaftar pada menu Authentication &rarr; Users di dashboard Supabase Anda.
            </p>
          ) : (
            <p>
              <strong>Mode Demo Lokal aktif:</strong> gunakan email{' '}
              <code className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                admin@bpskuansing.go.id
              </code>{' '}
              dan sandi{' '}
              <code className="font-mono-tabular font-semibold" style={{ color: 'var(--ink-primary)' }}>
                admin123
              </code>{' '}
              untuk menguji fitur Admin &amp; SPTPL.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
