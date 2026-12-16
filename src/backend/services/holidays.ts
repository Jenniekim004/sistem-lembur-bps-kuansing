/**
 * Kalender Hari Libur Nasional & Cuti Bersama Indonesia (SKB 3 Menteri)
 * untuk penandaan tanggal merah otomatis pada Rekap Ceklis Hari & Jam Lembur Pegawai.
 * Admin juga dapat menambah/menghapus tanggal merah khusus secara fleksibel.
 */

export const MONTH_NAMES_ID = [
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
] as const

const DAY_NAMES_REKAP = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  "Jum'at",
  'Sabtu',
] as const

/**
 * Daftar Hari Libur Nasional & Cuti Bersama Indonesia (2025–2027).
 * Termasuk 24 & 25 Desember 2026 (Cuti Bersama & Hari Raya Natal) sesuai kalender resmi BPS.
 */
export const DEFAULT_INDONESIA_HOLIDAYS: Record<string, string> = {
  // === 2025 ===
  '2025-01-01': 'Tahun Baru Masehi',
  '2025-01-27': 'Isra Mikraj Nabi Muhammad SAW',
  '2025-01-28': 'Cuti Bersama Imlek',
  '2025-01-29': 'Tahun Baru Imlek',
  '2025-03-28': 'Cuti Bersama Nyepi',
  '2025-03-29': 'Hari Suci Nyepi',
  '2025-03-31': 'Hari Raya Idulfitri 1446 H',
  '2025-04-01': 'Hari Raya Idulfitri 1446 H',
  '2025-04-02': 'Cuti Bersama Idulfitri',
  '2025-04-03': 'Cuti Bersama Idulfitri',
  '2025-04-04': 'Cuti Bersama Idulfitri',
  '2025-04-07': 'Cuti Bersama Idulfitri',
  '2025-04-18': 'Wafat Yesus Kristus',
  '2025-04-20': 'Kebangkitan Yesus Kristus (Paskah)',
  '2025-05-01': 'Hari Buruh Internasional',
  '2025-05-12': 'Hari Raya Waisak',
  '2025-05-13': 'Cuti Bersama Waisak',
  '2025-05-29': 'Kenaikan Yesus Kristus',
  '2025-05-30': 'Cuti Bersama Kenaikan Yesus Kristus',
  '2025-06-01': 'Hari Lahir Pancasila',
  '2025-06-06': 'Hari Raya Iduladha 1446 H',
  '2025-06-09': 'Cuti Bersama Iduladha',
  '2025-06-27': 'Tahun Baru Islam 1447 H',
  '2025-08-17': 'Hari Kemerdekaan RI',
  '2025-09-05': 'Maulid Nabi Muhammad SAW',
  '2025-12-25': 'Hari Raya Natal',
  '2025-12-26': 'Cuti Bersama Natal',

  // === 2026 ===
  '2026-01-01': 'Tahun Baru 2026 Masehi',
  '2026-01-16': 'Isra Mikraj Nabi Muhammad SAW',
  '2026-02-16': 'Cuti Bersama Imlek',
  '2026-02-17': 'Tahun Baru Imlek 2577',
  '2026-03-18': 'Cuti Bersama Nyepi',
  '2026-03-19': 'Hari Suci Nyepi 1948',
  '2026-03-20': 'Cuti Bersama Idulfitri',
  '2026-03-21': 'Hari Raya Idulfitri 1447 H',
  '2026-03-22': 'Hari Raya Idulfitri 1447 H',
  '2026-03-23': 'Cuti Bersama Idulfitri',
  '2026-03-24': 'Cuti Bersama Idulfitri',
  '2026-04-03': 'Wafat Yesus Kristus',
  '2026-04-05': 'Kebangkitan Yesus Kristus (Paskah)',
  '2026-05-01': 'Hari Buruh Internasional',
  '2026-05-14': 'Kenaikan Yesus Kristus',
  '2026-05-15': 'Cuti Bersama Kenaikan Yesus Kristus',
  '2026-05-27': 'Hari Raya Iduladha 1447 H',
  '2026-05-28': 'Cuti Bersama Iduladha',
  '2026-05-31': 'Hari Raya Waisak 2570',
  '2026-06-01': 'Hari Lahir Pancasila',
  '2026-06-16': 'Tahun Baru Islam 1448 H',
  '2026-08-17': 'Hari Kemerdekaan RI',
  '2026-08-25': 'Maulid Nabi Muhammad SAW',
  '2026-12-24': 'Cuti Bersama Natal',
  '2026-12-25': 'Hari Raya Natal',

  // === 2027 ===
  '2027-01-01': 'Tahun Baru 2027 Masehi',
  '2027-01-05': 'Isra Mikraj Nabi Muhammad SAW',
  '2027-02-06': 'Tahun Baru Imlek 2578',
  '2027-03-09': 'Hari Suci Nyepi 1949',
  '2027-03-10': 'Hari Raya Idulfitri 1448 H',
  '2027-03-11': 'Hari Raya Idulfitri 1448 H',
  '2027-03-26': 'Wafat Yesus Kristus',
  '2027-03-28': 'Kebangkitan Yesus Kristus (Paskah)',
  '2027-05-01': 'Hari Buruh Internasional',
  '2027-05-06': 'Kenaikan Yesus Kristus',
  '2027-05-17': 'Hari Raya Iduladha 1448 H',
  '2027-05-20': 'Hari Raya Waisak 2571',
  '2027-06-01': 'Hari Lahir Pancasila',
  '2027-06-06': 'Tahun Baru Islam 1449 H',
  '2027-08-15': 'Maulid Nabi Muhammad SAW',
  '2027-08-17': 'Hari Kemerdekaan RI',
  '2027-12-24': 'Cuti Bersama Natal',
  '2027-12-25': 'Hari Raya Natal',
}

export interface CustomHolidayOverrides {
  /** Tanggal tambahan yang ditandai merah oleh Admin: { 'YYYY-MM-DD': 'Keterangan' } */
  added: Record<string, string>
  /** Tanggal libur default yang dinonaktifkan Admin */
  removed: string[]
}

const CUSTOM_HOLIDAYS_STORAGE_KEY = 'sijalur_custom_holidays_v1'

export function loadCustomHolidayOverrides(): CustomHolidayOverrides {
  if (typeof window === 'undefined') return { added: {}, removed: [] }
  try {
    const raw = localStorage.getItem(CUSTOM_HOLIDAYS_STORAGE_KEY)
    if (!raw) return { added: {}, removed: [] }
    const parsed = JSON.parse(raw) as Partial<CustomHolidayOverrides>
    return {
      added: parsed.added && typeof parsed.added === 'object' ? parsed.added : {},
      removed: Array.isArray(parsed.removed) ? parsed.removed : [],
    }
  } catch {
    return { added: {}, removed: [] }
  }
}

export function saveCustomHolidayOverrides(overrides: CustomHolidayOverrides): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(CUSTOM_HOLIDAYS_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // ignore storage limits
  }
}

export interface CalendarDayInfo {
  day: number
  iso: string
  dayName: string
  dayOfWeek: number // 0=Minggu .. 6=Sabtu
  isWeekend: boolean
  isHoliday: boolean
  holidayName: string | null
  /** True untuk Sabtu, Minggu, atau Hari Libur Nasional/Cuti Bersama (ditandai merah) */
  isRed: boolean
}

export function getMonthCalendarDays(
  year: number,
  monthIndex: number, // 0..11
  overrides?: CustomHolidayOverrides
): CalendarDayInfo[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const removedSet = new Set(overrides?.removed ?? [])
  const addedMap = overrides?.added ?? {}

  const list: CalendarDayInfo[] = []
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day)
    const dow = dt.getDay()
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const isWeekend = dow === 0 || dow === 6

    let holidayName: string | null = null
    if (addedMap[iso]) {
      holidayName = addedMap[iso]
    } else if (DEFAULT_INDONESIA_HOLIDAYS[iso] && !removedSet.has(iso)) {
      holidayName = DEFAULT_INDONESIA_HOLIDAYS[iso]
    }
    const isHoliday = Boolean(holidayName)

    list.push({
      day,
      iso,
      dayName: DAY_NAMES_REKAP[dow],
      dayOfWeek: dow,
      isWeekend,
      isHoliday,
      holidayName,
      isRed: isWeekend || isHoliday,
    })
  }
  return list
}

export function formatRekapHours(hours: number): string {
  if (!hours || hours <= 0) return ''
  const rounded = Math.round(hours * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',')
}
