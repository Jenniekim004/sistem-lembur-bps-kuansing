'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Sparkles, Trash2, X } from 'lucide-react'
import {
  formatPermintaanDatesWord,
  formatTanggalIndonesia,
  getHariIndonesia,
  getTodayIsoDate,
  parseIsoDateLocal,
} from '@backend/services/overtime'

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const WEEKDAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

interface MultiDatePickerProps {
  selectedDates: string[]
  onChange: (dates: string[]) => void
}

export function MultiDatePicker({ selectedDates, onChange }: MultiDatePickerProps) {
  const todayIso = getTodayIsoDate()
  const initialDate = useMemo(() => {
    const first = selectedDates[0]
    return (first ? parseIsoDateLocal(first) : null) ?? new Date()
  }, [])

  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())

  const sortedSelected = useMemo(
    () => Array.from(new Set(selectedDates.filter(Boolean))).sort(),
    [selectedDates]
  )

  const selectedSet = useMemo(() => new Set(sortedSelected), [sortedSelected])

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1)
    // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

    const cells: ({ iso: string; day: number; isWeekend: boolean } | null)[] = []
    for (let i = 0; i < startOffset; i++) cells.push(null)
    for (let day = 1; day <= daysInMonth; day++) {
      const dow = new Date(viewYear, viewMonth, day).getDay()
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, day),
        day,
        isWeekend: dow === 0 || dow === 6,
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const toggleDate = (iso: string) => {
    if (selectedSet.has(iso)) {
      onChange(sortedSelected.filter((d) => d !== iso))
    } else {
      onChange([...sortedSelected, iso].sort())
    }
  }

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleSelectUpcomingWeekend = () => {
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const day = base.getDay()
    const daysToSaturday = (6 - day + 7) % 7
    const sat = new Date(base)
    sat.setDate(base.getDate() + daysToSaturday)
    const sun = new Date(sat)
    sun.setDate(sat.getDate() + 1)

    const satIso = toIsoDate(sat.getFullYear(), sat.getMonth(), sat.getDate())
    const sunIso = toIsoDate(sun.getFullYear(), sun.getMonth(), sun.getDate())
    const merged = Array.from(new Set([...sortedSelected, satIso, sunIso])).sort()
    setViewYear(sat.getFullYear())
    setViewMonth(sat.getMonth())
    onChange(merged)
  }

  const letterPreview =
    sortedSelected.length > 0
      ? formatPermintaanDatesWord(
          sortedSelected,
          sortedSelected[0],
          sortedSelected[sortedSelected.length - 1]
        )
      : 'Belum ada tanggal dipilih'

  return (
    <div
      className="rounded-2xl p-3.5 sm:p-4"
      style={{
        backgroundColor: 'var(--surface-secondary)',
        border: '1px solid var(--separator)',
      }}
    >
      {/* Header: Title + Quick Weekend & Clear */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0" style={{ color: 'var(--bps-blue)' }} aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
            Pilih Tanggal Lembur (Bisa 1, 2, atau Lebih)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectUpcomingWeekend}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150"
            style={{
              backgroundColor: 'var(--bps-blue-soft)',
              color: 'var(--bps-blue)',
            }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>+ Sabtu &amp; Minggu</span>
          </button>

          {sortedSelected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors duration-150"
              style={{
                backgroundColor: 'var(--surface-solid)',
                color: 'var(--bps-red)',
                border: '1px solid var(--separator)',
              }}
              aria-label="Hapus semua tanggal terpilih"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Month Navigator */}
      <div
        className="rounded-xl p-3"
        style={{
          backgroundColor: 'var(--surface-solid)',
          border: '1px solid var(--separator)',
        }}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              color: 'var(--ink-primary)',
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <span className="text-sm font-bold" style={{ color: 'var(--ink-primary)' }}>
            {MONTH_NAMES_ID[viewMonth]} {viewYear}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Bulan berikutnya"
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150"
            style={{
              backgroundColor: 'var(--surface-secondary)',
              color: 'var(--ink-primary)',
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Header */}
        <div className="mb-1 grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_LABELS.map((wd, idx) => (
            <div
              key={wd}
              className="py-1 text-[11px] font-semibold"
              style={{
                color: idx >= 5 ? 'var(--bps-blue)' : 'var(--ink-tertiary)',
              }}
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, i) => {
            if (!cell) {
              return <div key={`empty-${i}`} className="h-10 sm:h-9" />
            }
            const isSelected = selectedSet.has(cell.iso)
            const isToday = cell.iso === todayIso
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => toggleDate(cell.iso)}
                aria-pressed={isSelected}
                aria-label={`${getHariIndonesia(cell.iso)}, ${formatTanggalIndonesia(cell.iso)}`}
                className="relative flex h-10 items-center justify-center rounded-xl text-xs font-semibold transition-all duration-150 ease-out sm:h-9"
                style={{
                  background: isSelected
                    ? 'var(--accent-gradient)'
                    : cell.isWeekend
                      ? 'var(--bps-blue-soft)'
                      : 'transparent',
                  color: isSelected
                    ? '#FFFFFF'
                    : cell.isWeekend
                      ? 'var(--bps-blue)'
                      : 'var(--ink-primary)',
                  boxShadow: isSelected
                    ? '0 4px 10px var(--accent-glow)'
                    : isToday
                      ? 'inset 0 0 0 1.5px var(--bps-blue)'
                      : 'none',
                }}
              >
                {cell.day}
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected Date Pills */}
      {sortedSelected.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {sortedSelected.map((iso) => (
            <span
              key={iso}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--surface-solid)',
                color: 'var(--bps-blue)',
                border: '1px solid var(--separator-strong)',
              }}
            >
              <span>
                {getHariIndonesia(iso)}, {formatTanggalIndonesia(iso)}
              </span>
              <button
                type="button"
                onClick={() => toggleDate(iso)}
                aria-label={`Hapus tanggal ${formatTanggalIndonesia(iso)}`}
                className="rounded-full p-0.5 transition-opacity hover:opacity-75"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Live Output Preview on Official Letter */}
      <div
        className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-2 text-xs"
        style={{
          backgroundColor: 'var(--surface-solid)',
          border: '1px solid var(--separator)',
        }}
      >
        <span style={{ color: 'var(--ink-tertiary)' }}>Tercetak di surat:</span>
        <strong style={{ color: sortedSelected.length > 0 ? 'var(--ink-primary)' : 'var(--bps-red)' }}>
          Pada tanggal : {letterPreview}
        </strong>
      </div>
    </div>
  )
}
