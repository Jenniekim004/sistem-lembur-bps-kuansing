import { CheckCircle2, Clock, XCircle, Activity } from 'lucide-react'
import type { LaporanStatus, PermintaanStatus, StatusKepegawaian } from '@shared/types'

export function PermintaanStatusBadge({ status }: { status: PermintaanStatus }) {
  if (status === 'disetujui') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{ backgroundColor: 'var(--bps-green-soft)', color: 'var(--bps-green)' }}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Disetujui</span>
      </span>
    )
  }
  if (status === 'ditolak') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{ backgroundColor: 'var(--bps-red-soft)', color: 'var(--bps-red)' }}
      >
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Ditolak</span>
      </span>
    )
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ backgroundColor: 'var(--bps-orange-soft)', color: 'var(--bps-orange)' }}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Menunggu</span>
    </span>
  )
}

export function LaporanStatusBadge({ status }: { status: LaporanStatus }) {
  if (status === 'selesai') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{ backgroundColor: 'var(--bps-green-soft)', color: 'var(--bps-green)' }}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Selesai</span>
      </span>
    )
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ backgroundColor: 'var(--bps-blue-soft)', color: 'var(--bps-blue)' }}
    >
      <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Sedang Lembur</span>
    </span>
  )
}

export function KepegawaianBadge({ status }: { status: StatusKepegawaian }) {
  const isPns = status === 'PNS'
  return (
    <span
      className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tracking-wide"
      style={{
        backgroundColor: isPns ? 'var(--bps-blue-soft)' : 'var(--bps-orange-soft)',
        color: isPns ? 'var(--bps-blue)' : 'var(--bps-orange)',
      }}
    >
      {status}
    </span>
  )
}
