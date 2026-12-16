import ExcelJS from 'exceljs'
import {
  getMonthCalendarDays,
  MONTH_NAMES_ID,
  type CustomHolidayOverrides,
} from '@backend/services/holidays'
import { normalizeNip } from '@backend/services/overtime'
import type { LaporanLembur, Pegawai, StatusKepegawaian } from '@shared/types'

export interface RekapPegawaiRow {
  pegawaiId: string
  nama: string
  nip: string
  golongan: string
  jabatan: string
  status_kepegawaian: StatusKepegawaian
  /** Map tanggal ISO ('YYYY-MM-DD') -> total jam lembur hari itu */
  hoursByIso: Record<string, number>
  /** Map tanggal ISO -> daftar record laporan_lembur hari itu */
  reportsByIso: Record<string, LaporanLembur[]>
  totalHours: number
  totalDays: number
}

/**
 * Bangun baris matriks Rekap Ceklis Hari & Jam Lembur untuk bulan & tahun tertentu.
 * - Jika `includeAllPegawai = false`: hanya menampilkan pegawai yang memiliki jam lembur di bulan tsb
 *   (persis format sheet bulanan 01_2026..12_2026).
 * - Jika `includeAllPegawai = true`: menampilkan seluruh master pegawai (memudahkan Admin mengisi/edit).
 */
export function buildRekapRowsForMonth(params: {
  year: number
  monthIndex: number // 0..11
  pegawaiList: Pegawai[]
  laporanList: LaporanLembur[]
  includeAllPegawai?: boolean
  filterKategori?: 'ALL' | StatusKepegawaian
}): RekapPegawaiRow[] {
  const {
    year,
    monthIndex,
    pegawaiList,
    laporanList,
    includeAllPegawai = false,
    filterKategori = 'ALL',
  } = params

  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`
  const monthReports = laporanList.filter(
    (l) => l.tanggal.startsWith(monthPrefix) && Number(l.jumlah_jam || 0) > 0
  )

  const rowMap = new Map<string, RekapPegawaiRow>()
  const nipIndex = new Map<string, string>()

  const registerEmployee = (p: Pegawai) => {
    if (filterKategori !== 'ALL' && p.status_kepegawaian !== filterKategori) return
    if (rowMap.has(p.id)) return
    rowMap.set(p.id, {
      pegawaiId: p.id,
      nama: p.nama,
      nip: p.nip,
      golongan: p.golongan,
      jabatan: p.jabatan,
      status_kepegawaian: p.status_kepegawaian,
      hoursByIso: {},
      reportsByIso: {},
      totalHours: 0,
      totalDays: 0,
    })
    const cleanNip = normalizeNip(p.nip)
    if (cleanNip) nipIndex.set(cleanNip, p.id)
  }

  if (includeAllPegawai) {
    for (const p of pegawaiList) {
      registerEmployee(p)
    }
  } else {
    // Still build a fast lookup of master employees by id & nip
    for (const p of pegawaiList) {
      const cleanNip = normalizeNip(p.nip)
      if (cleanNip) nipIndex.set(cleanNip, p.id)
    }
  }

  for (const lap of monthReports) {
    if (filterKategori !== 'ALL' && lap.status_kepegawaian !== filterKategori) continue

    const cleanLapNip = normalizeNip(lap.nip_pegawai)
    const matchedMaster =
      pegawaiList.find((p) => p.id === lap.pegawai_id) ??
      (cleanLapNip ? pegawaiList.find((p) => normalizeNip(p.nip) === cleanLapNip) : undefined)

    const key = matchedMaster?.id || lap.pegawai_id || cleanLapNip || lap.nama_pegawai

    if (!rowMap.has(key)) {
      rowMap.set(key, {
        pegawaiId: matchedMaster?.id || lap.pegawai_id || key,
        nama: matchedMaster?.nama || lap.nama_pegawai,
        nip: matchedMaster?.nip || lap.nip_pegawai,
        golongan: matchedMaster?.golongan || lap.golongan,
        jabatan: matchedMaster?.jabatan || lap.jabatan,
        status_kepegawaian: matchedMaster?.status_kepegawaian || lap.status_kepegawaian,
        hoursByIso: {},
        reportsByIso: {},
        totalHours: 0,
        totalDays: 0,
      })
    }

    const row = rowMap.get(key)!
    const prevHours = row.hoursByIso[lap.tanggal] ?? 0
    const nextHours = Math.round((prevHours + Number(lap.jumlah_jam || 0)) * 100) / 100
    row.hoursByIso[lap.tanggal] = nextHours
    row.reportsByIso[lap.tanggal] = [...(row.reportsByIso[lap.tanggal] ?? []), lap]
  }

  const result: RekapPegawaiRow[] = []
  for (const row of rowMap.values()) {
    const entries = Object.values(row.hoursByIso).filter((h) => h > 0)
    row.totalHours = Math.round(entries.reduce((sum, h) => sum + h, 0) * 100) / 100
    row.totalDays = entries.length
    if (includeAllPegawai || row.totalHours > 0) {
      result.push(row)
    }
  }

  result.sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
  return result
}

function columnNumberToLetter(colNum: number): string {
  let n = colNum
  let letters = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

const THIN_BLACK: Partial<ExcelJS.Border> = {
  style: 'thin',
  color: { argb: 'FF000000' },
}

const MEDIUM_BLACK: Partial<ExcelJS.Border> = {
  style: 'medium',
  color: { argb: 'FF000000' },
}

const ALL_THIN: Partial<ExcelJS.Borders> = {
  top: THIN_BLACK,
  left: THIN_BLACK,
  bottom: THIN_BLACK,
  right: THIN_BLACK,
}

const PEACH_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFBE5D6' },
}

const TOTAL_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF4D6C1' },
}

const GREEN_OVERTIME_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF84C441' },
}

const SOFT_TOTAL_CELL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF3F7FD' },
}

const GRAND_TOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE7EFFA' },
}

function populateRekapSheet(
  wb: ExcelJS.Workbook,
  params: {
    year: number
    monthIndex: number
    rows: RekapPegawaiRow[]
    overrides?: CustomHolidayOverrides
  }
) {
  const { year, monthIndex, rows, overrides } = params
  const monthNum = String(monthIndex + 1).padStart(2, '0')
  const sheetName = `${monthNum}_${year}`
  const days = getMonthCalendarDays(year, monthIndex, overrides)
  const daysCount = days.length
  const lastDayColIdx = 2 + daysCount // C=3 .. AG=33 (for 31 days)
  const totalColIdx = lastDayColIdx + 1 // AH=34 (for 31 days)
  const lastDayColLetter = columnNumberToLetter(lastDayColIdx)
  const totalColLetter = columnNumberToLetter(totalColIdx)

  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true, state: 'frozen', xSplit: 2, ySplit: 6 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  })

  // Column widths: No, Nama, Day 1..N, Jam Lembur Total
  ws.getColumn(1).width = 4.6
  ws.getColumn(2).width = 30
  for (let i = 0; i < daysCount; i++) {
    ws.getColumn(3 + i).width = 3.7
  }
  ws.getColumn(totalColIdx).width = 11.5

  // Row 1: Rekap Hari Lembur {year} (merged A1:{totalCol}1 so Total is cleanly included)
  ws.mergeCells(1, 1, 1, totalColIdx)
  const titleCell = ws.getCell(1, 1)
  titleCell.value = `Rekap Hari Lembur ${year}`
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF111827' } }
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(1).height = 24

  // Row 2: Bulan {NamaBulan} {year}
  ws.mergeCells(2, 1, 2, 10)
  const subtitleCell = ws.getCell(2, 1)
  subtitleCell.value = `Bulan ${MONTH_NAMES_ID[monthIndex]} ${year}`
  subtitleCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF111827' } }
  subtitleCell.alignment = { horizontal: 'left', vertical: 'middle' }
  ws.getRow(2).height = 19

  // Row 3: subtle spacer
  ws.getRow(3).height = 8

  // Row 4–6: Table Headers (matching #FBE5D6 peach fill + crisp borders + neat Jam Lembur Total)
  ws.getRow(4).height = 20
  ws.getRow(5).height = 20
  ws.getRow(6).height = 54

  ws.mergeCells(4, 1, 6, 1)
  ws.mergeCells(4, 2, 6, 2)
  ws.mergeCells(4, 3, 4, lastDayColIdx)
  ws.mergeCells(4, totalColIdx, 6, totalColIdx)

  const noHeader = ws.getCell(4, 1)
  noHeader.value = 'No'
  noHeader.font = { name: 'Calibri', size: 10, bold: true }
  noHeader.alignment = { horizontal: 'center', vertical: 'middle' }
  noHeader.fill = PEACH_HEADER_FILL

  const namaHeader = ws.getCell(4, 2)
  namaHeader.value = 'Nama'
  namaHeader.font = { name: 'Calibri', size: 10, bold: true }
  namaHeader.alignment = { horizontal: 'center', vertical: 'middle' }
  namaHeader.fill = PEACH_HEADER_FILL

  const tanggalHeader = ws.getCell(4, 3)
  tanggalHeader.value = 'Tanggal'
  tanggalHeader.font = { name: 'Calibri', size: 10, bold: true }
  tanggalHeader.alignment = { horizontal: 'center', vertical: 'middle' }
  tanggalHeader.fill = PEACH_HEADER_FILL

  const totalHeader = ws.getCell(4, totalColIdx)
  totalHeader.value = 'Jam\nLembur\nTotal'
  totalHeader.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF111827' } }
  totalHeader.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  totalHeader.fill = TOTAL_HEADER_FILL

  // Day numbers (Row 5) & Vertical rotated day names (Row 6)
  days.forEach((d, idx) => {
    const col = 3 + idx
    const fontColor = d.isRed ? 'FFDC2626' : 'FF111827'

    const numCell = ws.getCell(5, col)
    numCell.value = d.day
    numCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: fontColor } }
    numCell.alignment = { horizontal: 'center', vertical: 'middle' }
    numCell.fill = PEACH_HEADER_FILL

    const nameCell = ws.getCell(6, col)
    nameCell.value = d.dayName
    nameCell.font = { name: 'Calibri', size: 9.5, bold: d.isRed, color: { argb: fontColor } }
    nameCell.alignment = { horizontal: 'center', vertical: 'middle', textRotation: 90 }
    nameCell.fill = PEACH_HEADER_FILL
  })

  // Apply crisp borders across entire header block (rows 4–6, cols 1..totalColIdx)
  for (let r = 4; r <= 6; r++) {
    for (let c = 1; c <= totalColIdx; c++) {
      ws.getCell(r, c).border = {
        top: r === 4 ? MEDIUM_BLACK : THIN_BLACK,
        bottom: r === 6 ? MEDIUM_BLACK : THIN_BLACK,
        left: c === 1 || c === totalColIdx ? MEDIUM_BLACK : THIN_BLACK,
        right: c === totalColIdx ? MEDIUM_BLACK : THIN_BLACK,
      }
    }
  }

  // Row 7+: Employee data rows
  const dataStartRow = 7
  const effectiveRows =
    rows.length > 0
      ? rows
      : [
          {
            pegawaiId: 'empty',
            nama: '(Belum ada data lembur bulan ini)',
            nip: '',
            golongan: '',
            jabatan: '',
            status_kepegawaian: 'PNS' as const,
            hoursByIso: {},
            reportsByIso: {},
            totalHours: 0,
            totalDays: 0,
          },
        ]

  effectiveRows.forEach((row, idx) => {
    const r = dataStartRow + idx
    ws.getRow(r).height = 20

    const noCell = ws.getCell(r, 1)
    noCell.value = rows.length > 0 ? idx + 1 : ''
    noCell.font = { name: 'Calibri', size: 10 }
    noCell.alignment = { horizontal: 'center', vertical: 'middle' }
    noCell.border = { ...ALL_THIN, left: MEDIUM_BLACK }

    const namaCell = ws.getCell(r, 2)
    namaCell.value = row.nama
    namaCell.font = {
      name: 'Calibri',
      size: 10,
      italic: rows.length === 0,
      color: { argb: rows.length === 0 ? 'FF6B7280' : 'FF111827' },
    }
    namaCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 }
    namaCell.border = ALL_THIN

    days.forEach((d, dayIdx) => {
      const c = 3 + dayIdx
      const cell = ws.getCell(r, c)
      const hrs = row.hoursByIso[d.iso] ?? 0
      if (hrs > 0) {
        cell.value = Math.round(hrs * 100) / 100
        cell.fill = GREEN_OVERTIME_FILL
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } }
      } else {
        cell.value = null
        cell.font = { name: 'Calibri', size: 10 }
      }
      cell.alignment = { horizontal: 'center', vertical: 'middle' }
      cell.border = ALL_THIN
    })

    // Jam Lembur Total cell — live Excel =SUM(C{r}:{lastDayCol}{r})
    const totalCell = ws.getCell(r, totalColIdx)
    totalCell.value = {
      formula: `SUM(C${r}:${lastDayColLetter}${r})`,
      result: row.totalHours,
    }
    totalCell.numFmt = '0.##'
    totalCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF111827' } }
    totalCell.alignment = { horizontal: 'center', vertical: 'middle' }
    totalCell.fill = SOFT_TOTAL_CELL_FILL
    totalCell.border = {
      ...ALL_THIN,
      left: MEDIUM_BLACK,
      right: MEDIUM_BLACK,
    }
  })

  // Grand Total footer row (cleanly bordered inside the table!)
  const dataEndRow = dataStartRow + effectiveRows.length - 1
  const footerRow = dataEndRow + 1
  ws.getRow(footerRow).height = 22

  ws.mergeCells(footerRow, 1, footerRow, lastDayColIdx)
  const footerLabel = ws.getCell(footerRow, 1)
  footerLabel.value = `Total Jam Lembur Bulan ${MONTH_NAMES_ID[monthIndex]} ${year}`
  footerLabel.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF111827' } }
  footerLabel.alignment = { horizontal: 'right', vertical: 'middle' }
  footerLabel.fill = GRAND_TOTAL_FILL

  for (let c = 1; c <= lastDayColIdx; c++) {
    ws.getCell(footerRow, c).fill = GRAND_TOTAL_FILL
    ws.getCell(footerRow, c).border = {
      top: MEDIUM_BLACK,
      bottom: MEDIUM_BLACK,
      left: c === 1 ? MEDIUM_BLACK : THIN_BLACK,
      right: c === lastDayColIdx ? MEDIUM_BLACK : THIN_BLACK,
    }
  }

  const grandTotalHours =
    Math.round(rows.reduce((sum, r) => sum + r.totalHours, 0) * 100) / 100
  const grandTotalCell = ws.getCell(footerRow, totalColIdx)
  grandTotalCell.value = {
    formula: `SUM(${totalColLetter}${dataStartRow}:${totalColLetter}${dataEndRow})`,
    result: grandTotalHours,
  }
  grandTotalCell.numFmt = '0.##'
  grandTotalCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF111827' } }
  grandTotalCell.alignment = { horizontal: 'center', vertical: 'middle' }
  grandTotalCell.fill = GRAND_TOTAL_FILL
  grandTotalCell.border = {
    top: MEDIUM_BLACK,
    bottom: MEDIUM_BLACK,
    left: MEDIUM_BLACK,
    right: MEDIUM_BLACK,
  }

  // Holiday footnote below table (if any national holidays exist this month)
  const monthHolidays = days.filter((d) => d.isHoliday && d.holidayName)
  if (monthHolidays.length > 0) {
    const noteRow = footerRow + 2
    ws.mergeCells(noteRow, 1, noteRow, totalColIdx)
    const noteCell = ws.getCell(noteRow, 1)
    noteCell.value =
      'Keterangan Tanggal Merah (Hari Libur / Cuti Bersama): ' +
      monthHolidays.map((h) => `${h.day} ${MONTH_NAMES_ID[monthIndex]} (${h.holidayName})`).join(' • ')
    noteCell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FFDC2626' } }
    noteCell.alignment = { horizontal: 'left', vertical: 'middle' }
  }

  ws.pageSetup.printArea = `A1:${totalColLetter}${footerRow + (monthHolidays.length > 0 ? 2 : 0)}`
}

function triggerExcelDownload(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/**
 * Unduh Excel Rekap Ceklis 1 Bulan (sheet `MM_YYYY`).
 */
export async function downloadRekapCeklisMonthExcel(params: {
  year: number
  monthIndex: number
  rows: RekapPegawaiRow[]
  overrides?: CustomHolidayOverrides
}): Promise<string> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'SIJALUR — BPS Kabupaten Kuantan Singingi'
  wb.created = new Date()

  populateRekapSheet(wb, params)

  const monthNum = String(params.monthIndex + 1).padStart(2, '0')
  const fileName = `${monthNum}_Rekap_Ceklis_Hari_Lembur_${MONTH_NAMES_ID[params.monthIndex]}_${params.year}.xlsx`
  const buffer = await wb.xlsx.writeBuffer()
  triggerExcelDownload(buffer as ArrayBuffer, fileName)
  return fileName
}

/**
 * Unduh Excel Rekap Ceklis 1 Tahun Penuh (12 Sheet: `01_YYYY` s.d. `12_YYYY`)
 * persis seperti file kerja 01 Ceklist Hari lembur 2026.xlsx BPS Kuantan Singingi.
 */
export async function downloadRekapCeklisYearExcel(params: {
  year: number
  pegawaiList: Pegawai[]
  laporanList: LaporanLembur[]
  includeAllPegawai?: boolean
  filterKategori?: 'ALL' | StatusKepegawaian
  overrides?: CustomHolidayOverrides
}): Promise<string> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'SIJALUR — BPS Kabupaten Kuantan Singingi'
  wb.created = new Date()

  for (let m = 0; m < 12; m++) {
    const rows = buildRekapRowsForMonth({
      year: params.year,
      monthIndex: m,
      pegawaiList: params.pegawaiList,
      laporanList: params.laporanList,
      includeAllPegawai: params.includeAllPegawai,
      filterKategori: params.filterKategori,
    })
    populateRekapSheet(wb, {
      year: params.year,
      monthIndex: m,
      rows,
      overrides: params.overrides,
    })
  }

  const fileName = `Rekap_Ceklis_Hari_Lembur_${params.year}_12_Bulan.xlsx`
  const buffer = await wb.xlsx.writeBuffer()
  triggerExcelDownload(buffer as ArrayBuffer, fileName)
  return fileName
}
