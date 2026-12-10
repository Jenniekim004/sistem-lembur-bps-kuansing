import { BPS_INFO } from '@shared/constants'
import {
  formatBulanTahunSpkl,
  formatGolonganSptpl,
  formatHariSlashTanggal,
  formatHoursSptplNumber,
  formatPermintaanDatesWord,
  formatTanggalIndonesia,
  getTahunFromIso,
} from '@backend/services/overtime'
import type {
  KepalaBpsInfo,
  PermintaanLembur,
  SptplPegawaiEntry,
  StatusKepegawaian,
} from '@shared/types'

// Exact A4 dimensions in twips (matching SPTPL/SPKL office XML: 11909 x 16834)
const A4_WIDTH = 11909
const A4_HEIGHT = 16834

// Exact SPTPL & SPKL page margins from office Word XML (left 2.5cm, right 2.1cm, clean header/footer clearance)
const LETTER_MARGIN_LEFT = 1420
const LETTER_MARGIN_RIGHT = 1220
const LETTER_MARGIN_TOP = 1920
const LETTER_MARGIN_BOTTOM = 1280
const LETTER_HEADER_DIST = 520
const LETTER_FOOTER_DIST = 400

// Exact Form Permintaan Lembur dimensions from Form_lembur_2026_-_TU___2026.docx
const FORM_TABLE_WIDTH = 10065
const FORM_LEFT_COL = 1956
const FORM_RIGHT_COL = 8109

const FONT_ARIAL = 'Arial'
const FONT_CALIBRI = 'Calibri'
const FONT_KOP = 'Century Gothic'
const FONT_FOOTER = 'Arial Narrow'

const CELL_PADDING_SPTPL = {
  top: 90,
  bottom: 90,
  left: 110,
  right: 110,
}

function getBorderPresets(docx: typeof import('docx')) {
  const noneEdge = { style: docx.BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const thinBlack = { style: docx.BorderStyle.SINGLE, size: 4, color: '000000' }
  const mediumBlack = { style: docx.BorderStyle.SINGLE, size: 10, color: '000000' }
  const noBorders = {
    top: noneEdge,
    bottom: noneEdge,
    left: noneEdge,
    right: noneEdge,
    insideHorizontal: noneEdge,
    insideVertical: noneEdge,
  }
  const allThinBorders = {
    top: thinBlack,
    bottom: thinBlack,
    left: thinBlack,
    right: thinBlack,
    insideHorizontal: thinBlack,
    insideVertical: thinBlack,
  }
  return { noneEdge, thinBlack, mediumBlack, noBorders, allThinBorders }
}

function splitLines(text: string): string[] {
  const normalized = (text || '—').replace(/\r\n/g, '\n')
  return normalized.split('\n')
}

function sanitizeFilePart(str: string): string {
  return str
    .replace(/[/\\]+/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .slice(0, 56)
}

async function fetchLetterLogoBytes(): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null
  try {
    const res = await fetch(BPS_INFO.logoPath)
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    return new Uint8Array(buf)
  } catch {
    return null
  }
}

function triggerDocxDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/**
 * Exact BPS Kabupaten Kuantan Singingi Word Header (matching header1.xml):
 * - Emblem logo (/logo-bps.png, no text underneath) left cell 2333 twips (~104x81 px)
 * - Century Gothic 21pt Bold "BADAN PUSAT STATISTIK"
 * - Century Gothic 14pt Bold wide-tracked "KABUPATEN KUANTAN SINGINGI"
 * - No divider line underneath.
 */
async function createBpsHeader(
  docx: typeof import('docx'),
  logoBytes: Uint8Array | null
) {
  const {
    Header,
    Paragraph,
    TextRun,
    ImageRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    VerticalAlign,
    AlignmentType,
  } = docx

  const { noBorders } = getBorderPresets(docx)

  const logoChildren = logoBytes
    ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [
            new ImageRun({
              type: 'png',
              data: logoBytes,
              transformation: { width: 102, height: 79 },
            }),
          ],
        }),
      ]
    : [new Paragraph({ children: [] })]

  const headerTable = new Table({
    width: { size: 9511, type: WidthType.DXA },
    columnWidths: [2240, 7271],
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2240, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: noBorders,
            children: logoChildren,
          }),
          new TableCell({
            width: { size: 7271, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: noBorders,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: BPS_INFO.instansi,
                    font: FONT_KOP,
                    size: 40, // 20pt Bold Century Gothic (fits single crisp line)
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: BPS_INFO.satker,
                    font: FONT_KOP,
                    size: 26, // 13pt Bold Century Gothic with wide letter tracking
                    bold: true,
                    characterSpacing: 86,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  })

  return new Header({ children: [headerTable] })
}

/**
 * Exact BPS Kabupaten Kuantan Singingi Word Footer (matching footer2.xml):
 * Arial Narrow 9pt centered, 3 lines with underlined Homepage URL.
 */
function createBpsFooter(docx: typeof import('docx')) {
  const { Footer, Paragraph, TextRun, AlignmentType, UnderlineType } = docx
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 15 },
        children: [
          new TextRun({
            text: BPS_INFO.footerLine1,
            font: FONT_FOOTER,
            size: 18, // 9pt
            color: '000000',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 15 },
        children: [
          new TextRun({
            text: BPS_INFO.footerLine2,
            font: FONT_FOOTER,
            size: 18,
            color: '000000',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: BPS_INFO.footerHomepageLabel,
            font: FONT_FOOTER,
            size: 18,
            color: '000000',
          }),
          new TextRun({
            text: BPS_INFO.footerHomepageUrl,
            font: FONT_FOOTER,
            size: 18,
            underline: { type: UnderlineType.SINGLE },
            color: '000000',
          }),
          new TextRun({
            text: `  ${BPS_INFO.footerEmail}`,
            font: FONT_FOOTER,
            size: 18,
            color: '000000',
          }),
        ],
      }),
    ],
  })
}

/* ============================================================================
   1. FORM PERMINTAAN LEMBUR (.docx)
   Exact mirror of Form_lembur_2026_-_TU___2026.docx:
   - Calibri 14pt Bold title, Calibri 11pt body
   - Single outer rectangle box, NO vertical divider anywhere
   - ONLY 2 horizontal lines: thin below title + slightly bolder below Kepada Yth / Dari
   - Centered 2-column signature block with underlined regular names
   ============================================================================ */
export async function buildPermintaanLemburDocxBlob(
  permintaan: PermintaanLembur,
  kepalaBps?: KepalaBpsInfo
): Promise<{ blob: Blob; fileName: string }> {
  const docx = await import('docx')
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    VerticalAlign,
    UnderlineType,
  } = docx

  const { noneEdge, thinBlack, mediumBlack, noBorders } = getBorderPresets(docx)
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const tanggalPhrase = formatPermintaanDatesWord(
    permintaan.tanggal_list,
    permintaan.tanggal_mulai,
    permintaan.tanggal_selesai
  )

  const namaParagraphs =
    permintaan.pegawai_list.length <= 1
      ? [
          new Paragraph({
            spacing: { before: 100, after: 180 },
            children: [
              new TextRun({
                text: `: ${permintaan.pegawai_list[0]?.nama ?? '—'}`,
                font: FONT_CALIBRI,
                size: 22,
              }),
            ],
          }),
        ]
      : permintaan.pegawai_list.map(
          (peg, idx) =>
            new Paragraph({
              spacing: {
                before: idx === 0 ? 100 : 20,
                after: idx === permintaan.pegawai_list.length - 1 ? 180 : 30,
              },
              children: [
                new TextRun({
                  text: idx === 0 ? `: ${idx + 1}. ${peg.nama}` : `  ${idx + 1}. ${peg.nama}`,
                  font: FONT_CALIBRI,
                  size: 22,
                }),
              ],
            })
        )

  // Borderless 2-column centered signature table inside bottom box (matching XML gridCol 4919/4920)
  const sigTable = new Table({
    width: { size: 9640, type: WidthType.DXA },
    columnWidths: [4820, 4820],
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 4820, type: WidthType.DXA },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'Mengetahui,', font: FONT_CALIBRI, size: 22 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 1280 },
                children: [
                  new TextRun({ text: BPS_INFO.kepalaBps.jabatan, font: FONT_CALIBRI, size: 22 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: kepala.nama,
                    font: FONT_CALIBRI,
                    size: 22,
                    underline: { type: UnderlineType.SINGLE },
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({ text: `NIP. ${kepala.nip}`, font: FONT_CALIBRI, size: 22 }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 4820, type: WidthType.DXA },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: `${BPS_INFO.kota}, ${formatTanggalIndonesia(permintaan.tanggal_form)}`,
                    font: FONT_CALIBRI,
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 1280 },
                children: [new TextRun({ text: permintaan.dari, font: FONT_CALIBRI, size: 22 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: permintaan.penandatangan_nama,
                    font: FONT_CALIBRI,
                    size: 22,
                    underline: { type: UnderlineType.SINGLE },
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `NIP. ${permintaan.penandatangan_nip}`,
                    font: FONT_CALIBRI,
                    size: 22,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  })

  const outerBoxBorders = {
    top: mediumBlack,
    bottom: thinBlack,
    left: thinBlack,
    right: thinBlack,
    insideHorizontal: noneEdge,
    insideVertical: noneEdge,
  }

  const boxedTable = new Table({
    width: { size: FORM_TABLE_WIDTH, type: WidthType.DXA },
    columnWidths: [FORM_LEFT_COL, FORM_RIGHT_COL],
    borders: outerBoxBorders,
    rows: [
      // Row 1: FORM PERMINTAAN LEMBUR (14pt Bold centered, thin bottom line)
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            margins: { top: 140, bottom: 260, left: 160, right: 160 },
            borders: {
              top: mediumBlack,
              left: thinBlack,
              right: thinBlack,
              bottom: thinBlack,
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({
                    text: 'FORM PERMINTAAN LEMBUR',
                    font: FONT_CALIBRI,
                    size: 28, // 14pt Bold matching exact XML
                    bold: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 2: Kepada Yth & Dari (NO vertical divider! Crisp bottom horizontal line)
      new TableRow({
        children: [
          new TableCell({
            width: { size: FORM_LEFT_COL, type: WidthType.DXA },
            margins: { top: 120, bottom: 120, left: 160, right: 80 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: thinBlack,
              left: thinBlack,
              right: noneEdge,
              bottom: mediumBlack,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 120, line: 340 },
                children: [new TextRun({ text: 'Kepada Yth', font: FONT_CALIBRI, size: 22 })],
              }),
              new Paragraph({
                spacing: { before: 60, after: 60, line: 340 },
                children: [new TextRun({ text: 'Dari', font: FONT_CALIBRI, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: FORM_RIGHT_COL, type: WidthType.DXA },
            margins: { top: 120, bottom: 120, left: 80, right: 160 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: thinBlack,
              left: noneEdge,
              right: thinBlack,
              bottom: mediumBlack,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 120, line: 340 },
                children: [
                  new TextRun({
                    text: `: ${BPS_INFO.kepalaBps.jabatan}`,
                    font: FONT_CALIBRI,
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 60, after: 60, line: 340 },
                children: [
                  new TextRun({ text: `: ${permintaan.dari}`, font: FONT_CALIBRI, size: 22 }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 3: Intro line (NO bottom border)
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            margins: { top: 160, bottom: 100, left: 160, right: 160 },
            borders: {
              top: mediumBlack,
              left: thinBlack,
              right: thinBlack,
              bottom: noneEdge,
            },
            children: [
              new Paragraph({
                indent: { left: 720 },
                spacing: { before: 60, after: 120 },
                children: [
                  new TextRun({
                    text: 'Dengan ini diberitahukan bahwa pegawai atas nama:',
                    font: FONT_CALIBRI,
                    size: 22,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 4: Nama (NO inner borders)
      new TableRow({
        children: [
          new TableCell({
            width: { size: FORM_LEFT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 160, right: 80 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: thinBlack,
              right: noneEdge,
            },
            children: [
              new Paragraph({
                spacing: { before: 100, after: 180 },
                children: [new TextRun({ text: 'Nama', font: FONT_CALIBRI, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: FORM_RIGHT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 80, right: 160 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: noneEdge,
              right: thinBlack,
            },
            children: namaParagraphs,
          }),
        ],
      }),
      // Row 5: Pada tanggal (NO inner borders)
      new TableRow({
        children: [
          new TableCell({
            width: { size: FORM_LEFT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 160, right: 80 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: thinBlack,
              right: noneEdge,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 180 },
                children: [new TextRun({ text: 'Pada tanggal', font: FONT_CALIBRI, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: FORM_RIGHT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 80, right: 160 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: noneEdge,
              right: thinBlack,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 180 },
                children: [
                  new TextRun({ text: `: ${tanggalPhrase}`, font: FONT_CALIBRI, size: 22 }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 6: Kegiatan (NO inner borders)
      new TableRow({
        children: [
          new TableCell({
            width: { size: FORM_LEFT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 160, right: 80 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: thinBlack,
              right: noneEdge,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 180 },
                children: [new TextRun({ text: 'Kegiatan', font: FONT_CALIBRI, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: FORM_RIGHT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 40, left: 80, right: 160 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: noneEdge,
              right: thinBlack,
            },
            children: splitLines(permintaan.kegiatan).map(
              (line, i, arr) =>
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  indent: { left: 180, hanging: 180 },
                  spacing: {
                    before: i === 0 ? 60 : 20,
                    after: i === arr.length - 1 ? 180 : 30,
                  },
                  children: [
                    new TextRun({
                      text: i === 0 ? `: ${line}` : line,
                      font: FONT_CALIBRI,
                      size: 22,
                    }),
                  ],
                })
            ),
          }),
        ],
      }),
      // Row 7: Alasan (NO inner borders — open into closing paragraph just like Screenshot 1!)
      new TableRow({
        children: [
          new TableCell({
            width: { size: FORM_LEFT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 260, left: 160, right: 80 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: thinBlack,
              right: noneEdge,
            },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 180 },
                children: [new TextRun({ text: 'Alasan', font: FONT_CALIBRI, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: FORM_RIGHT_COL, type: WidthType.DXA },
            margins: { top: 40, bottom: 260, left: 80, right: 160 },
            verticalAlign: VerticalAlign.TOP,
            borders: {
              top: noneEdge,
              bottom: noneEdge,
              left: noneEdge,
              right: thinBlack,
            },
            children: splitLines(permintaan.alasan).map(
              (line, i, arr) =>
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  indent: { left: 180, hanging: 180 },
                  spacing: {
                    before: i === 0 ? 60 : 20,
                    after: i === arr.length - 1 ? 180 : 30,
                  },
                  children: [
                    new TextRun({
                      text: i === 0 ? `: ${line}` : line,
                      font: FONT_CALIBRI,
                      size: 22,
                    }),
                  ],
                })
            ),
          }),
        ],
      }),
      // Row 8: Closing + Centered 2-column Signature Block (closes outer rectangle bottom!)
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            margins: { top: 380, bottom: 320, left: 180, right: 180 },
            borders: {
              top: noneEdge,
              left: thinBlack,
              right: thinBlack,
              bottom: thinBlack,
            },
            children: [
              new Paragraph({
                indent: { left: 720 },
                spacing: { before: 120, after: 560 },
                children: [
                  new TextRun({
                    text: 'Demikian, atas perhatiannya diucapkan terima kasih.',
                    font: FONT_CALIBRI,
                    size: 22,
                  }),
                ],
              }),
              sigTable,
            ],
          }),
        ],
      }),
    ],
  })

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH, height: A4_HEIGHT },
            margin: { top: 1120, bottom: 1120, left: 920, right: 920 },
          },
        },
        children: [boxedTable],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const fileName = `Form_Permintaan_Lembur_${sanitizeFilePart(permintaan.dari)}_${permintaan.tanggal_mulai}.docx`
  return { blob, fileName }
}

export async function downloadPermintaanLemburWord(
  permintaan: PermintaanLembur,
  kepalaBps?: KepalaBpsInfo
): Promise<string> {
  const { blob, fileName } = await buildPermintaanLemburDocxBlob(permintaan, kepalaBps)
  triggerDocxDownload(blob, fileName)
  return fileName
}

/* ============================================================================
   2. SURAT PERINTAH KERJA LEMBUR — SPKL (.docx)
   Exact mirror of SPKL__September__2026.doc (Screenshot 5) + optional Lampiran
   ============================================================================ */
export async function buildSpklDocxBlob(
  permintaan: PermintaanLembur,
  kepalaBps?: KepalaBpsInfo,
  includeLampiran = false,
  logoBytesOverride?: Uint8Array | null
): Promise<{ blob: Blob; fileName: string }> {
  const docx = await import('docx')
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    VerticalAlign,
  } = docx

  const { noBorders, allThinBorders } = getBorderPresets(docx)
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const logoBytes =
    logoBytesOverride !== undefined ? logoBytesOverride : await fetchLetterLogoBytes()
  const header = await createBpsHeader(docx, logoBytes)
  const footer = createBpsFooter(docx)

  const nomorSpkl = permintaan.nomor_spkl?.trim() || BPS_INFO.spklNomorPlaceholder
  const tanggalSpkl = permintaan.tanggal_spkl || permintaan.tanggal_form
  const bulanTahun = formatBulanTahunSpkl(permintaan.tanggal_mulai)
  const tahun = getTahunFromIso(permintaan.tanggal_mulai)

  const buildKpaSigTable = () =>
    new Table({
      width: { size: 9511, type: WidthType.DXA },
      columnWidths: [4950, 4561],
      borders: noBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 4950, type: WidthType.DXA },
              borders: noBorders,
              children: [new Paragraph({ children: [] })],
            }),
            new TableCell({
              width: { size: 4561, type: WidthType.DXA },
              borders: noBorders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 30 },
                  children: [
                    new TextRun({
                      text: `${BPS_INFO.kota}, ${formatTanggalIndonesia(tanggalSpkl)}`,
                      font: FONT_ARIAL,
                      size: 20, // 10pt
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 30 },
                  children: [
                    new TextRun({
                      text: BPS_INFO.kepalaBps.jabatanKpa,
                      font: FONT_ARIAL,
                      size: 20,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 1120 },
                  children: [
                    new TextRun({ text: BPS_INFO.satkerShort, font: FONT_ARIAL, size: 20 }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 25 },
                  children: [new TextRun({ text: kepala.nama, font: FONT_ARIAL, size: 20 })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [new TextRun({ text: `NIP ${kepala.nip}`, font: FONT_ARIAL, size: 20 })],
                }),
              ],
            }),
          ],
        }),
      ],
    })

  const bodyChildren: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 280, after: 50 },
      children: [
        new TextRun({
          text: 'SURAT PERINTAH KERJA LEMBUR',
          font: FONT_ARIAL,
          size: 22, // 11pt Bold
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 480 },
      children: [
        new TextRun({
          text: `NOMOR: ${nomorSpkl}`,
          font: FONT_ARIAL,
          size: 20, // 10pt Regular
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 680 },
      spacing: { before: 0, after: 220, line: 340 },
      children: [
        new TextRun({
          text: `Menunjuk Surat Edaran Direktur Jenderal Perbendaharaan Nomor SE 34/PB/2013 tentang Tata Cara Administrasi Kehadiran dan Pelaporan Pelaksanaan Kerja Lembur, kami menugaskan pegawai yang namanya tercantum dalam Surat Pernyataan Tanggung Jawab Perintah Lembur (SPTPL) sebagaimana tercantum dalam Lampiran Surat Perintah ini untuk melaksanakan kerja lembur di Bulan ${bulanTahun} pada hari/tanggal sebagaimana tersebut dalam SPTPL.`,
          font: FONT_ARIAL,
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 680 },
      spacing: { before: 0, after: 220, line: 340 },
      children: [
        new TextRun({
          text: `Segala biaya yang timbul berkenaan dengan pelaksanaan kerja lembur tersebut dibebankan pada DIPA Kantor ${BPS_INFO.satkerFull} Tahun ${tahun}.`,
          font: FONT_ARIAL,
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 680 },
      spacing: { before: 0, after: 960, line: 340 },
      children: [
        new TextRun({
          text: 'Demikian untuk dapat dilaksanakan dengan penuh tanggung jawab dengan tetap menjaga integritas dan kode etik pegawai.',
          font: FONT_ARIAL,
          size: 20,
        }),
      ],
    }),
    buildKpaSigTable(),
  ]

  // Optional Page 2: Lampiran Daftar Pegawai
  if (includeLampiran && permintaan.pegawai_list.length > 0) {
    const colWidths = [600, 3100, 900, 3411, 1500]
    bodyChildren.push(
      new Paragraph({
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 40 },
        children: [
          new TextRun({
            text: 'LAMPIRAN SURAT PERINTAH KERJA LEMBUR (SPKL)',
            font: FONT_ARIAL,
            size: 22,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 260 },
        children: [new TextRun({ text: `NOMOR: ${nomorSpkl}`, font: FONT_ARIAL, size: 20 })],
      }),
      new Paragraph({
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({ text: 'Unit Pengaju: ', font: FONT_ARIAL, size: 20, bold: true }),
          new TextRun({ text: permintaan.dari, font: FONT_ARIAL, size: 20 }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({ text: 'Hari / Tanggal Lembur: ', font: FONT_ARIAL, size: 20, bold: true }),
          new TextRun({
            text: formatPermintaanDatesWord(
              permintaan.tanggal_list,
              permintaan.tanggal_mulai,
              permintaan.tanggal_selesai
            ),
            font: FONT_ARIAL,
            size: 20,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: 200 },
        children: [
          new TextRun({ text: 'Kegiatan: ', font: FONT_ARIAL, size: 20, bold: true }),
          new TextRun({ text: permintaan.kegiatan, font: FONT_ARIAL, size: 20 }),
        ],
      }),
      new Table({
        width: { size: 9511, type: WidthType.DXA },
        columnWidths: colWidths,
        borders: allThinBorders,
        rows: [
          new TableRow({
            tableHeader: true,
            children: ['NO.', 'NAMA / NIP', 'GOL.', 'JABATAN', 'STATUS'].map(
              (heading, idx) =>
                new TableCell({
                  width: { size: colWidths[idx], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({ text: heading, font: FONT_ARIAL, size: 19, bold: true }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          ...permintaan.pegawai_list.map(
            (p, i) =>
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: colWidths[0], type: WidthType.DXA },
                    margins: CELL_PADDING_SPTPL,
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [new TextRun({ text: String(i + 1), font: FONT_ARIAL, size: 19 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: colWidths[1], type: WidthType.DXA },
                    margins: CELL_PADDING_SPTPL,
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        spacing: { before: 0, after: 20 },
                        children: [
                          new TextRun({ text: p.nama, font: FONT_ARIAL, size: 19, bold: true }),
                        ],
                      }),
                      new Paragraph({
                        spacing: { before: 0, after: 0 },
                        children: [new TextRun({ text: p.nip, font: FONT_ARIAL, size: 18 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: colWidths[2], type: WidthType.DXA },
                    margins: CELL_PADDING_SPTPL,
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [new TextRun({ text: p.golongan, font: FONT_ARIAL, size: 19 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: colWidths[3], type: WidthType.DXA },
                    margins: CELL_PADDING_SPTPL,
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [new TextRun({ text: p.jabatan, font: FONT_ARIAL, size: 19 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: colWidths[4], type: WidthType.DXA },
                    margins: CELL_PADDING_SPTPL,
                    verticalAlign: VerticalAlign.CENTER,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({ text: p.status_kepegawaian, font: FONT_ARIAL, size: 19 }),
                        ],
                      }),
                    ],
                  }),
                ],
              })
          ),
        ],
      }),
      new Paragraph({ spacing: { before: 360, after: 0 }, children: [] }),
      buildKpaSigTable()
    )
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH, height: A4_HEIGHT },
            margin: {
              top: LETTER_MARGIN_TOP,
              bottom: LETTER_MARGIN_BOTTOM,
              left: LETTER_MARGIN_LEFT,
              right: LETTER_MARGIN_RIGHT,
              header: LETTER_HEADER_DIST,
              footer: LETTER_FOOTER_DIST,
            },
          },
        },
        headers: { default: header },
        footers: { default: footer },
        children: bodyChildren,
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const fileName = `SPKL_${sanitizeFilePart(nomorSpkl)}.docx`
  return { blob, fileName }
}

export async function downloadSpklWord(
  permintaan: PermintaanLembur,
  kepalaBps?: KepalaBpsInfo,
  includeLampiran = false
): Promise<string> {
  const { blob, fileName } = await buildSpklDocxBlob(permintaan, kepalaBps, includeLampiran)
  triggerDocxDownload(blob, fileName)
  return fileName
}

/* ============================================================================
   3. SPTPL PNS / PPPK (.docx)
   Exact mirror of SPTPL__September_2026.docx & SPTPL_September_2026_PPPK.docx:
   - Century Gothic Kop Surat + Arial Narrow Footer
   - Arial 10pt (sz=20) body, 1.5 line spacing on intro & table headers
   - NOMOR : ... REGULAR (not bold!) matching exact Word XML
   - Exact 9511-twip 6-column table:
     * PNS: [585, 2763, 720, 1440, 1080, 2923], header "GOL.", Roman GOL ("II", "III", "IV")
     * PPPK: [585, 2493, 810, 1620, 1080, 2923], header "GOL", grade ("VII", "IX")
   ============================================================================ */
export interface SptplWordPayload {
  nomorSurat: string
  tanggalSurat: string
  tanggalLembur: string
  kategori: StatusKepegawaian
  daftarPegawai: SptplPegawaiEntry[]
}

export async function buildSptplDocxBlob(
  payload: SptplWordPayload,
  kepalaBps?: KepalaBpsInfo,
  logoBytesOverride?: Uint8Array | null
): Promise<{ blob: Blob; fileName: string }> {
  const docx = await import('docx')
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    VerticalAlign,
  } = docx

  const { noBorders, allThinBorders } = getBorderPresets(docx)
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const logoBytes =
    logoBytesOverride !== undefined ? logoBytesOverride : await fetchLetterLogoBytes()
  const header = await createBpsHeader(docx, logoBytes)
  const footer = createBpsFooter(docx)

  const defaultNomor =
    payload.kategori === 'PPPK'
      ? BPS_INFO.sptplNomorPlaceholderPppk
      : BPS_INFO.sptplNomorPlaceholderPns
  const nomorSurat = payload.nomorSurat.trim() || defaultNomor

  // Exact 6-column widths summing to 9511 twips from the actual office .docx XML!
  const colWidths =
    payload.kategori === 'PNS'
      ? [585, 2763, 720, 1440, 1080, 2923]
      : [585, 2493, 810, 1620, 1080, 2923]

  const headers = [
    'NO.',
    'NAMA/NIP',
    payload.kategori === 'PNS' ? 'GOL.' : 'GOL',
    'JABATAN',
    'JUMLAH JAM KERJA LEMBUR',
    'URAIAN PEKERJAAN LEMBUR',
  ]

  const dataRows =
    payload.daftarPegawai.length === 0
      ? [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 6,
                margins: { top: 200, bottom: 200, left: 120, right: 120 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: `Tidak ada data laporan lembur kategori ${payload.kategori} pada tanggal ini.`,
                        font: FONT_ARIAL,
                        size: 20,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ]
      : payload.daftarPegawai.map(
          (row, idx) =>
            new TableRow({
              cantSplit: true,
              children: [
                // NO.
                new TableCell({
                  width: { size: colWidths[0], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [new TextRun({ text: String(idx + 1), font: FONT_ARIAL, size: 20 })],
                    }),
                  ],
                }),
                // NAMA/NIP
                new TableCell({
                  width: { size: colWidths[1], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      spacing: { before: 0, after: 20 },
                      children: [new TextRun({ text: row.nama, font: FONT_ARIAL, size: 20 })],
                    }),
                    new Paragraph({
                      spacing: { before: 0, after: 0 },
                      children: [new TextRun({ text: row.nip, font: FONT_ARIAL, size: 19 })],
                    }),
                  ],
                }),
                // GOL / GOL. (PNS: Roman prefix II/III/IV; PPPK: VII/IX)
                new TableCell({
                  width: { size: colWidths[2], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({
                          text: formatGolonganSptpl(row.golongan, payload.kategori),
                          font: FONT_ARIAL,
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
                // JABATAN (Centered vertically & horizontally matching exact Word screenshots!)
                new TableCell({
                  width: { size: colWidths[3], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [new TextRun({ text: row.jabatan, font: FONT_ARIAL, size: 20 })],
                    }),
                  ],
                }),
                // JUMLAH JAM KERJA LEMBUR
                new TableCell({
                  width: { size: colWidths[4], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({
                          text: formatHoursSptplNumber(row.jumlah_jam),
                          font: FONT_ARIAL,
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
                // URAIAN PEKERJAAN LEMBUR
                new TableCell({
                  width: { size: colWidths[5], type: WidthType.DXA },
                  margins: CELL_PADDING_SPTPL,
                  verticalAlign: VerticalAlign.CENTER,
                  children: splitLines(row.uraian_pekerjaan || '—').map(
                    (line) =>
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { before: 0, after: 20, line: 280 },
                        children: [
                          new TextRun({
                            text: line,
                            font: FONT_ARIAL,
                            size: 20,
                          }),
                        ],
                      })
                  ),
                }),
              ],
            })
        )

  const sptplTable = new Table({
    width: { size: 9511, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: allThinBorders,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (title, idx) =>
            new TableCell({
              width: { size: colWidths[idx], type: WidthType.DXA },
              margins: CELL_PADDING_SPTPL,
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0, line: 300 },
                  children: [
                    new TextRun({ text: title, font: FONT_ARIAL, size: 20, bold: true }),
                  ],
                }),
              ],
            })
        ),
      }),
      ...dataRows,
    ],
  })

  // Signature block bottom right (centered under right columns, regular weight Hartono)
  const kpaSignature = new Table({
    width: { size: 9511, type: WidthType.DXA },
    columnWidths: [4950, 4561],
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 4950, type: WidthType.DXA },
            borders: noBorders,
            children: [new Paragraph({ children: [] })],
          }),
          new TableCell({
            width: { size: 4561, type: WidthType.DXA },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 25, line: 300 },
                children: [
                  new TextRun({
                    text: `${BPS_INFO.kota}, ${formatTanggalIndonesia(payload.tanggalSurat)}`,
                    font: FONT_ARIAL,
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 25, line: 300 },
                children: [
                  new TextRun({
                    text: BPS_INFO.kepalaBps.jabatanKpa,
                    font: FONT_ARIAL,
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 1020, line: 300 },
                children: [
                  new TextRun({ text: BPS_INFO.satkerFull, font: FONT_ARIAL, size: 20 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: kepala.namaSptpl, font: FONT_ARIAL, size: 20 })],
              }),
            ],
          }),
        ],
      }),
    ],
  })

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH, height: A4_HEIGHT },
            margin: {
              top: LETTER_MARGIN_TOP,
              bottom: LETTER_MARGIN_BOTTOM,
              left: LETTER_MARGIN_LEFT,
              right: LETTER_MARGIN_RIGHT,
              header: LETTER_HEADER_DIST,
              footer: LETTER_FOOTER_DIST,
            },
          },
        },
        headers: { default: header },
        footers: { default: footer },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 30, line: 360 },
            children: [
              new TextRun({
                text: 'SURAT PERNYATAAN TANGGUNG JAWAB PERINTAH LEMBUR (SPTPL)',
                font: FONT_ARIAL,
                size: 20, // 10pt Bold matching exact Word XML
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 180, line: 360 },
            children: [
              new TextRun({
                text: `NOMOR : ${nomorSurat}`,
                font: FONT_ARIAL,
                size: 20, // 10pt Regular (NOT bold!) matching exact Word XML
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 0, after: 180, line: 360 },
            children: [
              new TextRun({
                text: `Yang bertanda tangan dibawah ini, ${BPS_INFO.kepalaBps.jabatan} bertanggung jawab atas pelaksanaan kerja lembur di lingkungan ${BPS_INFO.satkerFull} yang dilaksanakan pada:`,
                font: FONT_ARIAL,
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 0, after: 80, line: 360 },
            children: [
              new TextRun({
                text: `HARI/Tanggal : ${formatHariSlashTanggal(payload.tanggalLembur)}`,
                font: FONT_ARIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 0, after: 140, line: 360 },
            children: [
              new TextRun({
                text: 'Oleh pegawai dengan rincian nama, waktu lembur dan uraian pekerjaan lembur sebagai berikut :',
                font: FONT_ARIAL,
                size: 20,
              }),
            ],
          }),
          sptplTable,
          new Paragraph({ spacing: { before: 280, after: 0 }, children: [] }),
          kpaSignature,
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const fileName = `SPTPL_${payload.kategori}_${payload.tanggalLembur}_${sanitizeFilePart(nomorSurat)}.docx`
  return { blob, fileName }
}

export async function downloadSptplWord(
  payload: SptplWordPayload,
  kepalaBps?: KepalaBpsInfo
): Promise<string> {
  const { blob, fileName } = await buildSptplDocxBlob(payload, kepalaBps)
  triggerDocxDownload(blob, fileName)
  return fileName
}
