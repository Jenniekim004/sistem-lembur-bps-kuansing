import { BPS_INFO } from '@shared/constants'
import {
  buildLaporanActivityRows,
  formatHariTanggalIndonesia,
  formatMultipleDatesExcel,
  formatTanggalIndonesia,
} from '@backend/services/overtime'
import type { KepalaBpsInfo, LaporanLembur } from '@shared/types'

interface ExcelExportOptions {
  embedUploadedPhotos?: boolean
  kepalaBps?: KepalaBpsInfo
}

const THIN_EDGE = { style: 'thin' as const, color: { argb: 'FF000000' } }

const ALL_THIN_BORDER = {
  top: THIN_EDGE,
  left: THIN_EDGE,
  bottom: THIN_EDGE,
  right: THIN_EDGE,
}

/**
 * Convert an image URL (data URL or Supabase public URL) into a PNG base64 string for ExcelJS.
 * Returns null gracefully if image loading is blocked (e.g., CORS), keeping blank photo rows intact.
 */
async function imageUrlToPngBase64(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const maxW = 720
        const maxH = 480
        let { width, height } = img
        const ratio = Math.min(maxW / (width || 1), maxH / (height || 1), 1)
        width = Math.max(1, Math.round(width * ratio))
        height = Math.max(1, Math.round(height * ratio))

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/png')
        resolve(dataUrl.replace(/^data:image\/png;base64,/, ''))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function sanitizeFilePart(str: string): string {
  return str
    .replace(/[/\\]+/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48)
}

/**
 * Helper to apply continuous thin outer box borders (top, bottom, left on A, right on F)
 * across a full-width merged A..F banner row (Title, A., B., C., D.).
 */
function styleBannerRow(
  ws: import('exceljs').Worksheet,
  rowIdx: number,
  text: string,
  fontSize: number,
  height: number
) {
  ws.mergeCells(`A${rowIdx}:F${rowIdx}`)
  const row = ws.getRow(rowIdx)
  row.height = height
  const first = row.getCell('A')
  first.value = text
  first.font = { name: 'Calibri', size: fontSize, bold: true }
  first.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }

  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = row.getCell(col)
    cell.border = {
      top: THIN_EDGE,
      bottom: THIN_EDGE,
      left: col === 'A' ? THIN_EDGE : undefined,
      right: col === 'F' ? THIN_EDGE : undefined,
    }
  }
}

/**
 * Helper to apply clean outer left (A) & right (F) borders on interior rows inside the outer box.
 */
function applyOuterSideBorders(
  ws: import('exceljs').Worksheet,
  rowIdx: number,
  extra?: { top?: boolean; bottom?: boolean }
) {
  const row = ws.getRow(rowIdx)
  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = row.getCell(col)
    const border: Partial<import('exceljs').Borders> = {}
    if (col === 'A') border.left = THIN_EDGE
    if (col === 'F') border.right = THIN_EDGE
    if (extra?.top) border.top = THIN_EDGE
    if (extra?.bottom) border.bottom = THIN_EDGE
    if (Object.keys(border).length > 0) {
      cell.border = border
    }
  }
}

/**
 * Builds an official BPS Kabupaten Kuantan Singingi Laporan Hasil Lembur Excel workbook (.xlsx)
 * matching Laporan_Lembur_2025.xlsx (Sheet "Laporan (6)" & "Laporan") 100%:
 * - Font Calibri (12pt Bold Title, 11pt Bold centered section headers A/B/C/D, 11pt body, 8pt (1)-(5))
 * - One continuous thin black outer box A1:F[end]
 * - Pure white table headers (no gray fill), exact column widths, exact Section A inner borders
 * - Generous multi-row blank space inside Section C for Foto 1-4 (with optional uploaded photo embedding)
 * - Exact Section D Pengesahan (Mengetahui / Kepala BPS / Pemberi Tugas | Pelaksana Lembur)
 */
export async function buildLaporanLemburWorkbookBuffer(
  laporanItems: LaporanLembur[],
  options: ExcelExportOptions = { embedUploadedPhotos: true }
): Promise<{ buffer: ArrayBuffer; fileName: string }> {
  if (laporanItems.length === 0) {
    throw new Error('Tidak ada data laporan lembur untuk diekspor ke Excel.')
  }

  const ExcelJS = (await import('exceljs')).default
  const sorted = [...laporanItems].sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  const primary = sorted[0]
  const jadwalLabel = formatMultipleDatesExcel(sorted.map((item) => item.tanggal))

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SIJALUR — BPS Kabupaten Kuantan Singingi'
  workbook.created = new Date()

  const sheetName = sanitizeFilePart(primary.nama_pegawai).slice(0, 28) || 'Laporan_Lembur'
  const ws = workbook.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: sorted.length === 1 ? 1 : 0,
      margins: {
        left: 0.55,
        right: 0.55,
        top: 0.6,
        bottom: 0.6,
        header: 0.3,
        footer: 0.3,
      },
    },
  })

  // Exact column widths matching official Laporan_Lembur_2025.xlsx (Laporan (6))
  ws.columns = [
    { key: 'A', width: 4.5 },
    { key: 'B', width: 24.5 },
    { key: 'C', width: 33.5 },
    { key: 'D', width: 3.5 },
    { key: 'E', width: 29.5 },
    { key: 'F', width: 30.5 },
  ]

  const baseFont = { name: 'Calibri', size: 11 }
  const boldFont = { name: 'Calibri', size: 11, bold: true }

  // ROW 1: LAPORAN HASIL LEMBUR
  styleBannerRow(ws, 1, 'LAPORAN HASIL LEMBUR', 12, 30)

  // ROW 2: A. INFORMASI UMUM (Centered, Bold, Boxed)
  styleBannerRow(ws, 2, 'A. INFORMASI UMUM', 11, 20)

  // ROW 3: 1. Pemberi Tugas Lembur | 3. Program/Kegiatan/Output/Komponen/Akun yang membiayai
  const r3 = ws.getRow(3)
  r3.height = 45
  r3.getCell('A').value = '1. '
  r3.getCell('B').value = 'Pemberi Tugas Lembur'
  r3.getCell('C').value = BPS_INFO.kepalaBps.jabatan
  r3.getCell('D').value = '3. '
  r3.getCell('E').value = 'Program/Kegiatan/Output\n/Komponen/Akun yang membiayai'
  r3.getCell('F').value = primary.kode_akun || BPS_INFO.defaultKodeAkun

  r3.getCell('A').border = { left: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r3.getCell('B').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r3.getCell('C').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r3.getCell('D').border = { left: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r3.getCell('E').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r3.getCell('F').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }

  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = r3.getCell(col)
    cell.font = baseFont
    cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }
  }

  // ROW 4: 2. Pelaksana Lembur | 4. Jadwal Lembur
  const r4 = ws.getRow(4)
  r4.height = 30
  r4.getCell('A').value = '2. '
  r4.getCell('B').value = 'Pelaksana Lembur'
  r4.getCell('C').value = primary.nama_pegawai
  r4.getCell('D').value = '4. '
  r4.getCell('E').value = 'Jadwal Lembur'
  r4.getCell('F').value = jadwalLabel

  r4.getCell('A').border = { left: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r4.getCell('B').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r4.getCell('C').border = { right: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r4.getCell('D').border = { left: THIN_EDGE, top: THIN_EDGE, bottom: THIN_EDGE }
  r4.getCell('E').border = { top: THIN_EDGE, bottom: THIN_EDGE }
  r4.getCell('F').border = ALL_THIN_BORDER

  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = r4.getCell(col)
    cell.font = baseFont
    cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }
  }

  // ROW 5: Blank spacer row inside outer box (only left border on A, right border on F)
  ws.getRow(5).height = 14
  applyOuterSideBorders(ws, 5)

  // ROW 6: B. URAIAN KEGIATAN DAN RESUME HASIL LEMBUR (Centered, Bold, Boxed)
  styleBannerRow(ws, 6, 'B. URAIAN KEGIATAN DAN RESUME HASIL LEMBUR', 11, 20)

  // ROW 7: Table Header (Pure white background, thin borders, Calibri 11pt matching screenshot)
  ws.mergeCells('C7:D7')
  const r7 = ws.getRow(7)
  r7.getCell('A').value = 'No'
  r7.getCell('B').value = 'Hari/Tanggal/Waktu'
  r7.getCell('C').value = 'Uraian Kegiatan'
  r7.getCell('E').value = 'Output yang Dicapai'
  r7.getCell('F').value = 'Keterangan'
  r7.height = 20
  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = r7.getCell(col)
    cell.font = baseFont
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    cell.border = ALL_THIN_BORDER
  }

  // ROW 8: Column Numbers (1) (2) (3) (4) (5) in Calibri 8pt
  ws.mergeCells('C8:D8')
  const r8 = ws.getRow(8)
  r8.getCell('A').value = '(1)'
  r8.getCell('B').value = '(2)'
  r8.getCell('C').value = '(3)'
  r8.getCell('E').value = '(4)'
  r8.getCell('F').value = '(5)'
  r8.height = 16
  for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const cell = r8.getCell(col)
    cell.font = { name: 'Calibri', size: 8 }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = ALL_THIN_BORDER
  }

  // ROW 9+: Activity rows per date (clean outer borders matching Laporan (6) screenshot!)
  let currentRow = 9
  for (let i = 0; i < sorted.length; i++) {
    const lap = sorted[i]

    // Date heading row (top border across A..F, left border on A, right border on F — NO cluttered vertical interior borders!)
    ws.mergeCells(`C${currentRow}:D${currentRow}`)
    const dateRow = ws.getRow(currentRow)
    dateRow.getCell('A').value = i + 1
    dateRow.getCell('B').value = formatHariTanggalIndonesia(lap.tanggal)
    dateRow.height = 20
    for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
      const cell = dateRow.getCell(col)
      cell.font = baseFont
      cell.alignment = {
        horizontal: col === 'A' ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      }
      cell.border = {
        top: THIN_EDGE,
        left: col === 'A' ? THIN_EDGE : undefined,
        right: col === 'F' ? THIN_EDGE : undefined,
      }
    }
    currentRow++

    // Activity sub-rows (clean interior matching Laporan (6)!)
    const subRows = buildLaporanActivityRows(lap)
    for (const sub of subRows) {
      ws.mergeCells(`C${currentRow}:D${currentRow}`)
      const row = ws.getRow(currentRow)
      row.getCell('A').value = null
      row.getCell('B').value = sub.waktu
      row.getCell('C').value = sub.uraian
      row.getCell('E').value = sub.output
      row.getCell('F').value = sub.keterangan

      const longestText = Math.max(sub.uraian.length, sub.output.length)
      const estimatedLines = Math.max(2, Math.ceil(longestText / 34))
      row.height = sub.isIshoma ? 20 : Math.max(30, estimatedLines * 15 + 4)

      for (const col of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
        const cell = row.getCell(col)
        cell.font = sub.isIshoma
          ? { name: 'Calibri', size: 11, italic: true }
          : baseFont
        cell.alignment = {
          horizontal: col === 'B' || col === 'F' ? 'center' : 'left',
          vertical: col === 'E' ? 'top' : 'middle',
          wrapText: true,
        }
        cell.border = {
          left: col === 'A' ? THIN_EDGE : undefined,
          right: col === 'F' ? THIN_EDGE : undefined,
        }
      }
      currentRow++
    }
  }

  // SECTION C: C. DOKUMENTASI LEMBUR (Centered, Bold, Boxed top & bottom!)
  styleBannerRow(ws, currentRow, 'C. DOKUMENTASI LEMBUR', 11, 18)
  currentRow++

  const PHOTO_BLOCK_ROWS_PRIMARY = 14 // Generous space for Foto 1 & Foto 2
  const PHOTO_BLOCK_ROWS_SECONDARY = 12 // Generous extra space for Foto 3 & Foto 4

  for (const lap of sorted) {
    // Tanggal heading (Centered, Bold, inside outer left/right border)
    ws.mergeCells(`A${currentRow}:F${currentRow}`)
    const tglRow = ws.getRow(currentRow)
    tglRow.height = 18
    tglRow.getCell('A').value = `Tanggal ${formatTanggalIndonesia(lap.tanggal)}`
    tglRow.getCell('A').font = boldFont
    tglRow.getCell('A').alignment = { horizontal: 'center', vertical: 'middle' }
    applyOuterSideBorders(ws, currentRow)
    currentRow++

    // Foto 1 & Foto 2 label row (shown clearly when no photos embedded, or clean spacer when embedded)
    ws.mergeCells(`B${currentRow}:C${currentRow}`)
    ws.mergeCells(`E${currentRow}:F${currentRow}`)
    const labelRow1 = ws.getRow(currentRow)
    labelRow1.height = 16
    if (!options.embedUploadedPhotos || lap.foto_urls.length === 0) {
      labelRow1.getCell('B').value = 'Foto 1'
      labelRow1.getCell('E').value = 'Foto 2'
      labelRow1.getCell('B').font = baseFont
      labelRow1.getCell('E').font = baseFont
      labelRow1.getCell('B').alignment = { horizontal: 'center', vertical: 'middle' }
      labelRow1.getCell('E').alignment = { horizontal: 'center', vertical: 'middle' }
    }
    applyOuterSideBorders(ws, currentRow)
    currentRow++

    // Spacious blank rows inside outer box for Foto 1 & Foto 2
    const photo1StartRow = currentRow
    for (let r = 0; r < PHOTO_BLOCK_ROWS_PRIMARY; r++) {
      ws.getRow(currentRow).height = 15.75
      applyOuterSideBorders(ws, currentRow)
      currentRow++
    }

    if (options.embedUploadedPhotos && lap.foto_urls.length > 0) {
      const [foto1Url, foto2Url, foto3Url, foto4Url] = lap.foto_urls
      if (foto1Url) {
        const b64 = await imageUrlToPngBase64(foto1Url)
        if (b64) {
          const imgId = workbook.addImage({ base64: b64, extension: 'png' })
          ws.addImage(imgId, `B${photo1StartRow}:C${photo1StartRow + PHOTO_BLOCK_ROWS_PRIMARY - 2}`)
        }
      }
      if (foto2Url) {
        const b64 = await imageUrlToPngBase64(foto2Url)
        if (b64) {
          const imgId = workbook.addImage({ base64: b64, extension: 'png' })
          ws.addImage(imgId, `E${photo1StartRow}:F${photo1StartRow + PHOTO_BLOCK_ROWS_PRIMARY - 2}`)
        }
      }

      // Secondary photo block (Foto 3 & Foto 4 — generous blank rows ready for pasting or viewing extra photos!)
      ws.mergeCells(`B${currentRow}:C${currentRow}`)
      ws.mergeCells(`E${currentRow}:F${currentRow}`)
      const labelRow2 = ws.getRow(currentRow)
      labelRow2.height = 16
      if (!foto3Url && !foto4Url) {
        labelRow2.getCell('B').value = 'Foto 3'
        labelRow2.getCell('E').value = 'Foto 4'
        labelRow2.getCell('B').font = baseFont
        labelRow2.getCell('E').font = baseFont
        labelRow2.getCell('B').alignment = { horizontal: 'center', vertical: 'middle' }
        labelRow2.getCell('E').alignment = { horizontal: 'center', vertical: 'middle' }
      }
      applyOuterSideBorders(ws, currentRow)
      currentRow++

      const photo3StartRow = currentRow
      for (let r = 0; r < PHOTO_BLOCK_ROWS_SECONDARY; r++) {
        ws.getRow(currentRow).height = 15.75
        applyOuterSideBorders(ws, currentRow)
        currentRow++
      }

      if (foto3Url) {
        const b64 = await imageUrlToPngBase64(foto3Url)
        if (b64) {
          const imgId = workbook.addImage({ base64: b64, extension: 'png' })
          ws.addImage(imgId, `B${photo3StartRow}:C${photo3StartRow + PHOTO_BLOCK_ROWS_SECONDARY - 2}`)
        }
      }
      if (foto4Url) {
        const b64 = await imageUrlToPngBase64(foto4Url)
        if (b64) {
          const imgId = workbook.addImage({ base64: b64, extension: 'png' })
          ws.addImage(imgId, `E${photo3StartRow}:F${photo3StartRow + PHOTO_BLOCK_ROWS_SECONDARY - 2}`)
        }
      }
    } else {
      // Blank photo template mode: reserve generous Foto 3 & Foto 4 space too
      ws.mergeCells(`B${currentRow}:C${currentRow}`)
      ws.mergeCells(`E${currentRow}:F${currentRow}`)
      const labelRow2 = ws.getRow(currentRow)
      labelRow2.height = 16
      labelRow2.getCell('B').value = 'Foto 3'
      labelRow2.getCell('E').value = 'Foto 4'
      labelRow2.getCell('B').font = baseFont
      labelRow2.getCell('E').font = baseFont
      labelRow2.getCell('B').alignment = { horizontal: 'center', vertical: 'middle' }
      labelRow2.getCell('E').alignment = { horizontal: 'center', vertical: 'middle' }
      applyOuterSideBorders(ws, currentRow)
      currentRow++

      for (let r = 0; r < PHOTO_BLOCK_ROWS_SECONDARY; r++) {
        ws.getRow(currentRow).height = 15.75
        applyOuterSideBorders(ws, currentRow)
        currentRow++
      }
    }
  }

  // SECTION D: D. PENGESAHAN LAPORAN LEMBUR (Centered, Bold, Boxed)
  styleBannerRow(ws, currentRow, 'D. PENGESAHAN LAPORAN LEMBUR', 11, 18)
  currentRow++

  // Signature headings inside continuous outer box
  ws.mergeCells(`B${currentRow}:C${currentRow}`)
  ws.mergeCells(`E${currentRow}:F${currentRow}`)
  ws.getRow(currentRow).height = 16
  ws.getCell(`B${currentRow}`).value = 'Mengetahui :'
  ws.getCell(`E${currentRow}`).value = 'Pelaksana Lembur'
  ws.getCell(`B${currentRow}`).font = baseFont
  ws.getCell(`E${currentRow}`).font = baseFont
  ws.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getCell(`E${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  applyOuterSideBorders(ws, currentRow, { top: true })
  currentRow++

  ws.mergeCells(`B${currentRow}:C${currentRow}`)
  ws.getRow(currentRow).height = 15
  ws.getCell(`B${currentRow}`).value = BPS_INFO.kepalaBps.jabatan
  ws.getCell(`B${currentRow}`).font = baseFont
  ws.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  applyOuterSideBorders(ws, currentRow)
  currentRow++

  ws.mergeCells(`B${currentRow}:C${currentRow}`)
  ws.getRow(currentRow).height = 15
  ws.getCell(`B${currentRow}`).value = 'Pemberi Tugas'
  ws.getCell(`B${currentRow}`).font = baseFont
  ws.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  applyOuterSideBorders(ws, currentRow)
  currentRow++

  // 3 blank rows for signatures (matching R46-R48 of Laporan (6))
  for (let s = 0; s < 3; s++) {
    ws.getRow(currentRow).height = 16
    applyOuterSideBorders(ws, currentRow)
    currentRow++
  }

  const kepala = options.kepalaBps ?? BPS_INFO.kepalaBps

  // Names row (Bold + Underline, centered — matching R49 of Laporan (6))
  ws.mergeCells(`B${currentRow}:C${currentRow}`)
  ws.mergeCells(`E${currentRow}:F${currentRow}`)
  ws.getRow(currentRow).height = 16
  ws.getCell(`B${currentRow}`).value = kepala.nama
  ws.getCell(`E${currentRow}`).value = primary.nama_pegawai
  ws.getCell(`B${currentRow}`).font = { name: 'Calibri', size: 11, bold: true, underline: true }
  ws.getCell(`E${currentRow}`).font = { name: 'Calibri', size: 11, bold: true, underline: true }
  ws.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getCell(`E${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  applyOuterSideBorders(ws, currentRow)
  currentRow++

  // NIP row (closes the bottom border of the entire outer rectangle!)
  ws.mergeCells(`B${currentRow}:C${currentRow}`)
  ws.mergeCells(`E${currentRow}:F${currentRow}`)
  ws.getRow(currentRow).height = 16
  ws.getCell(`B${currentRow}`).value = `NIP. ${kepala.nip}`
  ws.getCell(`E${currentRow}`).value = `NIP. ${primary.nip_pegawai}`
  ws.getCell(`B${currentRow}`).font = baseFont
  ws.getCell(`E${currentRow}`).font = baseFont
  ws.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getCell(`E${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' }
  applyOuterSideBorders(ws, currentRow, { bottom: true })

  // Set exact print area matching A1:F[lastRow]
  ws.pageSetup.printArea = `A1:F${currentRow}`

  const rawBuffer = await workbook.xlsx.writeBuffer()
  const arrayBuffer =
    rawBuffer instanceof ArrayBuffer
      ? rawBuffer
      : (rawBuffer as Uint8Array).buffer.slice(
          (rawBuffer as Uint8Array).byteOffset,
          (rawBuffer as Uint8Array).byteOffset + (rawBuffer as Uint8Array).byteLength
        )

  const dateTag =
    sorted.length === 1
      ? sorted[0].tanggal
      : `${sorted[0].tanggal}_sd_${sorted[sorted.length - 1].tanggal}`
  const fileName = `Laporan_Lembur_${sanitizeFilePart(primary.nama_pegawai)}_${dateTag}.xlsx`

  return { buffer: arrayBuffer as ArrayBuffer, fileName }
}

/**
 * Triggers browser download of the generated BPS Laporan Hasil Lembur .xlsx file.
 */
export async function downloadLaporanLemburExcel(
  laporanItems: LaporanLembur[],
  options: ExcelExportOptions = { embedUploadedPhotos: true }
): Promise<string> {
  const { buffer, fileName } = await buildLaporanLemburWorkbookBuffer(laporanItems, options)
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  return fileName
}
