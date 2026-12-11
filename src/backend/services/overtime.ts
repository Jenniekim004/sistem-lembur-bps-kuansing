import {
  BREAK_END_MINUTES,
  BREAK_START_MINUTES,
  MAX_OVERTIME_MINUTES,
} from '@shared/constants'
import type { LaporanLembur, OvertimeCalculation, StatusKepegawaian } from '@shared/types'

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BULAN_ID = [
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

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null
  const parts = timeStr.trim().replace('.', ':').split(':')
  if (parts.length < 2) return null
  const hours = Number(parts[0])
  const minutes = Number(parts[1])
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null
  }
  return hours * 60 + minutes
}

export function normalizeNip(nip: string): string {
  return nip.replace(/[\s.-]/g, '').trim()
}

export function formatTimeDot(timeStr: string | null | undefined): string {
  if (!timeStr) return '—'
  return timeStr.trim().replace(':', '.')
}

export function calculateOvertime(
  jamDatang: string | null | undefined,
  jamPulang: string | null | undefined
): OvertimeCalculation {
  const startMin = parseTimeToMinutes(jamDatang)
  const endMin = parseTimeToMinutes(jamPulang)

  if (startMin === null || endMin === null) {
    return {
      isValid: false,
      errorMessage: 'Lengkapi jam datang dan jam pulang untuk menghitung durasi lembur.',
      rawMinutes: 0,
      breakDeductionMinutes: 0,
      uncappedMinutes: 0,
      finalMinutes: 0,
      finalHours: 0,
      isCappedAtMax: false,
      isMorningToAfternoon: false,
      isAfternoonToNight: false,
      formattedDuration: '0 Jam',
      explanation: 'Menunggu pencatatan absen datang dan absen pulang.',
    }
  }

  if (endMin <= startMin) {
    return {
      isValid: false,
      errorMessage: 'Jam pulang harus lebih akhir daripada jam datang.',
      rawMinutes: 0,
      breakDeductionMinutes: 0,
      uncappedMinutes: 0,
      finalMinutes: 0,
      finalHours: 0,
      isCappedAtMax: false,
      isMorningToAfternoon: false,
      isAfternoonToNight: false,
      formattedDuration: '0 Jam',
      explanation: 'Periksa kembali jam datang dan jam pulang Anda.',
    }
  }

  const rawMinutes = endMin - startMin
  const isMorningToAfternoon = startMin < BREAK_START_MINUTES && endMin > BREAK_START_MINUTES
  const isAfternoonToNight = startMin >= BREAK_END_MINUTES

  let breakDeductionMinutes = 0
  if (isAfternoonToNight) {
    breakDeductionMinutes = 0
  } else if (isMorningToAfternoon) {
    breakDeductionMinutes = Math.min(60, Math.min(endMin, BREAK_END_MINUTES) - BREAK_START_MINUTES)
  } else if (startMin >= BREAK_START_MINUTES && startMin < BREAK_END_MINUTES) {
    breakDeductionMinutes = Math.max(0, Math.min(endMin, BREAK_END_MINUTES) - startMin)
  }

  const uncappedMinutes = Math.max(0, rawMinutes - breakDeductionMinutes)
  const isCappedAtMax = uncappedMinutes > MAX_OVERTIME_MINUTES
  const finalMinutes = Math.min(uncappedMinutes, MAX_OVERTIME_MINUTES)
  const finalHours = Math.round((finalMinutes / 60) * 100) / 100

  const parts: string[] = []
  if (breakDeductionMinutes > 0) {
    parts.push(`Potongan istirahat 12:00–13:00 sebesar ${formatMinutesShort(breakDeductionMinutes)}`)
  } else if (isAfternoonToNight) {
    parts.push('Lembur sore/malam (≥ 13:00): tanpa potongan istirahat')
  } else {
    parts.push('Tidak melewati jam istirahat 12:00–13:00')
  }

  if (isCappedAtMax) {
    parts.push('Dibatasi maksimal 8 jam/hari')
  }

  return {
    isValid: true,
    rawMinutes,
    breakDeductionMinutes,
    uncappedMinutes,
    finalMinutes,
    finalHours,
    isCappedAtMax,
    isMorningToAfternoon,
    isAfternoonToNight,
    formattedDuration: formatMinutesToIndonesian(finalMinutes),
    explanation: parts.join(' • '),
  }
}

export function formatMinutesToIndonesian(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  if (hours === 0 && mins === 0) return '0 Jam'
  if (mins === 0) return `${hours} Jam`
  if (hours === 0) return `${mins} Menit`
  return `${hours} Jam ${mins} Menit`
}

export function formatMinutesShort(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  if (hours > 0 && mins > 0) return `${hours} jam ${mins} menit`
  if (hours > 0) return `${hours} jam`
  return `${mins} menit`
}

/**
 * Format hours matching official BPS Excel style (e.g. "4 Jam", "3,5 Jam", "8 Jam").
 */
export function formatHoursExcelStyle(hours: number): string {
  const rounded = Math.round(hours * 10) / 10
  if (Number.isInteger(rounded)) {
    return `${rounded} Jam`
  }
  return `${String(rounded).replace('.', ',')} Jam`
}

/**
 * Format clean number for SPTPL column JUMLAH JAM KERJA LEMBUR (e.g. "8", "7", "3,5").
 */
export function formatHoursSptplNumber(hours: number): string {
  const rounded = Math.round(hours * 10) / 10
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace('.', ',')
}

/**
 * Format golongan column for official BPS SPTPL table:
 * - PNS official Word SPTPL shows Roman numeral only ("III/d" / "III.d" -> "III", "II/c" -> "II", "IV/b" -> "IV")
 * - PPPK official Word SPTPL shows PPPK grade ("VII", "IX", etc.)
 */
export function formatGolonganSptpl(golongan: string, kategori: StatusKepegawaian): string {
  const clean = (golongan || '').trim()
  if (!clean) return '—'
  if (kategori === 'PNS') {
    const romanMatch = clean.match(/^([IVX]+)/i)
    if (romanMatch) return romanMatch[1].toUpperCase()
  }
  return clean
}

/**
 * Return the active 4-digit year from an ISO date ("YYYY-MM-DD") or today's local clock.
 */
export function getActiveYear(isoDate?: string | null): string {
  const dt = isoDate ? parseIsoDateLocal(isoDate) : new Date()
  return String((dt ?? new Date()).getFullYear())
}

/**
 * Dynamic default SPKL letter number using active/current year (e.g. B.009/BPS/14010/SPKL/2026 -> .../2027).
 */
export function getDefaultSpklNomor(isoDate?: string | null): string {
  return `B.009/BPS/14010/SPKL/${getActiveYear(isoDate)}`
}

/**
 * Dynamic default SPTPL letter number using active/current year (PNS vs PPPK).
 */
export function getDefaultSptplNomor(
  kategori: StatusKepegawaian,
  isoDate?: string | null
): string {
  const year = getActiveYear(isoDate)
  return kategori === 'PPPK'
    ? `B.057.A/ BPS/14010/SPTPL/${year}`
    : `B.057/ BPS/14010/SPTPL/${year}`
}

/**
 * Automatically keep trailing "/YYYY" year suffix in a letter number synced with the active date's year,
 * preserving whatever sequence number the Admin typed (e.g. "B.012/BPS/14010/SPKL/2026" -> ".../2027").
 */
export function syncNomorSuratYear(nomor: string, isoDate?: string | null): string {
  const trimmed = nomor.trim()
  if (!trimmed) return trimmed
  const year = getActiveYear(isoDate)
  return trimmed.replace(/\/\d{4}$/, `/${year}`)
}

/**
 * Smart helper to toggle ".A" suffix on SPTPL Nomor Surat when switching PNS <-> PPPK,
 * preserving whatever sequence number & year the Admin has already edited.
 * Example: "B.057/ BPS/14010/SPTPL/2026" <-> "B.057.A/ BPS/14010/SPTPL/2026"
 */
export function adaptSptplNomorKategori(
  current: string,
  targetKategori: StatusKepegawaian,
  isoDate?: string | null
): string {
  const trimmed = current.trim()
  if (!trimmed) {
    return getDefaultSptplNomor(targetKategori, isoDate)
  }
  const slashIdx = trimmed.indexOf('/')
  if (slashIdx === -1) return trimmed
  const prefix = trimmed.slice(0, slashIdx).trim()
  const suffix = trimmed.slice(slashIdx) // starts with "/"
  if (targetKategori === 'PPPK') {
    return /\.A$/i.test(prefix) ? `${prefix}${suffix}` : `${prefix}.A${suffix}`
  }
  return `${prefix.replace(/\.A$/i, '')}${suffix}`
}

export function formatHoursLabel(hours: number): string {
  const rounded = Math.round(hours * 100) / 100
  if (Number.isInteger(rounded)) {
    return `${rounded} Jam`
  }
  const totalMinutes = Math.round(rounded * 60)
  return formatMinutesToIndonesian(totalMinutes)
}

export interface LaporanActivityRow {
  waktu: string
  uraian: string
  output: string
  keterangan: string
  isIshoma?: boolean
}

/**
 * Splits a morning-to-afternoon overtime entry into Session 1, ISHOMA (12.00 - 13.00), and Session 2
 * matching the official BPS Laporan Hasil Lembur Excel format!
 */
export function buildLaporanActivityRows(laporan: LaporanLembur): LaporanActivityRow[] {
  const startMin = parseTimeToMinutes(laporan.jam_datang)
  const endMin = parseTimeToMinutes(laporan.jam_pulang)

  if (
    startMin !== null &&
    endMin !== null &&
    startMin < BREAK_START_MINUTES &&
    endMin > BREAK_END_MINUTES &&
    laporan.potongan_istirahat_menit > 0
  ) {
    const pagiHoursRaw = (BREAK_START_MINUTES - startMin) / 60
    const soreHoursRaw = (endMin - BREAK_END_MINUTES) / 60
    const totalRaw = pagiHoursRaw + soreHoursRaw
    const ratio = totalRaw > 0 ? laporan.jumlah_jam / totalRaw : 1
    const pagiHours = Math.round(pagiHoursRaw * ratio * 10) / 10
    const soreHours = Math.max(0, Math.round((laporan.jumlah_jam - pagiHours) * 10) / 10)

    return [
      {
        waktu: `${formatTimeDot(laporan.jam_datang)} - 12.00`,
        uraian: laporan.uraian_kegiatan || '—',
        output: laporan.output_dicapai || '—',
        keterangan: formatHoursExcelStyle(pagiHours),
      },
      {
        waktu: '12.00 - 13.00',
        uraian: 'ISHOMA',
        output: '',
        keterangan: '',
        isIshoma: true,
      },
      {
        waktu: `13.00 - ${formatTimeDot(laporan.jam_pulang)}`,
        uraian: `Lanjut ${laporan.uraian_kegiatan ? laporan.uraian_kegiatan.charAt(0).toLowerCase() + laporan.uraian_kegiatan.slice(1) : 'kegiatan lembur'}`,
        output: laporan.output_dicapai || '—',
        keterangan: formatHoursExcelStyle(soreHours),
      },
    ]
  }

  return [
    {
      waktu: `${formatTimeDot(laporan.jam_datang)} - ${formatTimeDot(laporan.jam_pulang)}`,
      uraian: laporan.uraian_kegiatan || '—',
      output: laporan.output_dicapai || '—',
      keterangan: formatHoursExcelStyle(laporan.jumlah_jam),
    },
  ]
}

export function getTodayIsoDate(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getCurrentTimeHHMM(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

export function getCurrentTimeHHMMSS(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
}

export function parseIsoDateLocal(isoDate: string): Date | null {
  if (!isoDate) return null
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function formatTanggalIndonesia(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const dt = parseIsoDateLocal(isoDate)
  if (!dt) return isoDate
  return `${dt.getDate()} ${BULAN_ID[dt.getMonth()]} ${dt.getFullYear()}`
}

export function formatHariTanggalIndonesia(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const dt = parseIsoDateLocal(isoDate)
  if (!dt) return isoDate
  return `${HARI_ID[dt.getDay()]}, ${dt.getDate()} ${BULAN_ID[dt.getMonth()]} ${dt.getFullYear()}`
}

/**
 * Exact SPTPL format: "Sabtu/ 5 September 2026"
 */
export function formatHariSlashTanggal(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const dt = parseIsoDateLocal(isoDate)
  if (!dt) return isoDate
  return `${HARI_ID[dt.getDay()]}/ ${dt.getDate()} ${BULAN_ID[dt.getMonth()]} ${dt.getFullYear()}`
}

/**
 * Exact SPKL month/year phrase: "Desember Tahun 2026" (defaults dynamically to today's month & year).
 */
export function formatBulanTahunSpkl(isoDate: string | null | undefined): string {
  const dt = (isoDate ? parseIsoDateLocal(isoDate) : null) ?? new Date()
  return `${BULAN_ID[dt.getMonth()]} Tahun ${dt.getFullYear()}`
}

export function getTahunFromIso(isoDate: string | null | undefined): string {
  const dt = (isoDate ? parseIsoDateLocal(isoDate) : null) ?? new Date()
  return String(dt.getFullYear())
}

/**
 * Exact Form Permintaan date phrase matching Word doc:
 * Same date -> "24 Oktober 2026"
 * Adjacent same month -> "24 dan 25 Oktober 2026"
 * Span same month -> "24 s.d. 26 Oktober 2026"
 */
export function formatPermintaanDateWord(startIso: string, endIso: string): string {
  const d1 = parseIsoDateLocal(startIso)
  const d2 = parseIsoDateLocal(endIso)
  if (!d1) return '—'
  if (!d2 || startIso === endIso) {
    return `${d1.getDate()} ${BULAN_ID[d1.getMonth()]} ${d1.getFullYear()}`
  }
  if (d1.getMonth() === d2.getMonth() && d1.getFullYear() === d2.getFullYear()) {
    const diffDays = d2.getDate() - d1.getDate()
    if (diffDays === 1) {
      return `${d1.getDate()} dan ${d2.getDate()} ${BULAN_ID[d1.getMonth()]} ${d1.getFullYear()}`
    }
    return `${d1.getDate()} s.d. ${d2.getDate()} ${BULAN_ID[d1.getMonth()]} ${d1.getFullYear()}`
  }
  return `${formatTanggalIndonesia(startIso)} s.d. ${formatTanggalIndonesia(endIso)}`
}

/**
 * Format 1, 2, or many chosen overtime dates cleanly in official Indonesian letter style:
 * - ["2026-10-24"] -> "24 Oktober 2026"
 * - ["2026-10-24", "2026-10-25"] -> "24 dan 25 Oktober 2026"
 * - ["2026-10-17", "2026-10-18", "2026-10-24"] -> "17, 18, dan 24 Oktober 2026"
 * - ["2026-10-31", "2026-11-01"] -> "31 Oktober dan 1 November 2026"
 * - ["2026-10-24", "2026-10-25", "2026-11-01"] -> "24, 25 Oktober dan 1 November 2026"
 */
export function formatPermintaanDatesWord(
  tanggalList: string[] | undefined,
  startIso: string,
  endIso: string
): string {
  const unique = Array.from(new Set((tanggalList ?? []).filter(Boolean))).sort()
  if (unique.length === 0) {
    return formatPermintaanDateWord(startIso, endIso)
  }
  if (unique.length === 1) {
    return formatTanggalIndonesia(unique[0])
  }

  const parsed = unique
    .map((iso) => parseIsoDateLocal(iso))
    .filter((d): d is Date => d !== null)

  if (parsed.length === 0) return formatPermintaanDateWord(startIso, endIso)
  if (parsed.length === 1) return formatTanggalIndonesia(unique[0])

  const allSameYear = parsed.every((d) => d.getFullYear() === parsed[0].getFullYear())
  const allSameMonth = allSameYear && parsed.every((d) => d.getMonth() === parsed[0].getMonth())

  if (allSameMonth) {
    const days = parsed.map((d) => String(d.getDate()))
    const last = days.pop()!
    const prefix = days.length === 1 ? `${days[0]} dan ${last}` : `${days.join(', ')}, dan ${last}`
    return `${prefix} ${BULAN_ID[parsed[0].getMonth()]} ${parsed[0].getFullYear()}`
  }

  if (allSameYear) {
    // Group by month preserving ascending order
    const groups: { month: number; days: string[] }[] = []
    for (const dt of parsed) {
      const lastGroup = groups[groups.length - 1]
      if (lastGroup && lastGroup.month === dt.getMonth()) {
        lastGroup.days.push(String(dt.getDate()))
      } else {
        groups.push({ month: dt.getMonth(), days: [String(dt.getDate())] })
      }
    }
    const parts = groups.map((g) => `${g.days.join(', ')} ${BULAN_ID[g.month]}`)
    const lastPart = parts.pop()!
    const joined = parts.length === 1 ? `${parts[0]} dan ${lastPart}` : `${parts.join(', ')}, dan ${lastPart}`
    return `${joined} ${parsed[0].getFullYear()}`
  }

  const fullParts = unique.map((iso) => formatTanggalIndonesia(iso))
  const last = fullParts.pop()!
  return fullParts.length === 1
    ? `${fullParts[0]} dan ${last}`
    : `${fullParts.join(', ')}, dan ${last}`
}

/**
 * Format combined schedule dates like Excel doc: "16, 23, dan 24 Agustus 2025"
 */
export function formatMultipleDatesExcel(isoDates: string[]): string {
  const unique = Array.from(new Set(isoDates)).sort()
  if (unique.length === 0) return '—'
  if (unique.length === 1) return formatTanggalIndonesia(unique[0])

  const parsed = unique
    .map((d) => parseIsoDateLocal(d))
    .filter((d): d is Date => d !== null)

  const sameMonthYear = parsed.every(
    (d) =>
      d.getMonth() === parsed[0].getMonth() && d.getFullYear() === parsed[0].getFullYear()
  )

  if (sameMonthYear && parsed.length >= 2) {
    const days = parsed.map((d) => String(d.getDate()))
    const last = days.pop()
    const prefix = days.length > 1 ? `${days.join(', ')}, dan ${last}` : `${days[0]} dan ${last}`
    return `${prefix} ${BULAN_ID[parsed[0].getMonth()]} ${parsed[0].getFullYear()}`
  }

  return unique.map((d) => formatTanggalIndonesia(d)).join(', ')
}

export function getHariIndonesia(isoDate: string | null | undefined): string {
  if (!isoDate) return ''
  const dt = parseIsoDateLocal(isoDate)
  if (!dt) return ''
  return HARI_ID[dt.getDay()]
}

export function isWeekendDate(isoDate: string | null | undefined): boolean {
  if (!isoDate) return false
  const dt = parseIsoDateLocal(isoDate)
  if (!dt) return false
  const day = dt.getDay()
  return day === 0 || day === 6
}

export function formatDateRangeIndonesia(startIso: string, endIso: string): string {
  if (!startIso) return '—'
  if (!endIso || startIso === endIso) {
    return formatHariTanggalIndonesia(startIso)
  }
  return `${formatHariTanggalIndonesia(startIso)} s.d. ${formatHariTanggalIndonesia(endIso)}`
}

export function getRecentWeekendIsoDate(reference = new Date()): string {
  const d = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate())
  const day = d.getDay()
  if (day === 6 || day === 0) return getTodayIsoDate(d)
  d.setDate(d.getDate() - (day + 1))
  return getTodayIsoDate(d)
}
